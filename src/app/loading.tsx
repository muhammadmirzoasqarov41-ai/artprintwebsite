import { CatLoader } from '@/components/pos/CatLoader';

export default function Loading() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <CatLoader size="lg" label="Yuklanmoqda..." />
    </div>
  );
}
