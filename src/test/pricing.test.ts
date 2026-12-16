import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { simulationSchema, emptyTaxes, taxSchema } from '@/lib/domain';
import { calculatePricing, resolveTaxRules, restoreChannelDefaults, scenarioFromChannel, highestProfit } from '@/lib/pricing';

const acquisition = {
  base_cost: 20,
  inbound_freight: 2,
  ipi_cost: 1,
  icms_st_cost: '0.50',
  additional_cost: '1.50',
  stock_quantity: 12,
};
const channel = { commission_rate: 10, tax_rate: 2, fixed_fee: 3, packaging_cost: 1, logistics_cost: 4 };
const scenario = {
  desired_margin: 13,
  units_per_order: 2,
  commission_rate: 10,
  channel_tax_rate: 2,
  fixed_fee: 3,
  packaging_cost: 1,
  logistics_cost: 4,
  other_expenses: 2,
  reference_price: 40,
};
const taxes = emptyTaxes().map((rule) => rule.tax === 'CBS' ? { ...rule, treatment: 'applicable' as const, rate: 8, credit_rate: 3 } : rule);

describe('Motor de precificação da Etapa 2', () => {
  it('destaca o maior lucro, reconhece empates e não inventa vencedor sem projeções', () => {
    expect(highestProfit(['5.57','4.85','5.570'])).toBe('5.57');
    expect(new Decimal('5.570').eq(highestProfit(['5.57','5.570'])!)).toBe(true);
    expect(highestProfit([])).toBeNull();
  });
  it('divide todas as despesas fixas pela quantidade de unidades do pedido', () => {
    const result = calculatePricing(acquisition, scenario, emptyTaxes());
    expect(result.fixedPerUnit).toBe('5');
    expect(result.fixedFeePerUnit).toBe('1.5');
    expect(result.packagingPerUnit).toBe('0.5');
    expect(result.logisticsPerUnit).toBe('2');
    expect(result.otherExpensesPerUnit).toBe('1');
  });
  it('limita crédito ao débito do próprio tributo e não gera crédito em componente não aplicável', () => {
    const rules = emptyTaxes().map(rule => ({...rule, rate:5, credit_rate:9, treatment:rule.tax==='CBS'?'applicable' as const:'not_applicable' as const}));
    const result = calculatePricing(acquisition, scenario, rules);
    expect(result.taxLines.every(line => line.net_amount === '0')).toBe(true);
    expect(result.taxLines.find(line => line.tax === 'CBS')?.credit_amount).toBe(result.taxLines.find(line => line.tax === 'CBS')?.gross_amount);
    expect(result.taxLines.find(line => line.tax === 'IBS')?.credit_amount).toBe('0');
  });
  it('soma todos os custos de aquisição por unidade', () => {
    const result = calculatePricing(acquisition, scenario, taxes);
    expect(result.acquisitionCost).toBe('25');
    expect(result.acquisitionComponents.map((item) => item.value)).toEqual(['20', '2', '1', '0.5', '1.5']);
  });

  it('calcula preço projetado, equilíbrio, despesas, líquido, lucro e estoque potencial', () => {
    const result = calculatePricing(acquisition, scenario, taxes);
    expect(new Decimal(result.projectedPrice).toFixed(2)).toBe('42.86');
    expect(new Decimal(result.breakEvenPrice).toFixed(2)).toBe('36.14');
    expect(new Decimal(result.totalExpenses).toFixed(2)).toBe('12.29');
    expect(new Decimal(result.netReceived).toFixed(2)).toBe('30.57');
    expect(new Decimal(result.profit).toFixed(2)).toBe('5.57');
    expect(new Decimal(result.margin).toFixed(2)).toBe('13.00');
    expect(new Decimal(result.stockPotential).toFixed(2)).toBe('66.86');
  });

  it('compara o preço de referência sem substituir o preço projetado', () => {
    const result = calculatePricing(acquisition, scenario, taxes);
    expect(new Decimal(result.referenceProfit).toFixed(2)).toBe('3.20');
    expect(new Decimal(result.referenceMargin).toFixed(2)).toBe('8.00');
    expect(new Decimal(result.projectedPrice).toFixed(2)).toBe('42.86');
    expect(scenario.reference_price).toBe(40);
  });

  it('mantém precisão decimal na composição de centavos', () => {
    const result = calculatePricing(
      { base_cost: '0.10', inbound_freight: '0.20', ipi_cost: 0, icms_st_cost: 0, additional_cost: 0, stock_quantity: 0 },
      { ...scenario, desired_margin: 0, units_per_order: 1, commission_rate: 0, channel_tax_rate: 0, fixed_fee: 0, packaging_cost: 0, logistics_cost: 0, other_expenses: 0, reference_price: 0 },
      emptyTaxes(),
    );
    expect(result.acquisitionCost).toBe('0.3');
    expect(result.projectedPrice).toBe('0.3');
  });

  it('aceita margem zero e bloqueia margem negativa ou maior/igual a 100%', () => {
    expect(simulationSchema.safeParse({ ...scenario, desired_margin: 0 }).success).toBe(true);
    expect(simulationSchema.safeParse({ ...scenario, desired_margin: -0.01 }).success).toBe(false);
    expect(simulationSchema.safeParse({ ...scenario, desired_margin: 100 }).success).toBe(false);
    expect(() => calculatePricing(acquisition, { ...scenario, desired_margin: 100 }, taxes)).toThrow('menor que 100%');
  });

  it('exige quantidade inteira maior ou igual a um', () => {
    expect(simulationSchema.safeParse({ ...scenario, units_per_order: 0 }).success).toBe(false);
    expect(simulationSchema.safeParse({ ...scenario, units_per_order: 1.5 }).success).toBe(false);
    expect(simulationSchema.safeParse({ ...scenario, units_per_order: 1 }).success).toBe(true);
    expect(() => calculatePricing(acquisition, { ...scenario, units_per_order: 0 }, taxes)).toThrow('inteira e maior ou igual a 1');
  });

  it('bloqueia custos e percentuais negativos', () => {
    expect(() => calculatePricing({ ...acquisition, inbound_freight: -0.01 }, scenario, taxes)).toThrow('não pode ser negativo');
    expect(() => calculatePricing(acquisition, { ...scenario, commission_rate: -1 }, taxes)).toThrow('não pode ser negativo');
    expect(simulationSchema.safeParse({ ...scenario, other_expenses: -1 }).success).toBe(false);
  });

  it('bloqueia uma soma de margem, taxas e tributos igual ou superior a 100%', () => {
    expect(() => calculatePricing(acquisition, { ...scenario, desired_margin: 83 }, taxes)).toThrow('soma de margem, taxas e tributos');
  });

  it('normaliza alíquota e crédito para zero quando marcado como zerado', () => {
    expect(taxSchema.parse({tax:'IPI',treatment:'zeroed',rate:8,credit_rate:2})).toMatchObject({rate:0,credit_rate:0});
  });

  it('distingue tributo ativo, não aplicável e zerado', () => {
    const zeroed = taxes.map((rule) => rule.tax === 'CBS' ? { ...rule, treatment: 'zeroed' as const } : rule);
    const result = calculatePricing(acquisition, scenario, zeroed);
    const cbs = result.taxLines.find((line) => line.tax === 'CBS');
    const isLine = result.taxLines.find((line) => line.tax === 'IS');
    expect(cbs?.effective_rate).toBe('0');
    expect(cbs?.net_amount).toBe('0');
    expect(isLine?.treatment).toBe('not_applicable');
    expect(isLine?.net_amount).toBe('0');
  });

  it('herda o perfil e permite substituição específica no cenário', () => {
    const profile = emptyTaxes().map((rule) => rule.tax === 'IBS' ? { ...rule, treatment: 'applicable' as const, rate: 12, credit_rate: 2 } : rule);
    const overrides = emptyTaxes(true).map((rule) => rule.tax === 'IBS' ? { ...rule, treatment: 'specific' as const, rate: 6, credit_rate: 1 } : rule);
    const resolved = resolveTaxRules(profile, overrides);
    expect(resolved.find((rule) => rule.tax === 'IBS')).toMatchObject({ rate: 6, credit_rate: 1, treatment: 'specific' });
    expect(resolved.find((rule) => rule.tax === 'CBS')?.treatment).toBe('not_applicable');
  });

  it('restaura somente os padrões do canal sem mutar o cadastro global', () => {
    const draft = { ...scenarioFromChannel(channel), commission_rate: 25, desired_margin: 20, other_expenses: 9 };
    const restored = restoreChannelDefaults(draft, channel);
    expect(restored).toMatchObject({ commission_rate: 10, channel_tax_rate: 2, fixed_fee: 3, packaging_cost: 1, logistics_cost: 4, desired_margin: 20, other_expenses: 9 });
    expect(draft.commission_rate).toBe(25);
    expect(channel.commission_rate).toBe(10);
  });
});
