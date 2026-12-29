# ARTPRINT CRM — Staging va Production Deploy Tekshiruv Ro‘yxati

> **Muhim:** Ushbu ro‘yxat **qo‘llanma** hisoblanadi. Bu vazifada production’ga hech qanday deploy, rules/indexes yangilash yoki ma’lumot yozish bajarilmagan.

## 1. Deploydan oldingi lokal tekshiruvlar
- [ ] `npm run typecheck` xatosiz yakunlangan
- [ ] `npm run lint` (`--max-warnings=0`) xatosiz yakunlangan
- [ ] `npm run test` barcha unit testlardan o‘tgan
- [ ] `env NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 npm run build` xatosiz yakunlangan
- [ ] Java (OpenJDK 17+) mavjud muhitda `tests/firestore/firestore.rules.test.ts` emulator testlari **PASS** bo‘lgan
- [ ] Git status toza, tasodifiy `*adminsdk*` / maxfiy kalit fayllari repozitoriyda yo‘q
- [ ] Bitta paket menejeri tanlangan (`package-lock.json` Vercel uchun asosiy; `bun.lock` bilan moslikni tekshiring)

## 2. Firebase loyiha va Staging tekshiruvlari
- [ ] Alohida **Staging** Firebase loyihasi yaratilgan (`production` ma’lumotlariga tegmaslik)
- [ ] `/system/config` hujjati mavjud va `primaryAdminUid` to‘g‘ri asosiy Super Admin UID ga teng
- [ ] `firestore.rules` avval **staging**’ga deploy qilinib, 3 ta rol (`super_admin`, `boss`, `employee`) bilan qo‘lda sinab ko‘rilgan
- [ ] `firestore.indexes.json` deploy qilingan va Firebase Console’da barcha indekslar **Enabled** holatda
- [ ] Boss `maxExpenseAmount` limiti **yaratish** va **tahrirlash**da tekshirilgan
- [ ] Kirim, chiqim va mijoz qarz to‘lovida `paymentMethod` (`cash` / `card`) tanlanmaganda saqlash bloklanishi tekshirilgan
- [ ] Eski (`paymentMethod` yo‘q) yozuvlar avtomatik o‘zgartirilmasdan `Ko'rsatilmagan (eski)` bo‘lib ko‘rinishi tekshirilgan

## 3. Production muhit sozlamalari (Blaze / Standard Plan tavsiya etiladi)
- [ ] Environment o‘zgaruvchilari hostingda (Vercel / Cloud Run) to‘g‘ri kiritilgan (`firebase-applet-config.json` maxfiy kalit emas, lekin prod loyihaga mosligi tekshirilgan)
- [ ] `/api/auth/login-guard` ko‘p-instance muhit uchun tashqi Redis/Upstash yoki Admin SDK hisoblagichiga ko‘chirilgan (yoki bitta instance cheklovi qabul qilingan)
- [ ] **Firestore PITR** (7 kun) va **kunlik GCS eksport** yoqilgan
- [ ] Kamida bitta **Restore Drill** staging bazada muvaffaqiyatli sinab ko‘rilgan
- [ ] `npm audit` bo‘yicha yuqori darajali paket yangilanishlari (Next 16, Zod 4, ExcelJS) alohida test branchda rejalashtirilgan

## 4. Deploydan keyingi smoke-test
- [ ] Login, logout va parol almashtirish ishlayapti
- [ ] Kirim/chiqim qo‘shish, tahrirlash, bekor qilish → `/meta/ledger` va `/dailySummaries` to‘g‘ri yangilanmoqda
- [ ] Mijozga qarz yozish, `cash`/`card` to‘lov olish va bekor qilish → kassa hamda qarz qoldig‘i mos
- [ ] Excel/CSV eksport va termal/A4 chek chop etish ishlayapti
- [ ] Super Admin → **Sozlamalar → Balansni solishtirish** → **100% mos**
- [ ] `auditLogs` ga barcha sinov harakatlari to‘g‘ri yozilgan
