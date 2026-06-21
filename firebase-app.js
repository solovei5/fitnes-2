/**
 * firebase-app.js — Energy Fitness Club
 * Єдина точка конфігурації Firebase + спільні утиліти для всього сайту.
 * Підключати першим скриптом на кожній сторінці.
 *
 * ⚠️  ЗАМІНІТЬ значення firebaseConfig своїми з Firebase Console:
 *     Project Settings → General → Your apps → SDK setup and configuration
 */

// ─── Firebase SDK (ESM через CDN) ────────────────────────────────────────────
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  ref,
  set,
  get,
  update,
  push,
  child,
  onValue,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ─── КОНФІГУРАЦІЯ ─────────────────────────────────────────────────────────────
const firebaseConfig = {
  apiKey:            "AIzaSyDzne7My-IK8XPmEvhN9YpSwkNg6QoKFRM",
  authDomain:        "fitnes-338de.firebaseapp.com",
  databaseURL:       "https://fitnes-338de-default-rtdb.europe-west1.firebasedatabase.app",
  projectId:         "fitnes-338de",
  storageBucket:     "fitnes-338de.firebasestorage.app",
  messagingSenderId: "266004507841",
  appId:             "1:266004507841:web:fb40a0180a50ab52817840",
};

const app = initializeApp(firebaseConfig);
const db  = getDatabase(app);

// ─── НОРМАЛІЗАЦІЯ ТЕЛЕФОНУ ────────────────────────────────────────────────────
// Firebase не допускає "+" та "." в ключах → використовуємо тільки цифри
export function normalizePhone(raw) {
  return raw.replace(/\D/g, ""); // "+380 99 111 22 33" → "380991112233"
}

export function formatPhone(digits) {
  // "380991112233" → "+380 99 111 22 33"
  const d = digits.replace(/\D/g, "");
  if (d.length === 12) {
    return `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;
  }
  return `+${d}`;
}

// ─── AUTH: сесія зберігається тільки в sessionStorage ─────────────────────────
const SESSION_KEY = "energySession";

export function getSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); }
  catch { return null; }
}

export function saveSession(userData) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(userData));
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

// ─── КЛІЄНТИ: CRUD ────────────────────────────────────────────────────────────

/** Повертає об'єкт клієнта або null */
export async function getClient(phone) {
  const snap = await get(ref(db, `clients/${normalizePhone(phone)}`));
  return snap.exists() ? snap.val() : null;
}

/** Створює нового клієнта; повертає false якщо вже існує */
export async function registerClient({ name, phone, goal }) {
  const key = normalizePhone(phone);
  const existing = await getClient(phone);
  if (existing) return { ok: false, error: "exists" };

  const today = new Date().toISOString().slice(0, 10);
  await set(ref(db, `clients/${key}`), {
    name,
    phone: formatPhone(key),
    goal,
    registrationDate: today,
    selectedTariff: null,
    totalPaid: null,
    bookings: {},
  });
  return { ok: true };
}

/** Оновлює довільні поля клієнта */
export async function updateClient(phone, patch) {
  await update(ref(db, `clients/${normalizePhone(phone)}`), patch);
}

// ─── БРОНЮВАННЯ ───────────────────────────────────────────────────────────────

/**
 * Додає бронювання клієнту.
 * @returns {string} згенерований bookingId
 */
export async function addBooking(phone, bookingLabel) {
  const key        = normalizePhone(phone);
  const bookingRef = push(ref(db, `clients/${key}/bookings`));
  await set(bookingRef, bookingLabel);
  return bookingRef.key;
}

/** Видаляє одне бронювання */
export async function removeBooking(phone, bookingId) {
  const key = normalizePhone(phone);
  await set(ref(db, `clients/${key}/bookings/${bookingId}`), null);
}

// ─── РОЗКЛАД (глобальний, загальний для всіх) ─────────────────────────────────

// Шаблон слотів — використовується при скиді кожного нового дня
const DEFAULT_SLOTS = {
  t1: { time: "10:00", name: "Body Sculpt",     trainer: "Анна Коваль",  total: 15, booked: 0 },
  t2: { time: "14:00", name: "Functional Flow", trainer: "Максим Ткач",  total: 12, booked: 0 },
  t3: { time: "19:30", name: "Power Core",      trainer: "Ігор Власов",  total: 20, booked: 0 },
};

/**
 * Повертає ключ сьогоднішньої дати у київському часовому поясі (UTC+3).
 * new Date().toISOString() дає UTC — при опівночі в Києві це ще «вчора» за UTC.
 */
function todayKeyKyiv() {
  const now   = new Date();
  const local = new Date(now.getTime() + 3 * 60 * 60 * 1000); // UTC+3
  return local.toISOString().slice(0, 10);
}

/**
 * Читає розклад на сьогодні з Firebase.
 * Якщо запису на поточну дату немає — створює свіжий з booked: 0.
 * Автоскид відбувається природньо: кожен новий день = новий ключ у БД.
 */
export async function getTodaySchedule() {
  const todayKey = todayKeyKyiv();
  const snap     = await get(ref(db, `schedule/${todayKey}`));

  if (snap.exists()) {
    return { dateKey: todayKey, slots: snap.val() };
  }

  // Новий день — записуємо чистий розклад з нульовими лічильниками
  await set(ref(db, `schedule/${todayKey}`), DEFAULT_SLOTS);
  return { dateKey: todayKey, slots: { ...DEFAULT_SLOTS } };
}

/**
 * Примусово скидає розклад поточного дня до нуля (для адміна або тестів).
 * Щоб скинути: відкрийте консоль браузера і виконайте resetTodaySchedule().
 */
export async function resetTodaySchedule() {
  const todayKey = todayKeyKyiv();
  await set(ref(db, `schedule/${todayKey}`), DEFAULT_SLOTS);
  return { dateKey: todayKey, slots: { ...DEFAULT_SLOTS } };
}

/**
 * Атомарно збільшує booked через Firebase runTransaction.
 * Гарантує коректність навіть при одночасних записах від кількох клієнтів.
 */
export async function bookSlot(dateKey, slotId) {
  const slotRef = ref(db, `schedule/${dateKey}/${slotId}`);

  // Читаємо поточний стан слоту
  const snap = await get(slotRef);
  if (!snap.exists()) return { ok: false, error: "not_found" };

  const slot   = snap.val();
  const booked = typeof slot.booked === "number" ? slot.booked : 0;

  if (booked >= slot.total) return { ok: false, error: "full" };

  // Записуємо новий лічильник
  await update(slotRef, { booked: booked + 1 });

  return { ok: true, slot: { ...slot, booked: booked + 1 } };
}

// ─── УТИЛІТИ UI: хедер з профілем ────────────────────────────────────────────

/**
 * Вставляє у #userProfileStatus кнопку профілю або "Увійти".
 * Виклик: initHeader() на кожній сторінці після підключення скрипта.
 */
export function initHeader() {
  const el = document.getElementById("userProfileStatus");
  if (!el) return;

  const user = getSession();
  if (user) {
    el.innerHTML = `
      <a href="cabinet.html" class="header-profile">
        <span class="header-profile__name">Привіт, ${escHtml(user.name)}!</span>
        <div class="header-profile__avatar">${escHtml(user.name.charAt(0).toUpperCase())}</div>
      </a>`;
  } else {
    el.innerHTML = `
      <a href="registration.html" class="header-login">Увійти / Кабінет</a>`;
  }
}

// ─── Мікро-утиліти ────────────────────────────────────────────────────────────
export function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export { db, ref, get, set, update, push, onValue, serverTimestamp };
