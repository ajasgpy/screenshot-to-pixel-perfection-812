import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { TaxFields } from './tax-fields';
import { PricingDetails } from './pricing-page';
import { simulationSchema, taxSchema, currency, percent, type TaxRule } from '@/lib/domain';
import { calculatePricing, resolveTaxRules, restoreChannelDefaults, type ScenarioInput } from '@/lib/pricing';
import { readScenarioTaxes, type Simulation } from '@/lib/simulation-data';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/lib/workspace';
import type { Product, Channel } from './entity-editor';

const fields = [
  { key: 'desired_margin', label: 'Margem líquida desejada (%)', pct: true },
  { key: 'units_per_order', label: 'Unidades por pedido', integer: true },
  { key: 'commission_rate', label: 'Comissão do canal (%)', pct: true },
  { key: 'channel_tax_rate', label: 'Impostos / encargos do canal (%)', pct: true },
  { key: 'fixed_fee', label: 'Tarifa fixa por pedido (R$)' },
  { key: 'packaging_cost', label: 'Embalagem por pedido (R$)' },
  { key: 'logistics_cost', label: 'Frete de saída por pedido (R$)' },
  { key: 'other_expenses', label: 'Outras despesas por pedido (R$)' },
  { key: 'reference_price', label: 'Preço de referência / praticado (R$)' },
] as const;

export function SimulationEditor({ scenario, product, channel, baseTaxes, onClose, onSaved }: {
  scenario: Simulation; product: Product; channel: Channel | null; baseTaxes: TaxRule[]; onClose: () => void; onSaved: () => Promise<void>;
}) {
  const ws = useWorkspace();
  const [values, setValues] = useState<ScenarioInput>(() => ({ ...scenario }));
  const [rules, setRules] = useState<TaxRule[]>(() => readScenarioTaxes(scenario.tax_rules));
  const [error, setError] = useState('');
  const effectiveTaxes = resolveTaxRules(baseTaxes, rules);
  const parsed = simulationSchema.safeParse(values);
  let preview = null;
  let previewError = parsed.success ? '' : parsed.error.issues[0]?.message ?? 'Revise os valores.';
  if (parsed.success) {
    try { preview = calculatePricing(product, values, effectiveTaxes); }
    catch (caught) { previewError = caught instanceof Error ? caught.message : 'Revise o cenário.'; }
  }
  const save = useMutation({
    mutationFn: async () => {
      if (!ws.isOwner || ws.tenant?.id !== scenario.tenant_id) throw new Error('Selecione a organização deste cenário.');
      const input = simulationSchema.parse(values);
      const taxes = taxSchema.array().parse(rules).map(rule => rule.treatment === 'zeroed' ? { ...rule, rate: 0, credit_rate: 0 } : rule);
      calculatePricing(product, input, resolveTaxRules(baseTaxes, taxes));
      const result = await supabase.from('pricing_simulations').update({ ...input, tax_rules: taxes, updated_at: new Date().toISOString() }).eq('tenant_id', scenario.tenant_id).eq('product_id', product.id).eq('id', scenario.id).select('id').single();
      if (result.error) throw result.error;
    },
    onSuccess: async () => { await onSaved(); toast.success('Simulação salva. Os padrões do canal não foram alterados.'); },
    onError: () => setError('Não foi possível salvar a simulação. Revise os valores e tente novamente.'),
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (previewError) { setError(previewError); return; }
    save.mutate();
  }
  return <Dialog open onOpenChange={value => { if (!value && !save.isPending) onClose(); }}><DialogContent className="simulation-dialog max-h-[90vh] overflow-y-auto">
    <DialogTitle>Simular {channel?.name ?? 'canal'}</DialogTitle><DialogDescription>{product.name} · ajustes exclusivos deste produto + canal. Nenhuma regra global será alterada.</DialogDescription>
    <form onSubmit={submit} noValidate>
      <div className="simulation-editor-grid"><div>
        <div className="editor-section-heading"><h3>Parâmetros do cenário</h3><Button type="button" variant="outline" size="sm" disabled={!channel || save.isPending} onClick={() => { if (channel) setValues(current => restoreChannelDefaults(current, channel)); }}><RotateCcw />Restaurar padrão do canal</Button></div>
        <p className="form-hint mb-4">Padrões copiados do canal. Tarifa, embalagem, entrega e outras despesas são por pedido e divididas pela quantidade. Margem e preço de referência não são restaurados.</p>
        <div className="form-grid">{fields.map(field => <label className="field" key={field.key}><span>{field.label}</span><input type="number" min="0" max={'pct' in field ? '99.9999' : '999999999999.99'} step={'integer' in field ? '1' : 'pct' in field ? '0.0001' : '0.01'} value={values[field.key]} onChange={e => setValues(current => ({ ...current, [field.key]: e.target.value }))} /><span className="form-hint">{field.key === 'units_per_order' ? 'Inteiro ≥ 1 · necessário para projetar' : field.key === 'desired_margin' ? 'De 0% a menos de 100%' : 'Opcional · zero quando não se aplica'}</span></label>)}</div>
        <h3 className="form-section">TRIBUTAÇÃO DO CENÁRIO</h3><p className="form-hint mb-2">Herdar usa o perfil do item, que pode herdar da organização. Altere somente o que se enquadra neste caso. “Zerado” e “Não se aplica” não geram cobrança nem crédito.</p>
        <TaxFields rules={rules} onChange={setRules} inherit disabled={save.isPending} />
        <div className="effective-taxes"><h4>Resumo efetivo desta simulação</h4>{effectiveTaxes.map(rule => <p key={rule.tax}><strong>{rule.tax}</strong><span>{rule.treatment === 'not_applicable' ? 'Não se aplica' : rule.treatment === 'zeroed' ? 'Zerado' : `Ativo ${percent(rule.rate)} · crédito ${percent(rule.credit_rate)}`}</span></p>)}</div>
      </div><aside className="simulation-preview"><h3>Projeção em tempo real</h3>{preview ? <PricingDetails result={preview} units={Number(values.units_per_order)} stock={product.stock_quantity} /> : <div className="simulation-invalid"><h4>O que falta para projetar</h4><p role="alert">{previewError}</p><p>Você pode continuar ajustando os demais campos.</p></div>}<p className="form-hint mt-3">Aquisição: {currency(product.base_cost)} + demais custos de entrada do produto. Edite esses valores em Produtos.</p></aside></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="simulation-dialog-actions"><Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancelar</Button><Button type="submit" disabled={save.isPending || !ws.isOwner}><Save />{save.isPending ? 'Salvando…' : 'Salvar simulação'}</Button></div>
    </form>
  </DialogContent></Dialog>;
}
