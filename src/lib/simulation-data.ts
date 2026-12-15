import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { taxSchema, emptyTaxes, type TaxRule } from './domain';
import type { Database } from '@/integrations/supabase/types';

export type Simulation = Database['public']['Tables']['pricing_simulations']['Row'];
export function readScenarioTaxes(value: unknown): TaxRule[] {
  const parsed = taxSchema.array().safeParse(value);
  if (!parsed.success) throw new Error('Os tributos desta simulação são inválidos. Revise o cenário.');
  return emptyTaxes(true).map(rule => parsed.data.find(item => item.tax === rule.tax) ?? rule);
}
export function simulationDataOptions(userId: string, tenantId: string, productId: string) {
  return queryOptions({
    queryKey: ['simulation-data', userId, tenantId, productId],
    queryFn: async () => {
      const [scenarios, taxes] = await Promise.all([
        supabase.from('pricing_simulations').select('*').eq('tenant_id', tenantId).eq('product_id', productId).order('created_at').order('id').limit(100),
        supabase.from('product_tax_rules').select('tax,treatment,rate,credit_rate').eq('tenant_id', tenantId).eq('product_id', productId).limit(6),
      ]);
      if (scenarios.error) throw scenarios.error;
      if (taxes.error) throw taxes.error;
      return { scenarios: scenarios.data, taxes: taxSchema.array().parse(taxes.data) };
    },
  });
}
