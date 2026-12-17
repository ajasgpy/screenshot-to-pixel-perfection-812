import Decimal from 'decimal.js';
import { z } from 'zod';
import { TAXES } from './domain';

export type OperationKind = 'acquisition' | 'sale';
export const operationSearchSchema = z.object({ status: z.string().optional(), product: z.string().optional(), channel: z.string().optional(), from: z.string().optional(), to: z.string().optional(), page: z.number().optional() });
export type OperationFilters = z.infer<typeof operationSearchSchema>;
const decimalInput = z.union([z.string(), z.number()]).transform(value => String(value === '' ? '0' : value)).refine(value => {
  try { const n = new Decimal(value); return n.isFinite() && n.gte(0) && n.lte('999999999999.99'); } catch { return false; }
}, 'Informe um valor válido, não negativo.');
export const actualTaxSchema = z.object({ tax: z.enum(TAXES), treatment: z.enum(['applicable', 'not_applicable', 'zeroed']), amount: decimalInput, credit: decimalInput }).refine(tax => new Decimal(tax.credit).lte(tax.amount), 'O crédito não pode superar o débito do próprio tributo.');
export type ActualTax = z.infer<typeof actualTaxSchema>;
export const emptyActualTaxes = (): ActualTax[] => TAXES.map(tax => ({ tax, treatment: 'not_applicable', amount: '0', credit: '0' }));
export const operationSchema = z.object({
  product_id: z.uuid('Selecione um produto válido.'), channel_id: z.union([z.uuid(), z.literal('')]).default(''),
  operation_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe uma data válida.').refine(value => {
    const date = new Date(value + 'T12:00:00Z'); return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= '1900-01-01';
  }, 'Informe uma data válida.'),
  quantity: decimalInput, unit_amount: decimalInput, freight: decimalInput, other_expenses: decimalInput,
  unit_cost: decimalInput.default('0'), discount: decimalInput.default('0'), fee: decimalInput.default('0'), packaging: decimalInput.default('0'),
  notes: z.string().max(2000).default(''), tax_entries: actualTaxSchema.array().length(6).refine(taxes => new Set(taxes.map(tax => tax.tax)).size === 6, 'Informe os seis tributos sem duplicar componentes.'),
});
export type OperationInput = z.infer<typeof operationSchema>;
export function todayLocal() { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`; }
export function validateDeferral(input: OperationInput, today = todayLocal()) {
  if (new Decimal(input.quantity).lte(0)) throw new Error('A quantidade deve ser maior que zero para deferir.');
  if (input.operation_date > today) throw new Error('A data não pode ser futura para deferir.');
}
export function calculateOperation(kind: OperationKind, raw: unknown) {
  const input = operationSchema.parse(raw);
  const q = new Decimal(input.quantity);
  const gross = q.times(input.unit_amount);
  const tax = input.tax_entries.reduce((sum, entry) => entry.treatment === 'applicable' ? sum.plus(new Decimal(entry.amount).minus(entry.credit)) : sum, new Decimal(0));
  const commonExpenses = new Decimal(input.freight).plus(input.other_expenses).plus(tax);
  const total = gross.plus(commonExpenses);
  const discount = new Decimal(input.discount);
  if (kind === 'sale' && discount.gt(gross)) throw new Error('O desconto não pode superar o valor bruto da venda.');
  const deductions = commonExpenses.plus(discount).plus(input.fee).plus(input.packaging);
  const net = gross.minus(deductions);
  const cost = q.times(input.unit_cost);
  const result = net.minus(cost);
  const revenueAfterDiscount = gross.minus(discount);
  return { gross: gross.toString(), taxes: tax.toString(), total: total.toString(), unitCost: q.gt(0) ? total.div(q).toString() : '0', deductions: deductions.toString(), net: net.toString(), merchandiseCost: cost.toString(), result: result.toString(), margin: revenueAfterDiscount.gt(0) ? result.div(revenueAfterDiscount).times(100).toString() : '0' };
}
export function countsAsReal(status: string) { return status === 'deferred'; }
export const statusLabels: Record<string, string> = { draft: 'Rascunho', deferred: 'Deferida', cancelled: 'Cancelada' };
export function statusCaption(status: string) { return countsAsReal(status) ? 'Dado Real (Deferida)' : status === 'draft' ? 'Rascunho / Não contabilizado' : 'Cancelada / Não contabilizada'; }
export function operationPayload(kind: OperationKind, input: OperationInput) {
  const common = { product_id: input.product_id, operation_date: input.operation_date, quantity: input.quantity, unit_amount: input.unit_amount, freight: input.freight, other_expenses: input.other_expenses, notes: input.notes,
    tax_entries: input.tax_entries.map(tax => ({ ...tax, amount: Number(tax.treatment === 'applicable' ? tax.amount : 0), credit: Number(tax.treatment === 'applicable' ? tax.credit : 0) })) };
  return kind === 'acquisition' ? common : { ...common, channel_id: input.channel_id || null, unit_cost: input.unit_cost, discount: input.discount, fee: input.fee, packaging: input.packaging };
}
