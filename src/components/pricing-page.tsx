import { Suspense, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useSuspenseQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Calculator, Plus, Trophy, Trash2, Pencil, ArrowUpRight, Package, Store } from 'lucide-react';
import Decimal from 'decimal.js';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AccessNotice } from './app-shell';
import { useWorkspace } from '@/lib/workspace';
import { useWorkspaceData } from '@/lib/data';
import { currency, percent, taxSchema, type TaxRule } from '@/lib/domain';
import { calculatePricing, resolveTaxRules, scenarioFromChannel, type PricingResult } from '@/lib/pricing';
import { simulationDataOptions, readScenarioTaxes, type Simulation } from '@/lib/simulation-data';
import { supabase } from '@/integrations/supabase/client';
import type { Product, Channel } from './entity-editor';
import { SimulationEditor } from './simulation-editor';

export function PricingPage({ productId }: { productId: string }) {
  const ws = useWorkspace();
  const query = useWorkspaceData();
  const navigate = useNavigate({ from: '/precificacao' });
  const product = query.data?.products.find(row => row.id === productId);
  const options = simulationDataOptions(ws.user?.id ?? '', ws.tenant?.id ?? '', product?.id ?? '');
  const simulationQuery = useQuery({ ...options, enabled: !!ws.user && !!ws.tenant && !!product });
  function select(id: string) { void navigate({ search: id ? { produto: id } : {} }); }
  return <>
    <div className="page-heading"><div><h1 className="page-title">Precificação</h1><p className="page-subtitle">Explore cenários. Compare canais. Decida com clareza.</p></div><span className="pill info">Somente simulação</span></div>
    <AccessNotice />
    <section className="pricing-intro"><div className="entity-icon"><Calculator size={20} /></div><div><h2>Um produto, diferentes possibilidades</h2><p>Os padrões do canal são só o ponto de partida. Ajustes salvos aqui pertencem ao produto + canal e nunca alteram o cadastro global.</p></div></section>
    <div className="pricing-product-bar"><label className="field"><span>Produto para simular</span><select value={product?.id ?? ''} disabled={!ws.user || !ws.tenant || query.isLoading} onChange={e => select(e.target.value)}><option value="">Selecione um produto</option>{query.data?.products.map(row => <option key={row.id} value={row.id}>{row.name} · {row.sku}{row.active ? '' : ' (inativo)'}</option>)}</select></label><Button variant="outline" asChild><Link to="/produtos">Gerenciar produtos<ArrowUpRight /></Link></Button></div>
    {query.isLoading ? <div className="empty-state"><p>Carregando produtos…</p></div> : query.error ? <div className="empty-state"><p>Não foi possível carregar os produtos e canais.</p><Button onClick={() => query.refetch()}>Tentar novamente</Button></div> : !product ? <div className="empty-state !min-h-80"><Package /><h3>{query.data?.products.length ? 'Escolha um produto para começar' : 'Seu primeiro preço começa com um produto'}</h3><p>{query.data?.products.length ? 'Selecione o item acima para adicionar canais e comparar cenários.' : 'Cadastre a identificação do produto; custos e tributos podem ser refinados depois.'}</p><Button variant="outline" asChild><Link to="/produtos">Cadastrar produto<Plus /></Link></Button></div> : simulationQuery.isError ? <div className="empty-state"><p>Não foi possível carregar as simulações.</p><Button onClick={() => simulationQuery.refetch()}>Tentar novamente</Button></div> : <Suspense fallback={<div className="empty-state"><p>Carregando simulações…</p></div>}><ProductSimulation key={`${ws.tenant?.id}-${product.id}`} product={product} channels={query.data?.channels ?? []} tenantTaxes={taxSchema.array().parse(query.data?.taxes ?? [])} /></Suspense>}
    <p className="pricing-disclaimer">Projeções configuráveis, não apuração fiscal. Confirme incidências, créditos e alíquotas com seu contador. Nenhuma simulação gera aquisições, vendas ou resultados reais.</p>
  </>;
}

function ProductSimulation({ product, channels, tenantTaxes }: { product: Product; channels: Channel[]; tenantTaxes: TaxRule[] }) {
  const ws = useWorkspace();
  const qc = useQueryClient();
  const options = simulationDataOptions(ws.user?.id ?? '', product.tenant_id, product.id);
  const { data } = useSuspenseQuery(options);
  const baseTaxes = resolveTaxRules(tenantTaxes, data.taxes);
  const [channelId, setChannelId] = useState('');
  const [editing, setEditing] = useState<Simulation | null>(null);
  const [removing, setRemoving] = useState<Simulation | null>(null);
  const available = channels.filter(channel => channel.active && !data.scenarios.some(row => row.channel_id === channel.id));
  const add = useMutation({
    mutationFn: async () => {
      const channel = available.find(row => row.id === channelId);
      if (!channel || !ws.isOwner) throw new Error('Selecione um canal disponível.');
      const initial = scenarioFromChannel(channel);
      const result = await supabase.from('pricing_simulations').insert({ ...initial, tenant_id: product.tenant_id, product_id: product.id, channel_id: channel.id } as DatabaseInsert).select('*').single();
      if (result.error) throw result.error;
      return result.data;
    },
    onSuccess: async (row) => { await qc.invalidateQueries({ queryKey: options.queryKey }); setChannelId(''); setEditing(row); toast.success('Canal adicionado à comparação.'); },
    onError: () => toast.error('Não foi possível adicionar o canal. Verifique se ele já está na comparação.'),
  });
  const remove = useMutation({
    mutationFn: async (row: Simulation) => {
      const result = await supabase.from('pricing_simulations').delete().eq('tenant_id', product.tenant_id).eq('product_id', product.id).eq('id', row.id).select('id').single();
      if (result.error) throw result.error;
    },
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: options.queryKey }); setRemoving(null); toast.success('Cenário removido. O canal continua cadastrado.'); },
    onError: () => toast.error('Não foi possível remover a simulação.'),
  });
  const results = data.scenarios.map(row => {
    try { return { row, result: calculatePricing(product, row, resolveTaxRules(baseTaxes, readScenarioTaxes(row.tax_rules))), error: '' }; }
    catch (error) { return { row, result: null, error: error instanceof Error ? error.message : 'Revise os parâmetros.' }; }
  });
  const best = results.filter(item => item.result).reduce<Decimal | null>((highest, item) => !highest || new Decimal(item.result!.profit).gt(highest) ? new Decimal(item.result!.profit) : highest, null);
  const acquisition = new Decimal(product.base_cost).plus(product.inbound_freight).plus(product.ipi_cost).plus(product.icms_st_cost).plus(product.additional_cost);
  return <>
    <div className="acquisition-summary"><div><span className="eyebrow">CUSTO UNITÁRIO DE AQUISIÇÃO</span><strong>{currency(acquisition.toString())}</strong><p>Compra + frete de entrada + IPI + ICMS-ST + outros custos</p></div><div><span className="eyebrow">ESTOQUE INFORMADO</span><strong>{product.stock_quantity > 0 ? String(product.stock_quantity) : 'Não informado'}</strong><p>Premissa de potencial, não saldo consolidado</p></div></div>
    {acquisition.isZero() && <p className="status-banner">Os custos de aquisição ainda estão zerados. Você pode simular, mas a projeção será parcial. Complete-os em Produtos quando estiverem disponíveis.</p>}
    {!ws.isOwner && <p className="status-banner">Você tem acesso de leitura. A edição dos cenários é exclusiva do proprietário.</p>}
    <div className="section-heading pricing-comparison-heading"><div><h2>Comparativo por canal</h2><p className="form-hint">Maior lucro unitário no preço projetado; canais empatados recebem o mesmo destaque.</p></div><div className="channel-add"><select className="form-input" aria-label="Canal para comparação" value={channelId} onChange={e => setChannelId(e.target.value)} disabled={!ws.isOwner || !available.length}><option value="">{available.length ? 'Selecione um canal' : 'Nenhum canal disponível'}</option>{available.map(channel => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</select><Button onClick={() => add.mutate()} disabled={!channelId || add.isPending || !ws.isOwner}><Plus />{add.isPending ? 'Adicionando…' : 'Adicionar canal'}</Button></div></div>
    {!channels.length && <p className="status-banner">Cadastre um canal para usar seus padrões como ponto de partida. <Link to="/canais" className="guide-action">Cadastrar canal<ArrowUpRight size={14} /></Link></p>}
    {data.scenarios.length ? <div className="simulation-grid">{results.map(({ row, result, error }) => {
      const channel = channels.find(item => item.id === row.channel_id);
      const winner = !!result && !!best && new Decimal(result.profit).eq(best);
      return <article className={`simulation-card ${winner ? 'best' : ''}`} key={row.id} aria-label={`Simulação ${channel?.name ?? 'Canal'}`}>
        <div className="simulation-card-heading"><div><span className="eyebrow">CENÁRIO PRODUTO + CANAL</span><h3>{channel?.name ?? 'Canal não carregado'}</h3>{channel && !channel.active && <span className="pill neutral">Canal inativo</span>}</div><div className="flex gap-1"><Button variant="ghost" size="icon" aria-label={`Editar simulação ${channel?.name ?? ''}`} disabled={!ws.isOwner} onClick={() => setEditing(row)}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Remover simulação ${channel?.name ?? ''}`} disabled={!ws.isOwner} onClick={() => setRemoving(row)}><Trash2 /></Button></div></div>
        {winner && <div className="winner-label"><Trophy size={14} />Maior lucro líquido unitário</div>}
        {result ? <PricingDetails result={result} units={row.units_per_order} stock={product.stock_quantity} /> : <div className="simulation-invalid"><Calculator size={22} /><h4>Revise para projetar o preço</h4><p>{error}</p><Button variant="outline" disabled={!ws.isOwner} onClick={() => setEditing(row)}>Ajustar cenário</Button></div>}
      </article>;
    })}</div> : <div className="empty-state"><Store /><h3>Adicione seu primeiro canal à comparação</h3><p>Os custos padrão serão copiados para este produto. Depois, ajuste margem, quantidade e tributos sem alterar o canal.</p></div>}
    {editing && <SimulationEditor scenario={editing} product={product} channel={channels.find(row => row.id === editing.channel_id) ?? null} baseTaxes={baseTaxes} onClose={() => setEditing(null)} onSaved={async () => { await qc.invalidateQueries({ queryKey: options.queryKey }); setEditing(null); }} />}
    <Dialog open={!!removing} onOpenChange={value => { if (!value) setRemoving(null); }}><DialogContent><DialogTitle>Remover canal da comparação?</DialogTitle><DialogDescription>Somente a simulação deste produto será removida. O produto e o cadastro do canal continuam intactos.</DialogDescription><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRemoving(null)}>Cancelar</Button><Button variant="destructive" disabled={remove.isPending} onClick={() => { if (removing) remove.mutate(removing); }}>Remover cenário</Button></div></DialogContent></Dialog>
  </>;
}

type DatabaseInsert = import('@/integrations/supabase/types').Database['public']['Tables']['pricing_simulations']['Insert'];

export function PricingDetails({ result, units, stock }: { result: PricingResult; units: number; stock: number }) {
  return <>
    <div className="projected-price"><span>Preço de venda projetado</span><strong>{currency(result.projectedPrice)}</strong><small>Margem líquida: {percent(result.margin)}</small></div>
    <dl className="pricing-metrics"><div><dt>Custo unitário de aquisição</dt><dd>{currency(result.acquisitionCost)}</dd></div><div><dt>Despesas e tributos da operação</dt><dd>{currency(result.totalExpenses)}</dd></div><div><dt>Valor líquido recebido</dt><dd>{currency(result.netReceived)}</dd></div><div className="profit-line"><dt>Lucro líquido unitário</dt><dd>{currency(result.profit)}</dd></div><div><dt>Preço de equilíbrio</dt><dd>{currency(result.breakEvenPrice)}</dd></div><div><dt>Lucro potencial do estoque</dt><dd>{stock > 0 ? currency(result.stockPotential) : 'Informe o estoque'}</dd></div></dl>
    <div className="reference-block"><div><span>Preço de referência / praticado</span><strong>{new Decimal(result.referencePrice).gt(0) ? currency(result.referencePrice) : 'Não informado'}</strong></div>{new Decimal(result.referencePrice).gt(0) && <p>Nesse preço: lucro {currency(result.referenceProfit)} · margem {percent(result.referenceMargin)}</p>}<small>A referência não substitui a fórmula de projeção.</small></div>
    <details className="cost-details"><summary>Composição dos custos</summary><div className="cost-breakdown"><h4>Aquisição por unidade</h4>{result.acquisitionComponents.map(item => <CostRow key={item.key} label={item.label} value={item.value} />)}<h4>Operação por unidade · {units} unidade(s) por pedido</h4><CostRow label="Comissão do canal" value={result.commissionAmount} /><CostRow label="Impostos / encargos do canal" value={result.channelTaxAmount} /><CostRow label="Tarifa fixa ÷ unidades" value={result.fixedFeePerUnit} /><CostRow label="Embalagem ÷ unidades" value={result.packagingPerUnit} /><CostRow label="Frete de saída ÷ unidades" value={result.logisticsPerUnit} /><CostRow label="Outras despesas ÷ unidades" value={result.otherExpensesPerUnit} /><h4>Tributos do cenário</h4>{result.taxLines.map(tax => <div className="tax-cost-line" key={tax.tax}><CostRow label={`${tax.tax} · ${tax.treatment === 'not_applicable' ? 'Não se aplica' : tax.treatment === 'zeroed' ? 'Zerado' : `Ativo ${percent(tax.rate)}`}`} value={tax.net_amount} /><small>Débito {currency(tax.gross_amount)} − crédito {currency(tax.credit_amount)} · efetivo {percent(tax.effective_rate)}</small></div>)}<CostRow label="Lucro líquido unitário" value={result.profit} /></div></details>
    <details className="cost-details"><summary>Como esta projeção foi calculada</summary><p className="form-hint mt-3">Preço = (aquisição + despesas fixas por unidade) ÷ [1 − (margem + comissão + encargos + tributos líquidos) / 100]. Equilíbrio usa a mesma fórmula sem margem. Crédito é estimado sobre o preço, limitado ao débito do próprio tributo. Valores exibidos são arredondados para centavos; o cálculo mantém precisão decimal.</p><p className="form-hint mt-2">CBS substitui PIS/COFINS no modelo de transição; IBS convive gradualmente com ICMS/ISS. Apenas os componentes configurados como ativos entram nesta conta. IPI de entrada é um custo separado do IPI da operação; evite duplicidade ao configurar.</p></details>
  </>;
}
function CostRow({ label, value }: { label: string; value: string }) { return <div className="cost-row"><span>{label}</span><strong>{currency(value)}</strong></div>; }
