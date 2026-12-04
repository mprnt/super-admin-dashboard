import { ShopView } from '@/components/views/shops';

export default async function ShopPage({ params }: { params: Promise<{ shopId: string }> }) {
  const resolved = await params;
  return <ShopView shopId={resolved.shopId} />;
}
