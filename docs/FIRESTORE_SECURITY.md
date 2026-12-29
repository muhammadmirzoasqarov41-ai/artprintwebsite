# ARTPRINT CRM — Firestore Xavfsizlik Qoidalari va RBAC

## 1. Rollar va huquqlar matritsasi
Eski rollar avtomatik normallashtiriladi: `admin → super_admin`, `cashier → boss`.

| Amal / Kolleksiya | Super Admin | Boss | Xodim (`canAddTransactions: true`) | Xodim (`false`) | Begona / Kirilmagan |
|---|---|---|---|---|---|
| `businesses/{id}` o‘qish | Ha | Ha | Ha | Ha | Yo‘q |
| `businesses/{id}` sozlamalari/balansni o‘zgartirish | Ha | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| `members` barcha ro‘yxatini o‘qish (`list`) | Ha | Ha | Yo‘q (faqat o‘zi) | Yo‘q (faqat o‘zi) | Yo‘q |
| `members` yaratish/boshqarish | Ha (owner demote/deactivate yo‘q) | Faqat `employee` | Yo‘q | Yo‘q | Yo‘q |
| `transactions` o‘qish (to‘liq ro‘yxat) | Ha | Ha | Ha | Ha | Yo‘q |
| `transactions` kirim/chiqim yaratish | Ha | Ha (chiqim limiti bilan) | Ha | Yo‘q | Yo‘q |
| `transactions` `transfer` yaratish | Ha | Ha | Yo‘q | Yo‘q | Yo‘q |
| `transactions` tahrirlash (`confirmed`) | To‘liq (`type` ham) | Ha (chiqim limiti bilan, `type` o‘zgarmaydi) | Faqat `income`/`expense` (`type` o‘zgarmaydi) | Yo‘q | Yo‘q |
| `transactions` bekor qilish (`soft-delete`) | Ha | Ha | Faqat `income`/`expense` | Yo‘q | Yo‘q |
| `transactions` o‘chirish (`delete`) | Yo‘q | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| `customers` va `debtEntries` o‘qish/qo‘shish | Ha | Ha | Yo‘q | Yo‘q | Yo‘q |
| `debtEntries` bekor qilish | Ha | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| `customers` o‘chirish | Faqat `debtBalance == 0` | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| `employeeReports` | Hammasi | Hammasi | Faqat o‘ziniki | Faqat o‘ziniki | Yo‘q |
| `auditLogs` o‘qish | Ha | Yo‘q | Yo‘q | Yo‘q | Yo‘q |
| `auditLogs` o‘zgartirish/o‘chirish | Yo‘q | Yo‘q | Yo‘q | Yo‘q | Yo‘q |

## 2. Qoidalarda amalga oshirilgan asosiy himoyalar
- **Majburiy `cash` / `card` to‘lov turi:**
  - `transactions.create` va `transactions.update` (tahrirlash shoxobchasi) da faqat `cash` yoki `card` qabul qilinadi (`isValidActivePaymentMethod`).
  - `debtEntries.create` da `type == 'payment'` bo‘lsa, `paymentMethod` mavjud va faol (`cash` yoki `card`) bo‘lishi shart.
  - Bekor qilish (`status == 'cancelled'`) shoxobchasida eski `paymentMethod` (bo‘sh yoki `bank`) o‘zgartirilmasdan saqlanadi.
- **Boss chiqim limiti:**
  - `withinExpenseLimit(businessId, incoming().amount)` **ham yaratish (`create`), ham tahrirlash (`update`)** vaqtida Boss uchun tekshiriladi (`maxExpenseAmount > 0` bo‘lganda).
- **O‘zgarmas yozuvlar (Immutability):**
  - Bekor qilingan tranzaksiya va qarz yozuvlari boshqa tahrirlanmaydi (`existing().status == 'confirmed'`).
  - `auditLogs`, `idempotencyKeys` va `system/config` faqat qo‘shiladi (yangilash va o‘chirish taqiqlangan).
  - `transactions.update` / `debtEntries.update` da `cancelledByUid` va `updatedByUid` haqiqiy `request.auth.uid` ga tengligi tekshiriladi.
- **Asosiy Super Admin himoyasi:**
  - `businesses/{id}.ownerId` hisobini roldan tushirish, bloklash yoki o‘chirish qoidalarda taqiqlangan.
- **Shaxsiy ma’lumotlar (PII) izolyatsiyasi:**
  - Xodimlar `members` ro‘yxatini, `customers` katalogini, `auditLogs` ni va boshqa xodimlarning `employeeReports` hujjatlarini o‘qiy olmaydi.

## 3. Bilish zarur bo‘lgan Starter Tier cheklovi
Firebase Admin SDK va Cloud Functions mavjud bo‘lmagani uchun:
- Vakolatli foydalanuvchilar (Boss, Super Admin va `canAddTransactions: true` xodim) atomar tranzaksiya ishlashi uchun `/meta/ledger` va `/dailySummaries` ga bevosita yozish huquqiga ega.
- Bu xavf `auditLogs` va Super Admin solishtirish/tiklash vositasi (`reconcileOrRebuildLedger`) orqali nazorat qilinadi. Production’da to‘liq server-authoritative yozuv uchun Cloud Functions (Blaze Plan) ga ko‘chirish tavsiya etiladi.

## 4. Emulator testlari holati
`tests/firestore/firestore.rules.test.ts` faylida quyidagi testlar yozilgan:
- Kirilmagan/begona foydalanuvchini bloklash
- Xodim PII izolyatsiyasi (`members` ro‘yxatini ko‘ra olmaslik)
- Xodim va Boss ruxsatlari, `transfer` cheklovi, `cash`/`card` majburiyligi
- Boss chiqim limiti (yaratish **va** tahrirlashda)
- Mijoz qarz to‘lovida `cash`/`card` majburiyligi va `cancelledByUid` tekshiruvi
- Bekor qilingan tranzaksiya va `auditLogs` o‘zgarmasligi
- Asosiy egasini (owner) demote/deactivate qilishni bloklash

> **Muhim:** Ushbu muhitda **Java (OpenJDK 17+)** o‘rnatilmagani sababli Firestore Emulator testlari **ishga tushirilmagan (`BLOCKED`)**. Staging/deploydan oldin Java mavjud muhitda quyidagi buyruq bilan majburiy ishga tushiring:
> ```bash
> npx firebase emulators:exec --only firestore "npx vitest run --environment node tests/firestore/firestore.rules.test.ts"
> ```
