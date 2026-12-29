# ARTPRINT CRM — Zaxira nusxa (Backup) va Falokatdan tiklash (Disaster Recovery) qo'llanmasi

> **Muhim aniqlik:** Ushbu hujjat **zaxira nusxa va tiklash strategiyasi**ni tavsiflaydi. Hozirgi Google AI Studio boshqaradigan **Starter Tier Firebase** muhitida avtomatlashtirilgan server-tomon GCS backup, Point-in-Time Recovery (PITR) va Firebase Admin SDK cron vazifalari **amalda yoqilmagan va sinovdan o'tkazilmagan**. Production darajada avtomatik zaxiralash uchun o'zingiz egalik qiladigan **Standard Firebase (Blaze Plan)** loyihasiga o'tish talab etiladi.

---

## 1. Saqlanishi shart bo'lgan asosiy ma'lumotlar (Firestore kolleksiyalari)

| Kolleksiya yo'li | Muhimlik | Izoh |
|---|---|---|
| `/system/config` | Yuqori | Asosiy biznes ID va bosh Super Admin UID |
| `/users/{userId}` | Yuqori | Foydalanuvchi profillari va biznesga bog'lanish |
| `/businesses/{businessId}` | Kritik | Korxona rekvizitlari, boshlang'ich qoldiqlar, toifalar |
| `/businesses/{businessId}/members/{memberId}` | Kritik | Rollar, ruxsatlar, xarajat limiti va faollik holati |
| `/businesses/{businessId}/usernames/{username}` | Yuqori | Takrorlanmas login zaxiralari |
| `/businesses/{businessId}/transactions/{txId}` | Kritik | Barcha moliyaviy tranzaksiyalar (o'chirilmaydi) |
| `/businesses/{businessId}/customers/{customerId}` | Kritik | Mijozlar ro'yxati va joriy qarz qoldiqlari |
| `/businesses/{businessId}/customers/{customerId}/debtEntries/{entryId}` | Kritik | Mijoz qarz va to'lov daftari |
| `/businesses/{businessId}/meta/ledger` | Yuqori | O(1) balans agregati (tarixdan qayta tiklanadi) |
| `/businesses/{businessId}/dailySummaries/{YYYY-MM-DD}` | O'rta | Kunlik yig'indilar (tarixdan qayta tiklanadi) |
| `/businesses/{businessId}/idempotencyKeys/{key}` | O'rta | Takroriy to'lovlarga qarshi kalitlar |
| `/businesses/{businessId}/employeeReports/{reportId}` | Yuqori | Xodimlarning kunlik hisobotlari |
| `/businesses/{businessId}/auditLogs/{logId}` | Kritik | O'zgarmas audit jurnali |
| `/businesses/{businessId}/notifications/{notificationId}` | Past | Ichki e'lonlar |

---

## 2. Zaxira nusxa turlari va tavsiya etilgan jadval

### A. Amalda hozir qo'llash mumkin bo'lgan (qo'lda eksport)
1. **Har hafta / oy oxirida**:
   - **Tranzaksiyalar** sahifasidan sana oralig'ini bo'sh qoldirib **Excel** va **CSV** eksport oling.
   - **Hisobotlar → Mijoz qarzlari** bo'limidan mijozlar qarzdorligi Excel eksportini saqlang.
   - Fayllarni shifrlangan bulut (Google Drive 2FA bilan) va lokal tashqi diskda saqlang.
2. **Mahalliy kod zaxirasi**:
   - Ushbu tayyorlik yangilanishidan oldingi mahalliy arxiv: `/tmp/artprint-pre-readiness-backup.tar.gz` (550K).
   - Har bir katta o'zgarishdan oldin yangi arxiv yoki git commit oling.

### B. Standard Firebase (Blaze Plan) ga o'tgandan keyin tavsiya etiladigan avtomatik zaxira
- **Firestore Point-in-Time Recovery (PITR)**: oxirgi 7 kun ichidagi istalgan daqiqaga qaytarish imkoniyati (`gcloud firestore databases update --enable-pitr`).
- **Scheduled Daily Export (Cloud Scheduler → Cloud Functions → Cloud Storage)**:
  - Har kuni Toshkent vaqti bilan **02:00** da to'liq eksport (`gs://<backup-bucket>/daily/YYYY-MM-DD`).
  - Retention policy: kunlik nusxalar 30 kun, oylik nusxalar 12 oy, yillik nusxalar 5 yil.
  - Eksport bucketiga faqat maxsus Service Account yozish huquqiga ega bo'lsin, o'chirishga ruxsat yopilsin.

---

## 3. Ma'lumotlarni tekshirish (Dry-Run) va Balansni tiklash

Eksport qilingan JSON tranzaksiyalar to'plamini production bazaga tegmasdan tekshirish:

```bash
npx tsx scripts/dry-run-ledger-migration.ts path/to/transactions-export.json
```

Bu skript:
- Takroriy `txNumber` larni aniqlaydi;
- Noto'g'ri/kasr/manfiy summalarni va noto'g'ri transferlarni topadi;
- To'lov turi ko'rsatilmagan (eski) yozuvlarni alohida sanaydi va `dailySummaries` bilan izchil solishtiradi;
- `/meta/ledger` bilan moslikni tekshiradi;
- Hech qanday tarmoq yoki Firebase yozish amalini bajarmaydi.

---

## 4. Falokatdan tiklash tartibi (Restore Drill)

1. **Vaqtincha yozishni to'xtatish**: barcha xodimlarga yangi operatsiya kiritmaslik haqida xabar bering (zarur bo'lsa xodimlarning `active` holatini vaqtincha o'chiring).
2. **Muammoning ko'lamini aniqlash**:
   - Agar faqat `/meta/ledger` yoki `/dailySummaries` tafovut bersa → Super Admin **Sozlamalar → Moliyaviy balans registri → Qayta hisoblash va tiklash** tugmasini bossin. Asosiy `/transactions` hujjatlari buzilmaydi. (Eslatma: 100 000+ tranzaksiyada kesilgan natija yozmaslik uchun jarayon avtomatik to'xtatiladi.)
   - Agar bitta mijozning `debtBalance` qoldig'i mos kelmasa → **Mijozlar → [Mijoz] → Solishtirish** tugmasini bosing. (20 000+ qarz yozuvida ham avtomatik himoya ishlaydi.)
   - Agar asosiy hujjatlar yo'qolgan yoki buzilgan bo'lsa → Standard Firebase GCS eksportidan yangi **staging** Firestore bazasiga import qiling (`gcloud firestore import`), tekshiring va faqat tasdiqlangach asosiy bazaga qaytaring.
3. **Tiklashdan keyingi majburiy tekshiruvlar**:
   - `Balansni solishtirish` → **100% mos** natijasini ko'ring.
   - `Naqd kassa` va `Bank/Karta` balanslarini oxirgi tasdiqlangan Excel/bank ko'chirma bilan solishtiring.
   - Asosiy rollar (`super_admin`, `boss`, `employee`) login va ruxsatlarini tekshiring.
   - `auditLogs` ga `ledger_reconciled` yozuvi tushganini tasdiqlang.

---

## 5. RPO / RTO maqsadlari (Standard Firebase yoqilganda)

| Ko'rsatkich | Hozirgi Starter Tier | Standard Firebase (PITR + Daily Export) |
|---|---|---|
| **RPO** (maksimal ma'lumot yo'qotish oynasi) | Qo'lda eksport oralig'iga bog'liq | 1 daqiqa (PITR) / 24 soat (kunlik eksport) |
| **RTO** (tiklash vaqti) | Qo'lda importga bog'liq | 30–120 daqiqa |
| **Backup tasdiqlanishi** | Amalda avtomatik backup yo'q | Choraklik restore-drill tavsiya etiladi |
