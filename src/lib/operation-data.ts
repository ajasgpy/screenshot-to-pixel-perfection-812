import { queryOptions } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { z } from 'zod';
import type { OperationKind, OperationFilters } from './operations';
export type Acquisition = Database['public']['Tables']['acquisitions']['Row'];
export type Sale = Database['public']['Tables']['sales']['Row'];
export type Operation = Acquisition | Sale;
export const totalsSchema = z.object({ count: z.number(), quantity: z.string(), total: z.string(), gross: z.string(), result: z.string() });
export const PAGE_SIZE = 25;
const validUuid = (value?: string) => value && z.uuid().safeParse(value).success ? value : undefined;
const validDate = (value?: string) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : undefined;
export function cleanFilters(filters: OperationFilters) {
  return { status: ['draft','deferred','cancelled'].includes(filters.status ?? '') ? filters.status : undefined, product: validUuid(filters.product), channel: validUuid(filters.channel), from: validDate(filters.from), to: validDate(filters.to), page: Math.max(1, Math.min(100000, Math.floor(filters.page ?? 1))) };
}
export function operationsOptions(user: string, tenant: string, kind: OperationKind, filters: OperationFilters) {
  const f = cleanFilters(filters);
  return queryOptions({ queryKey: ['operations', user, tenant, kind, f], queryFn: async () => {
    let rows: Operation[] = []; let count = 0; let offset = (f.page-1)*PAGE_SIZE;
    while (rows.length < PAGE_SIZE) {
      let query = supabase.from(kind === 'acquisition' ? 'acquisitions' : 'sales').select('*', { count: 'exact' }).eq('tenant_id', tenant).order('operation_date',{ascending:false}).order('id').range(offset, offset + PAGE_SIZE - rows.length - 1);
      if (f.status) query = query.eq('status', f.status);
      if (f.product) query = query.eq('product_id', f.product);
      if (f.channel && kind === 'sale') query = query.eq('channel_id', f.channel);
      if (f.from) query = query.gte('operation_date', f.from);
      if (f.to) query = query.lte('operation_date', f.to);
      const result = await query;
      if (result.error) throw result.error;
      count = result.count ?? 0; rows = [...rows, ...result.data]; offset += result.data.length;
      if (!result.data.length || offset >= count) break;
    }
    const result = await supabase.rpc('operation_totals', { p_tenant: tenant, p_kind: kind, ...(f.product ? {p_product:f.product}:{}), ...(f.channel && kind === 'sale' ? {p_channel:f.channel}:{}), ...(f.from ? {p_from:f.from}:{}), ...(f.to ? {p_to:f.to}:{}) });
    if (result.error) throw result.error;
    return { rows, count, totals: totalsSchema.parse(result.data) };
  } });
}
