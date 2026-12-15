import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspace } from '@/lib/workspace';
import { channelSchema, productSchema, taxSchema, emptyTaxes, type TaxRule } from '@/lib/domain';
import type { Database } from '@/integrations/supabase/types';
import { TaxFields } from './tax-fields';

export type Channel = Database['public']['Tables']['sales_channels']['Row'];
export type Product = Database['public']['Tables']['products']['Row'];

function Label({ children, optional = false }: { children: ReactNode; optional?: boolean }) {
  return <span className="field-label">{children}<span className="field-tag">{optional ? 'Opcional (pode configurar depois)' : 'Recomendado agora'}</span></span>;
}

export function EntityEditor({ kind, open, onClose, record }: { kind: 'channel' | 'product'; open: boolean; onClose: () => void; record: Channel | Product | null }) {
  const ws = useWorkspace();
  const [rules, setRules] = useState<TaxRule[]>(emptyTaxes(true));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setError('');
    setRules(emptyTaxes(true));
    if (kind !== 'product' || !record || !open) return;
    let cancelled = false;
    setLoading(true);
    void supabase.from('product_tax_rules').select('*').eq('tenant_id', record.tenant_id).eq('product_id', record.id).limit(6).then(({ data, error: loadError }) => {
      if (cancelled) return;
      setLoading(false);
      if (loadError) {
        setError('Não foi possível carregar os tributos. Feche e tente novamente.');
        return;
      }
      setRules(emptyTaxes(true).map((rule) => {
        const row = data.find((item) => item.tax === rule.tax);
        return row ? taxSchema.parse(row) : rule;
      }));
    });
    return () => { cancelled = true; };
  }, [kind, record, open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ws.tenant || !ws.isOwner) return;
    setError('');
    const form = new FormData(event.currentTarget);
    const raw = { ...Object.fromEntries(form.entries()), active: form.get('active') === 'on' };
    const parsed = (kind === 'channel' ? channelSchema : productSchema).safeParse(raw);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revise os valores.');
      return;
    }
    const taxes = taxSchema.array().safeParse(rules);
    if (!taxes.success) {
      setError(taxes.error.issues[0]?.message ?? 'Revise os tributos.');
      return;
    }
    setBusy(true);
    try {
      if (kind === 'channel') {
        const input = channelSchema.parse(raw);
        const result = record
          ? await supabase.from('sales_channels').update(input).eq('tenant_id', ws.tenant.id).eq('id', record.id).select('id').single()
          : await supabase.from('sales_channels').insert({ ...input, tenant_id: ws.tenant.id }).select('id').single();
        if (result.error) throw result.error;
      } else {
        const { error: saveError } = await supabase.rpc('save_product', {
          p_tenant: ws.tenant.id,
          p_product: record?.id ?? '00000000-0000-0000-0000-000000000000',
          p_data: productSchema.parse(raw),
          p_taxes: taxes.data,
        });
        if (saveError) throw saveError;
      }
      await ws.refresh();
      toast.success(kind === 'channel' ? 'Canal salvo.' : 'Produto salvo.');
      onClose();
    } catch (caught) {
      const message = caught && typeof caught === 'object' && 'message' in caught ? String(caught.message) : 'Não foi possível salvar.';
      setError(message.includes('duplicate') ? 'Já existe um cadastro com este nome ou código nesta organização.' : message);
    } finally {
      setBusy(false);
    }
  }

  const channel = record && 'commission_rate' in record ? record : null;
  const product = record && 'sku' in record ? record : null;

  return (
    <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto max-w-xl">
        <DialogTitle>{record ? 'Editar' : 'Novo'} {kind === 'channel' ? 'canal de venda' : 'produto'}</DialogTitle>
        <DialogDescription>{kind === 'channel' ? 'Comece pelo nome e tipo. As regras padrão podem ser ajustadas depois.' : 'Comece pela identificação. Custos e tributação podem ser ajustados depois.'}</DialogDescription>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="form-grid">
            <label className="field wide"><Label>Nome</Label><input name="name" required minLength={2} maxLength={kind === 'channel' ? 100 : 160} defaultValue={record?.name ?? ''} placeholder={kind === 'channel' ? 'Ex.: Mercado Livre' : 'Ex.: Camiseta básica'} /></label>
            {kind === 'channel' ? (
              <>
                <label className="field wide"><Label>Tipo de canal</Label><select name="kind" defaultValue={channel?.kind ?? 'marketplace'}><option value="marketplace">Marketplace</option><option value="online">Loja online</option><option value="physical">Loja física</option><option value="direct">Venda direta</option></select></label>
                <div className="form-section field wide"><span className="field-label">REGRAS PADRÃO DO CANAL<span className="field-tag">Opcional (pode configurar depois)</span></span></div>
                {[
                  { key: 'commission_rate', label: 'Comissão (%)', value: channel?.commission_rate ?? 0, pct: true },
                  { key: 'fixed_fee', label: 'Tarifa fixa (R$)', value: channel?.fixed_fee ?? 0 },
                  { key: 'tax_rate', label: 'Impostos e encargos (%)', value: channel?.tax_rate ?? 0, pct: true },
                  { key: 'packaging_cost', label: 'Embalagem (R$)', value: channel?.packaging_cost ?? 0 },
                  { key: 'logistics_cost', label: 'Logística (R$)', value: channel?.logistics_cost ?? 0 },
                ].map((field) => <label className="field" key={field.key}><Label optional>{field.label}</Label><input name={field.key} type="number" min="0" max={field.pct ? '99.9999' : '999999999999.99'} step={field.pct ? '0.0001' : '0.01'} defaultValue={field.value} /></label>)}
              </>
            ) : (
              <>
                <label className="field"><Label>Código / SKU</Label><input name="sku" required maxLength={80} defaultValue={product?.sku ?? ''} /></label>
                <label className="field"><Label>Unidade</Label><select name="unit" defaultValue={product?.unit ?? 'UN'}>{['UN', 'KG', 'L', 'M', 'CX'].map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                <label className="field wide"><Label optional>Código EAN</Label><input name="ean" inputMode="numeric" pattern="([0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14})?" defaultValue={product?.ean ?? ''} /></label>
                <label className="field wide"><Label optional>Fornecedor</Label><input name="supplier_name" maxLength={160} defaultValue={product?.supplier_name ?? ''} placeholder="Opcional" /></label>
                <h3 className="form-section field wide">CUSTOS DE AQUISIÇÃO POR UNIDADE</h3>
                <p className="form-hint field wide">Valores de entrada do produto, separados das taxas do canal. Custos não informados ficam em zero; nenhuma compra real é registrada.</p>
                {[
                  { key: 'base_cost', label: 'Compra unitária (R$)' },
                  { key: 'inbound_freight', label: 'Frete de entrada (R$)' },
                  { key: 'ipi_cost', label: 'IPI na aquisição (R$)' },
                  { key: 'icms_st_cost', label: 'ICMS-ST (R$)' },
                  { key: 'additional_cost', label: 'Outros custos de entrada (R$)' },
                ].map(({ key, label }) => <AcquisitionField key={key} name={key} label={label} value={product?.[key as 'base_cost' | 'inbound_freight' | 'ipi_cost' | 'icms_st_cost' | 'additional_cost'] ?? 0} />)}
                <label className="field"><Label optional>Estoque informado (unidades)</Label><input name="stock_quantity" type="number" min="0" max="999999999999.99" step="0.01" defaultValue={product?.stock_quantity ?? 0} /><span className="form-hint">Premissa para lucro potencial, não saldo de compras/vendas.</span></label>
              </>
            )}
          </div>
          {kind === 'product' && <><h3 className="form-section"><span className="field-label">PARÂMETROS TRIBUTÁRIOS DO ITEM<span className="field-tag">Opcional (pode configurar depois)</span></span></h3><TaxFields rules={rules} onChange={setRules} inherit disabled={loading} /></>}
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="active" defaultChecked={record?.active ?? true} />Cadastro ativo</label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="outline" type="button" onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy || loading || !ws.isOwner}><Save />{busy ? 'Salvando…' : 'Salvar cadastro'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AcquisitionField({ name, label, value }: { name: string; label: string; value: number }) {
  const [notApplicable, setNotApplicable] = useState(value === 0);
  const [amount, setAmount] = useState(String(value));
  return <div className="field"><label><Label optional>{label}</Label><input aria-label={label} name={name} type="number" min="0" max="999999999999.99" step="0.01" readOnly={notApplicable} value={notApplicable ? '0' : amount} onChange={e => setAmount(e.target.value)} /></label><label className="cost-checkbox"><input type="checkbox" checked={notApplicable} onChange={e => setNotApplicable(e.target.checked)} />Não se aplica (0)</label></div>;
}
