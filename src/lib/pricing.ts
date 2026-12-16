import Decimal from 'decimal.js';
import { emptyTaxes, type TaxRule } from './domain';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
type Numeric = number | string;

export type AcquisitionInput = {
  base_cost: Numeric;
  inbound_freight: Numeric;
  ipi_cost: Numeric;
  icms_st_cost: Numeric;
  additional_cost: Numeric;
  stock_quantity: Numeric;
};

export type ScenarioInput = {
  desired_margin: Numeric;
  units_per_order: Numeric;
  commission_rate: Numeric;
  channel_tax_rate: Numeric;
  fixed_fee: Numeric;
  packaging_cost: Numeric;
  logistics_cost: Numeric;
  other_expenses: Numeric;
  reference_price: Numeric;
};

export type ChannelDefaults = {
  commission_rate: Numeric;
  tax_rate: Numeric;
  fixed_fee: Numeric;
  packaging_cost: Numeric;
  logistics_cost: Numeric;
};

export type TaxLine = TaxRule & {
  effective_rate: string;
  gross_amount: string;
  credit_amount: string;
  net_amount: string;
};

export type PricingResult = {
  acquisitionCost: string;
  acquisitionComponents: { key: keyof Omit<AcquisitionInput, 'stock_quantity'>; label: string; value: string }[];
  projectedPrice: string;
  breakEvenPrice: string;
  totalExpenses: string;
  netReceived: string;
  profit: string;
  margin: string;
  stockPotential: string;
  referencePrice: string;
  referenceProfit: string;
  referenceMargin: string;
  fixedPerUnit: string;
  commissionAmount: string;
  channelTaxAmount: string;
  fixedFeePerUnit: string;
  packagingPerUnit: string;
  logisticsPerUnit: string;
  otherExpensesPerUnit: string;
  percentageWithoutMargin: string;
  totalPercentage: string;
  taxLines: TaxLine[];
};

const decimal = (value: Numeric) => new Decimal(value === '' ? 0 : value);

function requireNonNegative(value: Numeric, label: string) {
  const parsed = decimal(value);
  if (!parsed.isFinite() || parsed.isNegative()) throw new Error(`${label} não pode ser negativo.`);
  return parsed;
}

function requirePercentage(value: Numeric, label: string) {
  const parsed = requireNonNegative(value, label);
  if (parsed.gte(100)) throw new Error(`${label} deve ser menor que 100%.`);
  return parsed;
}

export function scenarioFromChannel(channel: ChannelDefaults): ScenarioInput & { tax_rules: TaxRule[] } {
  return {
    desired_margin: 10,
    units_per_order: 1,
    commission_rate: channel.commission_rate,
    channel_tax_rate: channel.tax_rate,
    fixed_fee: channel.fixed_fee,
    packaging_cost: channel.packaging_cost,
    logistics_cost: channel.logistics_cost,
    other_expenses: 0,
    reference_price: 0,
    tax_rules: emptyTaxes(true),
  };
}

export function restoreChannelDefaults<T extends ScenarioInput>(scenario: T, channel: ChannelDefaults): T {
  return {
    ...scenario,
    commission_rate: channel.commission_rate,
    channel_tax_rate: channel.tax_rate,
    fixed_fee: channel.fixed_fee,
    packaging_cost: channel.packaging_cost,
    logistics_cost: channel.logistics_cost,
  };
}

export function resolveTaxRules(base: TaxRule[], overrides: TaxRule[]): TaxRule[] {
  return emptyTaxes(true).map(({ tax }) => {
    const inherited = base.find((rule) => rule.tax === tax) ?? { tax, treatment: 'not_applicable' as const, rate: 0, credit_rate: 0 };
    const override = overrides.find((rule) => rule.tax === tax);
    if (!override || override.treatment === 'inherit') return { ...inherited, tax };
    if (override.treatment === 'zeroed') return { ...override, rate: 0, credit_rate: 0 };
    return { ...override };
  });
}

export function calculatePricing(acquisition: AcquisitionInput, scenario: ScenarioInput, taxRules: TaxRule[]): PricingResult {
  const acquisitionComponents = ([
    ['base_cost', 'Compra unitária'],
    ['inbound_freight', 'Frete de entrada'],
    ['ipi_cost', 'IPI na aquisição'],
    ['icms_st_cost', 'ICMS-ST'],
    ['additional_cost', 'Outros custos de entrada'],
  ] as const).map(([key, label]) => ({
    key,
    label,
    value: requireNonNegative(acquisition[key], label),
  }));
  const acquisitionCost = acquisitionComponents.reduce((sum, item) => sum.plus(item.value), new Decimal(0));
  const stock = requireNonNegative(acquisition.stock_quantity, 'O estoque');
  const margin = requirePercentage(scenario.desired_margin, 'A margem líquida desejada');
  const units = decimal(scenario.units_per_order);
  if (!units.isFinite() || !units.isInteger() || units.lt(1)) throw new Error('A quantidade por pedido deve ser inteira e maior ou igual a 1.');

  const commissionRate = requirePercentage(scenario.commission_rate, 'A comissão');
  const channelTaxRate = requirePercentage(scenario.channel_tax_rate, 'Os impostos e encargos do canal');
  const fixedFee = requireNonNegative(scenario.fixed_fee, 'A tarifa fixa');
  const packaging = requireNonNegative(scenario.packaging_cost, 'A embalagem');
  const logistics = requireNonNegative(scenario.logistics_cost, 'O frete de saída');
  const otherExpenses = requireNonNegative(scenario.other_expenses, 'As outras despesas');
  const referencePrice = requireNonNegative(scenario.reference_price, 'O preço de referência');

  const fixedPerUnit = fixedFee.plus(packaging).plus(logistics).plus(otherExpenses).div(units);
  const percentageWithoutMargin = commissionRate.plus(channelTaxRate).plus(
    taxRules.reduce((sum, rule) => {
      if (rule.treatment === 'not_applicable' || rule.treatment === 'zeroed') return sum;
      const rate = requirePercentage(rule.rate, `A alíquota de ${rule.tax}`);
      const credit = requirePercentage(rule.credit_rate, `O crédito de ${rule.tax}`);
      return sum.plus(Decimal.max(0, rate.minus(credit)));
    }, new Decimal(0)),
  );
  const totalPercentage = percentageWithoutMargin.plus(margin);
  if (totalPercentage.gte(100)) throw new Error('A soma de margem, taxas e tributos deve ser menor que 100%.');

  const numerator = acquisitionCost.plus(fixedPerUnit);
  const projectedPrice = numerator.div(new Decimal(1).minus(totalPercentage.div(100)));
  const breakEvenPrice = numerator.div(new Decimal(1).minus(percentageWithoutMargin.div(100)));
  const priceMultiplier = projectedPrice.div(100);
  const commissionAmount = projectedPrice.times(commissionRate).div(100);
  const channelTaxAmount = projectedPrice.times(channelTaxRate).div(100);
  const taxLines: TaxLine[] = taxRules.map((rule) => {
    const inactive = rule.treatment === 'not_applicable' || rule.treatment === 'zeroed';
    const rate = inactive ? new Decimal(0) : requirePercentage(rule.rate, `A alíquota de ${rule.tax}`);
    const credit = inactive ? new Decimal(0) : requirePercentage(rule.credit_rate, `O crédito de ${rule.tax}`);
    const gross = projectedPrice.times(rate).div(100);
    const creditAmount = Decimal.min(gross, projectedPrice.times(credit).div(100));
    return {
      ...rule,
      rate: rate.toNumber(),
      credit_rate: credit.toNumber(),
      effective_rate: Decimal.max(0, rate.minus(credit)).toString(),
      gross_amount: gross.toString(),
      credit_amount: creditAmount.toString(),
      net_amount: gross.minus(creditAmount).toString(),
    };
  });
  const taxTotal = taxLines.reduce((sum, line) => sum.plus(line.net_amount), new Decimal(0));
  const totalExpenses = fixedPerUnit.plus(commissionAmount).plus(channelTaxAmount).plus(taxTotal);
  const netReceived = projectedPrice.minus(totalExpenses);
  const profit = netReceived.minus(acquisitionCost);
  const referenceCosts = referencePrice.times(percentageWithoutMargin).div(100).plus(fixedPerUnit);
  const referenceProfit = referencePrice.minus(referenceCosts).minus(acquisitionCost);

  return {
    acquisitionCost: acquisitionCost.toString(),
    acquisitionComponents: acquisitionComponents.map((item) => ({ ...item, value: item.value.toString() })),
    projectedPrice: projectedPrice.toString(),
    breakEvenPrice: breakEvenPrice.toString(),
    totalExpenses: totalExpenses.toString(),
    netReceived: netReceived.toString(),
    profit: profit.toString(),
    margin: projectedPrice.isZero() ? '0' : profit.div(priceMultiplier).toString(),
    stockPotential: profit.times(stock).toString(),
    referencePrice: referencePrice.toString(),
    referenceProfit: referenceProfit.toString(),
    referenceMargin: referencePrice.isZero() ? '0' : referenceProfit.div(referencePrice).times(100).toString(),
    fixedPerUnit: fixedPerUnit.toString(),
    commissionAmount: commissionAmount.toString(),
    channelTaxAmount: channelTaxAmount.toString(),
    fixedFeePerUnit: fixedFee.div(units).toString(),
    packagingPerUnit: packaging.div(units).toString(),
    logisticsPerUnit: logistics.div(units).toString(),
    otherExpensesPerUnit: otherExpenses.div(units).toString(),
    percentageWithoutMargin: percentageWithoutMargin.toString(),
    totalPercentage: totalPercentage.toString(),
    taxLines,
  };
}

export function highestProfit(values: string[]): string | null {
  return values.reduce<string | null>((highest, value) => highest === null || new Decimal(value).gt(highest) ? value : highest, null);
}
