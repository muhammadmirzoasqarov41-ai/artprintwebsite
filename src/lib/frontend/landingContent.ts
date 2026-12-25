import { MIN_MONTHLY_SUBSCRIPTION_UZS } from '@/lib/saas/schemas';

export const LANDING_SEO = {
  title: 'AnjurXKassa — Biznesingiz moliyasini to‘liq nazorat qiling',
  description:
    'Kirim, chiqim, mijozlar, xodimlar va moliyaviy hisobotlarni yagona zamonaviy POS tizimda boshqaring. Minimal oylik obuna 100 000 so‘m / oy.',
  siteName: 'AnjurXKassa',
} as const;

export const LANDING_HERO = {
  headline: 'Biznesingiz moliyasini to‘liq nazorat qiling.',
  description:
    'Kirim, chiqim, mijozlar va hisobotlarni yagona zamonaviy tizimda boshqaring.',
  primaryCta: 'Boshlash',
  secondaryCta: 'Imkoniyatlarni ko‘rish',
} as const;

export const LANDING_PRICING = {
  monthlyPriceUzs: MIN_MONTHLY_SUBSCRIPTION_UZS,
  priceDisplay: '100 000',
  currencyUnit: 'so‘m / oy',
  billingCycleLabel: 'Minimal oylik obuna narxi',
  billingNote: 'Yakuniy tarif paketlari keyingi bosqichda belgilanadi',
} as const;

export const LANDING_FAQ_ITEMS = [
  {
    value: 'faq-price',
    question: 'AnjurXKassa narxi qancha?',
    answer:
      'Minimal oylik obuna narxi 100 000 so‘m / oy etib belgilangan. Qo‘shimcha tarif paketlari, sinov muddati yoki imtiyozli davr shartlari hozircha tasdiqlanmagan va sun’iy ravishda o‘ylab topilmagan.',
  },
  {
    value: 'faq-modules',
    question: 'Modulni o‘chirsam, undagi ma‘lumotlar o‘chib ketadimi?',
    answer:
      'Yo‘q. Ixtiyoriy modul o‘chirilganda faqat tegishli bo‘lim menyudan yashiriladi. Avval kiritilgan barcha tranzaksiyalar, mijozlar va hisobotlar saqlanib qoladi va modul qayta yoqilganda yana ko‘rinadi.',
  },
  {
    value: 'faq-businesses',
    question: 'Qaysi turdagi bizneslar uchun mos keladi?',
    answer:
      'Poligrafiya va bosmaxonalar, reklama agentliklari, savdo do‘konlari hamda xizmat ko‘rsatish markazlari uchun moslangan. Har bir biznes alohida izolyatsiyalangan muhitda ishlaydi.',
  },
  {
    value: 'faq-receipts',
    question: 'Chek chop etish va hisobot eksporti bormi?',
    answer:
      'Ha. Mavjud ARTPRINT POS tajribasi asosida 80mm termal chek, A4 formatda chop etish hamda Excel va CSV eksport imkoniyatlari qo‘llab-quvvatlanadi.',
  },
  {
    value: 'faq-security',
    question: 'Xodimlarning parollari qanday himoyalanadi?',
    answer:
      'Administratorlar foydalanuvchilarning haqiqiy parollarini hech qachon ko‘ra olmaydi. Parolni tiklash va majburiy yangilash jarayonlari xavfsiz autentifikatsiya mexanizmlari orqali boshqariladi.',
  },
  {
    value: 'faq-preview',
    question: 'Hozir ko‘rsatilayotgan raqamlar haqiqiymi?',
    answer:
      'Landing sahifadagi boshqaruv paneli maketi va preview ekranlaridagi raqamlar namuna (demo ma‘lumotlar) sifatida keltirilgan. Ro‘yxatdan o‘tish va SaaS to‘lov integratsiyasi keyingi backend bosqichida ulanadi.',
  },
] as const;
