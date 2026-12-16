import Decimal from 'decimal.js';
import { z } from 'zod';

export const TAXES = ['CBS', 'IBS', 'ICMS', 'ISS', 'IPI', 'IS'] as const;
export const percentage = z.coerce.number().finite().min(0, 'O percentual não pode ser negativo.').lt(100, 'O percentual deve ser menor que 100%.');
export const money = z.coerce.number().finite().min(0, 'O valor não pode ser negativo.').max(999999999999.99);
export const organizationSchema = z.object({ name: z.string().trim().min(2, 'Informe o nome da organização.').max(100) });
export const channelSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do canal.').max(100),
  kind: z.enum(['marketplace', 'online', 'physical', 'direct']),
  commission_rate: percentage,
  fixed_fee: money,
  tax_rate: percentage,
  packaging_cost: money,
  logistics_cost: money,
  active: z.boolean(),
});
export const productSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome do produto.').max(160),
  sku: z.string().trim().min(1, 'Informe o código do produto.').max(80),
  ean: z.string().regex(/^$|^(\d{8}|\d{12}|\d{13}|\d{14})$/, 'EAN deve ter 8, 12, 13 ou 14 dígitos.'),
  unit: z.enum(['UN', 'KG', 'L', 'M', 'CX']),
  supplier_name: z.string().trim().max(160, 'O fornecedor deve ter no máximo 160 caracteres.'),
  base_cost: money,
  inbound_freight: money,
  ipi_cost: money,
  icms_st_cost: money,
  additional_cost: money,
  stock_quantity: money,
  active: z.boolean(),
});
export const taxSchema = z.object({
  tax: z.enum(TAXES),
  treatment: z.enum(['inherit', 'applicable', 'not_applicable', 'specific', 'zeroed']),
  rate: percentage,
  credit_rate: percentage,
}).transform(rule => rule.treatment === 'zeroed' ? { ...rule, rate: 0, credit_rate: 0 } : rule);
export type TaxRule = z.infer<typeof taxSchema>;
export const simulationSchema = z.object({
  desired_margin: z.coerce.number().finite().min(0, 'A margem líquida não pode ser negativa.').lt(100, 'A margem líquida desejada deve ser menor que 100%.'),
  units_per_order: z.coerce.number().finite().int('A quantidade por pedido deve ser um número inteiro.').min(1, 'A quantidade por pedido deve ser inteira e maior ou igual a 1.'),
  commission_rate: percentage,
  channel_tax_rate: percentage,
  fixed_fee: money,
  packaging_cost: money,
  logistics_cost: money,
  other_expenses: money,
  reference_price: money,
});

export const emptyTaxes = (inherit = false): TaxRule[] => TAXES.map((tax) => ({
  tax,
  treatment: inherit ? 'inherit' : 'not_applicable',
  rate: 0,
  credit_rate: 0,
}));

function decimalParts(value: number | string, maximumFractionDigits: number) {
  const decimal = new Decimal(value === '' ? 0 : value);
  const fixed = decimal.abs().toFixed(maximumFractionDigits);
  const [whole = '0', fraction = ''] = fixed.split('.');
  return {
    sign: decimal.isNegative() ? '-' : '',
    whole: whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
    fraction,
  };
}

export const currency = (value: number | string) => {
  const { sign, whole, fraction } = decimalParts(value, 2);
  return `${sign}R$ ${whole},${fraction}`;
};

export const percent = (value: number | string) => {
  const { sign, whole, fraction } = decimalParts(value, 4);
  const trimmed = fraction.replace(/0+$/, '');
  return `${sign}${whole}${trimmed ? `,${trimmed}` : ''}%`;
};

export const kindLabels: Record<string, string> = {
  marketplace: 'Marketplace',
  online: 'Loja online',
  physical: 'Loja física',
  direct: 'Venda direta',
};
