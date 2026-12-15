import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { pageHead } from '@/lib/metadata';
import { PricingPage } from '@/components/pricing-page';

export const Route = createFileRoute('/precificacao')({
  validateSearch: z.object({ produto: z.string().optional() }),
  head: () => pageHead('Precificação', 'Simule preços por produto e canal, compare lucros e entenda a composição dos custos e tributos.'),
  component: Pricing,
});
function Pricing() {
  const { produto } = Route.useSearch();
  return <PricingPage productId={produto ?? ''} />;
}
