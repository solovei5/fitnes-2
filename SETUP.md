# Energy Fitness Club — Інструкція підключення Firebase

## 1. Створіть проект у Firebase Console

1. Відкрийте https://console.firebase.google.com
2. «Add project» → назвіть `energy-fitness` → вимкніть Google Analytics (необов'язково).
3. Зліва: **Build → Realtime Database → Create database**.
4. Оберіть регіон (наприклад `europe-west1`).
5. Запустіть у режимі **Test mode** (правила відкриті на 30 днів — пізніше змінимо).

---

## 2. Отримайте конфіг

1. Project Settings (шестерня зверху) → **General** → **Your apps** → **Web app** (`</>`)
2. Зареєструйте додаток, скопіюйте об'єкт `firebaseConfig`.

---

## 3. Вставте конфіг у `firebase-app.js`

Знайдіть блок:
```js
const firebaseConfig = {
  apiKey:            "REPLACE_WITH_YOUR_API_KEY",
  ...
};
```
Замініть усі `REPLACE_WITH_...` своїми значеннями.

---

## 4. Налаштуйте правила Realtime Database

У Firebase Console → Realtime Database → **Rules** вставте:

```json
{
  "rules": {
    "clients": {
      "$phone": {
        ".read":  "auth == null || auth.uid != null",
        ".write": "auth == null || auth.uid != null"
      }
    },
    "schedule": {
      ".read":  true,
      ".write": true
    }
  }
}
```

> **Примітка:** Для продакшн-сайту рекомендується підключити Firebase Authentication
> (наприклад, phone auth) і жорсткіше заблокувати записи по `auth.uid`.
> Поточні правила дозволяють анонімний запис — достатньо для демо.

---

## 5. Структура бази даних (автоматично)

Після першої реєстрації Firebase автоматично створить дерево:

```
energy-fitness-default-rtdb/
├── clients/
│   └── 380991112233/
│       ├── name: "Влад"
│       ├── phone: "+380 99 111 22 33"
│       ├── goal: "Набір м'язової маси (Power Core)"
│       ├── registrationDate: "2026-06-10"
│       ├── selectedTariff: "3 місяці + Персональний тренер"
│       ├── totalPaid: "7 000 ₴"
│       └── bookings/
│           └── -Nxyz123: "Power Core (19:30) — 10.06"
└── schedule/
    └── 2026-06-10/
        ├── t1: { time:"10:00", name:"Body Sculpt",     trainer:"Анна Коваль",   total:15, booked:3 }
        ├── t2: { time:"14:00", name:"Functional Flow", trainer:"Максим Ткач",   total:12, booked:0 }
        └── t3: { time:"19:30", name:"Power Core",       trainer:"Ігор Власов",   total:20, booked:1 }
```

Розклад **скидається автоматично** кожен новий день — `getTodaySchedule()` перевіряє
дату та записує дефолтні слоти, якщо їх ще немає.

---

## 6. Файли проекту

| Файл | Роль |
|------|------|
| `firebase-app.js` | ✅ Єдиний конфіг + всі Firebase-функції + `initHeader()` |
| `registration.html` | Реєстрація нового клієнта **і** вхід за номером телефону |
| `cabinet.html` | Особистий кабінет: QR-пропуск, бронювання, тариф |
| `schedule.html` | Розклад з real-time лічильником місць |
| `calculator.html` | Конструктор тарифу → зберігає у профіль Firebase |
| `index.html` + решта | Статичні сторінки з підключеним `initHeader()` |

---

## 7. User Flow (правильна послідовність)

```
Відвідувач
  └─► index.html
        ├─► schedule.html  (переглядає розклад)
        │     └─► кнопка «Забронювати» → редирект на registration.html
        ├─► calculator.html (будує тариф)
        │     └─► кнопка «Зберегти» → редирект на registration.html
        └─► registration.html
              ├─► [Нова реєстрація] → Firebase clients/${phone} → session → cabinet.html
              └─► [Вхід] → getClient(phone) → session → cabinet.html

Авторизований
  └─► cabinet.html  (профіль + QR + бронювання)
  └─► schedule.html (кнопка «Забронювати» → bookSlot + addBooking → оновлення UI)
  └─► calculator.html (вибір тарифу → updateClient → збереження)
```
