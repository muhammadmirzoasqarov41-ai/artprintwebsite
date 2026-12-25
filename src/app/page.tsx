import type { Metadata } from 'next';
import { HomeRouteEntry } from '@/components/landing/HomeRouteEntry';
import {
  LANDING_FAQ_ITEMS,
  LANDING_PRICING,
  LANDING_SEO,
} from '@/lib/frontend/landingContent';

export const metadata: Metadata = {
  title: LANDING_SEO.title,
  description: LANDING_SEO.description,
  openGraph: {
    type: 'website',
    locale: 'uz_UZ',
    siteName: LANDING_SEO.siteName,
    title: LANDING_SEO.title,
    description: LANDING_SEO.description,
  },
  twitter: {
    card: 'summary_large_image',
    title: LANDING_SEO.title,
    description: LANDING_SEO.description,
  },
};

const softwareApplicationSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'AnjurXKassa',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  inLanguage: 'uz',
  description: LANDING_SEO.description,
  offers: {
    '@type': 'Offer',
    price: String(LANDING_PRICING.monthlyPriceUzs),
    priceCurrency: 'UZS',
    description: LANDING_PRICING.billingCycleLabel,
  },
};

const faqPageSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: LANDING_FAQ_ITEMS.map((item) => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: item.answer,
    },
  })),
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(softwareApplicationSchema).replace(/</g, '\\u003c'),
        }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqPageSchema).replace(/</g, '\\u003c'),
        }}
      />
      <HomeRouteEntry />
    </>
  );
}
