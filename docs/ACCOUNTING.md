# ARTPRINT CRM — Buxgalteriya va Moliyaviy Hisob-Kitob Qoidalari

## 1. Valyuta va sonli aniqlik
- Yagona valyuta: **UZS (O‘zbek so‘mi)**, faqat **butun son (`integer`)**.
- Kasr sonlar (`float`) yozishda qat’iyan rad etiladi:
  - UI/forma kiritmalarida `parseStrictIntUzs`
  - Service/transaction qatlamida `assertSafeIntUzs`
  - Qo‘shish/ayirish operatsiyalarida `safeAddIntUzs` (JavaScript `MAX_SAFE_INTEGER` chegarasidan oshish xavfini aniqlab, xato qaytaradi)
  - Firestore qoidalarida `isSafePosInt`, `isSafeNonNegInt`, `isSafeInt`

## 2. To‘lov turlari va hisob guruhlari
- **Yangi va tahrirlanayotgan barcha kirim, chiqim va qarz to‘lovlarida** `paymentMethod` majburiy maydon bo‘lib, oldindan avtomatik tanlanmaydi.
- Faqat quyidagi faol qiymatlar qabul qilinadi:
  - `cash` — **Naqd pul** (`cash` balans guruhiga tushadi)
  - `card` — **Karta** (`bank` balans guruhiga tushadi)
- **Eski (legacy) ma’lumotlarga moslik:**
  - Eski hujjatlardagi `bank` qiymati `"Bank o'tkazmasi (eski)"` sifatida ko‘rsatiladi va `bank` balans guruhida saqlanadi.
  - Eski hujjatlarda `paymentMethod` bo‘lmasa, u **hech qachon avtomatik `cash` yoki `card` ga o‘zgartirilmaydi**; `paymentMethodMissing: true` sifatida belgilanadi va alohida `unclassifiedIncome`, `unclassifiedExpense` hamda `missingPaymentMethodCount` hisoblagichlarida aks etadi.

## 3. Balans formulalari
Barcha hisob-kitoblar faqat **`status === 'confirmed'`** tranzaksiyalar asosida amalga oshiriladi:

- **Naqd kassa balansi:**
  `openingCashBalance + cashIncome - cashExpense + cashTransferIn - cashTransferOut`
- **Karta / Bank balansi:**
  `openingBankBalance + bankIncome - bankExpense + bankTransferIn - bankTransferOut`
- **Jami tasniflangan balans:**
  `cashBalance + bankBalance`
- **Sof foyda:**
  `totalIncome - totalExpense`
- **Ichki o‘tkazmalar (`transfer`):**
  `totalIncome` va `totalExpense` ga **hech qachon qo‘shilmaydi**. Bir hisobdan (`cash`) ikkinchisiga (`card`) o‘tganda bir guruhdan ayirilib, ikkinchisiga qo‘shiladi. Bir xil guruh ichidagi eski o‘tkazma (`card ↔ bank`) transfer yig‘indilariga nol delta beradi.

## 4. Atomar yangilash va bekor qilish (Soft-Delete)
- Moliyaviy hujjatlar hech qachon bazadan butunlay o‘chirilmaydi (`allow delete: if false`).
- **Yaratish (`atomicCreateTransaction`):**
  1. `idempotencyKeys/{key}` tekshiriladi va yaratiladi (takroriy bosish/retry oldini oladi).
  2. Tranzaksiya `confirmed` holatda yoziladi.
  3. `/meta/ledger` va `/dailySummaries/{YYYY-MM-DD}` faqat registr ishga tushirilgan bo‘lsa atomar yangilanadi.
  4. `auditLogs` ga yozuv qo‘shiladi.
- **Tahrirlash (`atomicUpdateTransaction`):**
  - Eski delta qaytarilib, yangi delta bitta `runTransaction` ichida `/meta/ledger` va tegishli kunlik yig‘indilarga (sana o‘zgarsa ham eski, ham yangi kunga) qo‘llanadi.
  - Agar Super Admin `transfer` turini `income`/`expense` ga o‘zgartirsa, `toPaymentMethod` maydoni `deleteField()` bilan tozalanadi.
  - Boss chiqimni tahrirlaganda `maxExpenseAmount` limiti ham klient, ham Firestore Rules darajasida tekshiriladi.
- **Bekor qilish (`atomicCancelTransaction`):**
  - Holat `confirmed → cancelled` ga o‘tadi (qaytarib bo‘lmaydigan yakuniy holat).
  - Sabab, vaqt (`cancelledAt`), `cancelledByUid` va `cancelledByName` saqlanadi; delta registrdan teskari ishora bilan yechiladi.
  - **`Qarz to'lovi` ogohlantirishi:** `transactions` hujjatida `debtEntryId` teskari ko‘rsatkichi yo‘q, shu sababli `/tranzaksiyalar` dan to‘g‘ridan-to‘g‘ri bekor qilinsa dialog foydalanuvchini ogohlantiradi; bog‘langan qarzni to‘g‘ri qaytarish uchun **Mijozlar** bo‘limidan bekor qilish kerak (`atomicCancelCustomerDebtEntry`).

## 5. Mijozlar qarzdorligi hisobi
- `debt` → `totalDebt += amount`, `debtBalance += amount`
- `payment` → `totalPaid += amount`, `debtBalance -= amount` (majburiy `cash` yoki `card`; `recordInCashbox` yoqilgan bo‘lsa bog‘langan POS `income` tranzaksiyasi bitta atomar tranzaksiyada yaratiladi)
- `adjustment`:
  - `increase` → `debtBalance += amount`
  - `decrease` → `debtBalance -= amount`
- Manfiy `debtBalance` mijozning avans (ortiqcha to‘lov) krediti sifatida saqlanadi.
- Barcha qo‘shish/ayirish `safeAddIntUzs` orqali xavfsiz bajariladi.

## 6. Solishtirish (Reconciliation) va Vaqt zonasi
- Super Admin **Sozlamalar → Moliyaviy balans registri** orqali `/meta/ledger` va `/dailySummaries` ni to‘liq tranzaksiya tarixi bilan solishtirishi yoki qayta tiklashi mumkin.
- `Asia/Tashkent` (UTC+5) kun chegarasi qat’iy ishlatiladi (masalan: `2026-12-31T19:00:00Z` → `2027-01-01`).
- Noto‘g‘ri sana satrlari `assertValidTransactionDate` orqali yozishdan oldin rad etiladi; `normalizeIsoDate` esa noto‘g‘ri satrlarni joriy sana bilan xavfsiz almashtiradi.
- Agar yozuvlar soni skanerlash chegarasidan oshsa (100 000 tranzaksiya / 20 000 qarz yozuvi), solishtirish/tiklash kesilgan ma’lumot bilan agregatni buzmaslik uchun xatolik bilan to‘xtatiladi.
