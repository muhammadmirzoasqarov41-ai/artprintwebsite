# ARTPRINT CRM — Tizim Arxitekturasi

## 1. Loyiha maqsadi va chegarasi
**ARTPRINT CRM** — bitta poligrafiya va reklama biznesi (**ARTPRINT**) uchun mo‘ljallangan, o‘zbek tilidagi ichki moliyaviy boshqaruv, kassa, mijoz qarzdorligi va xodimlar hisobotlari tizimi. Tizim ko‘p-tenantli SaaS emas; barcha ma’lumotlar yagona `/businesses/{businessId}` ish maydonida saqlanadi.

## 2. Texnologik stek
- **Frontend / App Router:** Next.js `15.5.31`, React `18.3.1`, TypeScript
- **UI & Styling:** Tailwind CSS, Radix UI primitives, Lucide React, Recharts
- **Backend / Ma’lumotlar bazasi:** Firebase Authentication + Cloud Firestore (Client SDK `firebase@11.8.1`, Starter Tier)
- **Server API route:** `/api/auth/login-guard` (brute-force login cheklovi)
- **Eksport:** `exceljs@4.4.0` (Excel `.xlsx`), CSV (formula-injection himoyasi bilan), Chop etish (termal / A4 cheklar)
- **Vaqt zonasi:** `Asia/Tashkent` (UTC+5) — barcha sana kalitlari (`YYYY-MM-DD`) va davriy filtrlar uchun yagona manba (`src/lib/dateUtils.ts`)
- **Test vositalari:** Vitest (unit testlar), `@firebase/rules-unit-testing` (Firestore Emulator test to‘plami — ishga tushirish uchun Java/OpenJDK 17+ talab etiladi)

## 3. Asosiy modullar va ma’lumotlar oqimi
| Qatlam | Asosiy fayllar | Vazifasi |
|---|---|---|
| Autentifikatsiya | `src/contexts/AuthContext.tsx`, `src/lib/authUtils.ts`, `src/lib/provisioning.ts` | Email/login orqali kirish, rol normallashtirish (`admin → super_admin`, `cashier → boss`), sessiya va parol almashtirish |
| Brute-force himoyasi | `src/app/api/auth/login-guard/route.ts`, `src/lib/loginGuard.ts` | IP+login (5 urinish) va global login (12 urinish) darajasida bloklash |
| Moliyaviy matematika | `src/lib/accounting.ts`, `src/lib/currencyUtils.ts` | Butun sonli UZS hisob-kitob, delta funksiyalari, overflow tekshiruvi (`safeAddIntUzs`, `assertSafeIntUzs`, `parseStrictIntUzs`) |
| Atomar ma’lumotlar xizmati | `src/lib/ledgerService.ts` | `runTransaction` orqali tranzaksiya, `/meta/ledger`, `/dailySummaries`, `/idempotencyKeys`, mijoz qarzlari va `auditLogs` yozuvlarini bir vaqtda yangilash |
| State va ruxsatlar | `src/contexts/PosDataContext.tsx` | Real-time obunalar (`onSnapshot`), cursor sahifalash, rol asosida himoya va UI bildirishnomalari |
| Xavfsizlik qoidalari | `firestore.rules`, `firestore.indexes.json`, `firebase-blueprint.json` | Server tomonida RBAC, sxema va butun son / to‘lov turi / limit tekshiruvlari |
| Offline tekshiruv | `scripts/dry-run-ledger-migration.ts` | Eksport qilingan JSON tranzaksiyalarni Firebase’ga ulanmasdan tekshirish |

## 4. Ma’lumotlar oqimi va miqyoslanish modeli
1. **Tezkor balans (O(1)):** Umumiy kassa va karta/bank qoldiqlari `/businesses/{businessId}/meta/ledger` hujjatidan o‘qiladi — yuz minglab tranzaksiyalarda ham bosh sahifa sekinlashmaydi.
2. **Kunlik yig‘indilar:** `/businesses/{businessId}/dailySummaries/{YYYY-MM-DD}` hujjatlari `Asia/Tashkent` bo‘yicha kunlik kirim/chiqim/o‘tkazma va legacy tasniflanmagan yig‘indilarni saqlaydi.
3. **Real-time va sahifalash:** `PosDataContext` oxirgi 200 ta tranzaksiyani real-time kuzatadi; undan oldingi tarix `(date desc, __name__ desc)` kursor orqali `fetchTransactionsPage` yordamida yuklanadi.
4. **Skanerlash chegarasi himoyasi:** `scanAllTransactions` (maksimal 100 000 hujjat) va `fetchCustomerDebtEntries` (maksimal 20 000 yozuv) `failIfTruncated: true` bilan solishtirish/tiklash vaqtida kesilgan ma’lumot asosida noto‘g‘ri agregat yozishni bloklaydi.

## 5. Marshrutlar (Asosiy sahifalar)
- `/login` — tizimga kirish va brute-force himoya bilan autentifikatsiya
- `/` — Bosh sahifa / Dashboard (kassa, karta/bank, foyda, kunlik va oylik grafiklar)
- `/tranzaksiyalar` — Barcha tranzaksiyalar ro‘yxati, qidiruv, filtr, tahrirlash, bekor qilish, chek va Excel/CSV eksport
- `/kirim` — Tezkor kirim kiritish
- `/chiqim` — Tezkor chiqim kiritish
- `/mijozlar` — Mijozlar katalogi va atomar qarz/to‘lov daftari (Boss / Super Admin)
- `/hisobotlar` — Moliyaviy hisobotlar, xodimlar kunlik ish hisobotlari va mijoz qarzlari eksporti
- `/foydalanuvchilar` — Xodimlar, rollar, ruxsatlar va chiqim limiti boshqaruvi (Boss / Super Admin)
- `/sozlamalar` — Shaxsiy profil, parol/login almashtirish, korxona rekvizitlari, boshlang‘ich balanslar, toifalar va balans registrini solishtirish
