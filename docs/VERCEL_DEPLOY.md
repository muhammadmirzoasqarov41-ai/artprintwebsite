# ARTPRINT — Vercel’ga deploy qilish qo‘llanmasi

Loyiha **Vercel** uchun to‘liq tayyorlangan (`vercel.json`, `next.config.ts`, `next/font/google`, `NEXT_PUBLIC_FIREBASE_*` qo‘llab-quvvatlovi va xavfsizlik sarlavhalari).

## 1. GitHub’ga yuklash
Loyihani GitHub repository’ga push qiling.

## 2. Vercel’da loyiha yaratish
1. [vercel.com](https://vercel.com) → **Add New Project** → GitHub repo’ni tanlang.
2. Framework avtomatik **Next.js** sifatida aniqlanadi.
3. Build command: `npm run build` (standart).
4. **Deploy** tugmasini bosing.

## 3. Environment Variables (ixtiyoriy)
Agar hozirgi mavjud Firebase loyihangiz bilan ishlatmoqchi bo‘lsangiz, qo‘shimcha o‘zgaruvchi shart emas — `firebase-applet-config.json` avtomatik ishlaydi.

Agar boshqa (o‘zingizning) Firebase loyihangizga ulamoqchi bo‘lsangiz, Vercel → **Settings → Environment Variables** bo‘limiga quyidagilarni kiriting:
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_DATABASE_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`

## 4. Firebase Authorized Domains (MUHIM!)
Deploy tugagandan so‘ng kirish (login) ishlashi uchun:
1. Firebase Console → **Authentication → Settings → Authorized domains**.
2. **Add domain** tugmasini bosib, Vercel domeningizni qo‘shing (masalan: `artprint-pos.vercel.app` yoki shaxsiy domeningiz).

## 5. Tekshirish
- `/login` sahifasidan kiring.
- Kirim/chiqim saqlash, chek chop etish, dark mode va hisobotlarni tekshiring.
- Agar kelajakda ko‘p nusxali (multi-instance) qat’iy rate-limiting kerak bo‘lsa, `/api/auth/login-guard` ichidagi in-memory `Map` o‘rniga Upstash Redis yoki Firestore Admin counter ulang.
