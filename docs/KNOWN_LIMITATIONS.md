# ARTPRINT CRM — Ma’lum Cheklovlar va Texnik Qarzdorlik

Quyidagi cheklovlar **ochiq va halol** tarzda hujjatlashtirilgan. Ularning bir qismi hozirgi **Starter Tier Firebase** va muhit cheklovlari bilan bog‘liq.

## 1. Xavfsizlik va Firebase arxitektura cheklovlari
- **Admin SDK / Cloud Functions yo‘q:** Hozirgi Starter Tier muhitida Firebase Custom Claims, server-tomon `revokeRefreshTokens` va server-authoritative tranzaksiya protsessorlari mavjud emas.
- **`/meta/ledger` va `/dailySummaries` ga bevosita yozish:** Atomar klient tranzaksiyalari ishlashi uchun vakolatli foydalanuvchilar (Super Admin, Boss, `canAddTransactions: true` xodim) bu agregat hujjatlarga yozish huquqiga ega. Risk `auditLogs` va Super Admin solishtirish/tiklash vositasi (`reconcileOrRebuildLedger`) orqali yumshatilgan; to‘liq yechim — Cloud Functions ga ko‘chirish.
- **`/api/auth/login-guard` xotira ichidagi (`Map`) saqlash:** Brute-force himoyasi faqat bitta server instance ichida ishlaydi. Ko‘p-instance / serverless (masalan, Vercel) muhitida Upstash Redis yoki Firestore Admin hisoblagichidan foydalanish kerak.
- **Avtomatik zaxira nusxa yoqilmagan:** PITR va kunlik GCS eksportlari Starter Tier loyihasida yoqilmagan. Hozircha faqat qo‘lda Excel/CSV eksport mavjud (`docs/BACKUP_AND_RECOVERY.md`).

## 2. Funksional va ma’lumotlar cheklovlari
- **`Qarz to'lovi` teskari ko‘rsatkichi yo‘q:** `debtEntries` hujjati `linkedTransactionId` ni saqlaydi, lekin `transactions` hujjatida `debtEntryId` teskari havola yo‘q. Shuning uchun `/tranzaksiyalar` dan `Qarz to'lovi` yozuvini bekor qilganda mijoz qarzi avtomatik o‘zgarmaydi (UI dialogida ogohlantirish chiqadi; to‘g‘ri bekor qilish `/mijozlar` bo‘limidan bajarilishi kerak).
- **Brauzerda skanerlash chegaralari:** `scanAllTransactions` ko‘pi bilan `100 000` tranzaksiyani, `fetchCustomerDebtEntries` esa ko‘pi bilan `20 000` qarz yozuvini yuklaydi. Bu chegaradan oshsa solishtirish/tiklash noto‘g‘ri agregat yozmaslik uchun xatolik bilan to‘xtaydi (`failIfTruncated: true`). Katta bazalarda server-tomon batch/Cloud Function skanerlashi kerak bo‘ladi.
- **Employee `legacy` va `members`:** Employee roliga to‘liq tranzaksiyalar ko‘rinadi, lekin `customers`, `members` ro‘yxati, `settings` va `auditLogs` yopiq.

## 3. Paketlar (Dependency Audit) holati
`npm audit --omit=dev --audit-level=high` tekshiruvida 11 ta bog‘liqlik ogohlantirishi (2 moderate, 9 high) qayd etilgan. Ular **`npm audit fix --force` bilan majburiy yangilanmagan**, chunki major/breaking o‘zgarishlar talab qiladi:
- `next@15.5.31` → `postcss <=8.5.22` (tuzatish `next@16` major yangilanishini talab qiladi).
- `firebase@11.8.1` → `@grpc/grpc-js <=1.13.5` (tuzatilgan versiya hozircha yo‘q; brauzer mijozi HTTPS/WebChannel ishlatadi).
- `exceljs@4.4.0` → `unzipper <=0.12.4`, `uuid <11.1.1` (tizimda faqat Excel **eksport** ishlatiladi; ishonchsiz `.xlsx` import qilinmaydi).
- `zod@3.24.2` → tuzatish `zod@4` major yangilanishini talab qiladi.

## 4. Test va build muhiti cheklovlari
- **Java (OpenJDK 17+) o‘rnatilmagan:** Shu sababli `tests/firestore/firestore.rules.test.ts` emulator testlari ushbu muhitda ishga tushirilmagan (`BLOCKED`). Staging’dan oldin Java mavjud muhitda majburiy bajarilishi shart.
- **Ikkita lockfile mavjud:** Repozitoriyda ham `package-lock.json`, ham `bun.lock` bor. `vercel.json` `npm install` dan foydalanganligi uchun `package-lock.json` asosiy deb qaraladi.
- **Production Firebase tekshirilmagan:** Ushbu vazifa qat’iy lokal bo‘lgani uchun production `/system/config`, mavjud hujjatlar va deploy qilingan Firestore Rules/Indexes holati tekshirilmagan.
- **Eski `docs/blueprint.md`:** Repozitoriyda avvalgi shablondan qolgan eskirgan `docs/blueprint.md` fayli mavjud (kodga ta’sir qilmaydi; yangi hujjatlar ushbu `docs/` papkasidagi 7 ta fayl hisoblanadi).
