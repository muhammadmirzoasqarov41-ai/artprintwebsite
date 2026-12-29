# ARTPRINT CRM — Ma’lumotlar Sxemasi (Firestore)

Asosiy sxema ta’rifi: `firebase-blueprint.json` va `src/types/index.ts`.

## 1. Kolleksiyalar xaritasi
| Yo‘l | Tavsif | O‘chirish |
|---|---|---|
| `/system/config` | Yagona bootstrap marker (`businessId`, `primaryAdminUid`, `initializedAt`) | Taqiqlangan |
| `/users/{userId}` | Foydalanuvchi profili va biznesga bog‘lanish (`role`, `active`, `currency: 'UZS'`, `mustChangePassword`) | Taqiqlangan |
| `/users/{userId}/transactions/{txId}` | Eski SpendSense yozuvlari (faqat o‘qish / migratsiya) | Taqiqlangan |
| `/businesses/{businessId}` | Korxona nomi, telefon, manzil, `openingCashBalance`, `openingBankBalance`, toifalar | Taqiqlangan |
| `/businesses/{businessId}/meta/ledger` | O(1) umumiy moliyaviy registr (`schemaVersion: 1`) | Taqiqlangan |
| `/businesses/{businessId}/dailySummaries/{dateKey}` | `Asia/Tashkent` kunlik yig‘indilar (`YYYY-MM-DD`) | Taqiqlangan |
| `/businesses/{businessId}/idempotencyKeys/{key}` | Takroriy tranzaksiya va qarz yozuvlarini bloklovchi kalitlar | Taqiqlangan |
| `/businesses/{businessId}/members/{memberId}` | RBAC a’zolik (`role`, `canAddTransactions`, `maxExpenseAmount`, `active`) | Super Admin (owner emas) |
| `/businesses/{businessId}/usernames/{username}` | Takrorlanmas login zaxiralari | Super Admin / o‘z egasi |
| `/businesses/{businessId}/transactions/{txId}` | Asosiy moliyaviy operatsiyalar (`income`, `expense`, `transfer`) | Taqiqlangan (faqat `cancelled`) |
| `/businesses/{businessId}/customers/{customerId}` | Mijozlar va atomar qarz agregatlari (`totalDebt`, `totalPaid`, `debtBalance`, `debtEntryCount`) | Super Admin (qarz = 0 bo‘lsa) |
| `/businesses/{businessId}/customers/{customerId}/debtEntries/{entryId}` | Mijoz qarz/to‘lov/tuzatish daftari (`debt`, `payment`, `adjustment`) | Taqiqlangan (faqat `cancelled`) |
| `/businesses/{businessId}/employeeReports/{reportId}` | Xodimlarning kunlik ish hisobotlari | Taqiqlangan |
| `/businesses/{businessId}/auditLogs/{logId}` | Faqat qo‘shiladigan (append-only) audit jurnali | Taqiqlangan |
| `/businesses/{businessId}/notifications/{notificationId}` | Rahbariyat ichki e’lonlari (4 soatlik TTL belgisi bilan) | Super Admin / Boss |

## 2. Muhim maydonlar va cheklovlar
### `Transaction`
- Majburiy: `txNumber`, `businessId`, `type`, `status`, `amount` (musbat butun UZS), `date` (ISO), `category`, `createdByUid`, `createdByName`, `createdAt`
- `paymentMethod`: yangi/tahrirlangan yozuvda `'cash' | 'card'`; eski yozuvda `'bank'` yoki bo‘sh (`undefined` → UI da `paymentMethodMissing: true`)
- `toPaymentMethod`: faqat `type === 'transfer'` da ishlatiladi
- Tahrirlash/bekor qilish auditi: `updatedAt`, `updatedByUid`, `updatedByName`, `cancelledReason`, `cancelledAt`, `cancelledByUid`, `cancelledByName`

### `CustomerDebtEntry`
- Majburiy: `businessId`, `customerId`, `type`, `status`, `amount`, `date`, `createdByUid`, `createdByName`, `createdAt`
- `type === 'payment'`: yangi yozuvda `paymentMethod` majburiy (`'cash' | 'card'`); agar kassa bilan bog‘langan bo‘lsa `linkedTransactionId` va `linkedTxNumber` saqlanadi
- `type === 'adjustment'`: `adjustmentDirection: 'increase' | 'decrease'`
- Bekor qilish auditi: `cancelledReason`, `cancelledAt`, `cancelledByUid`, `cancelledByName`

### `LedgerAggregate` & `DailySummary`
- `totalIncome`, `totalExpense`
- `cashIncome`, `cashExpense`, `cashTransferIn`, `cashTransferOut`
- `bankIncome`, `bankExpense`, `bankTransferIn`, `bankTransferOut`
- `unclassifiedIncome`, `unclassifiedExpense`, `missingPaymentMethodCount` (eski `paymentMethod` yo‘q yozuvlar uchun)
- `confirmedCount`, `cancelledCount`, (`totalCount` — faqat `meta/ledger`)

## 3. Indekslar (`firestore.indexes.json`)
Quyidagi kompozit indekslar sozlangan:
- `transactions`: `(date DESC, __name__ DESC)`
- `transactions`: `(createdByUid ASC, date DESC, __name__ DESC)`
- `transactions`: `(customerId ASC, date DESC)`
- `debtEntries`: `(date DESC, __name__ DESC)`
- `dailySummaries`: `(dateKey DESC)`
- `auditLogs`: `(createdAt DESC)`

> Indekslar **ushbu vazifada production’ga deploy qilinmagan**. Staging/production’ga chiqarishdan oldin `firestore.indexes.json` holatini tekshiring.
