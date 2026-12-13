import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { ArrowRight, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { TaxFields } from '@/components/tax-fields';
import { AccessNotice } from '@/components/app-shell';
import { useWorkspace } from '@/lib/workspace';
import { useWorkspaceData } from '@/lib/data';
import { emptyTaxes, taxSchema, type TaxRule } from '@/lib/domain';
import { supabase } from '@/integrations/supabase/client';
import { pageHead } from '@/lib/metadata';

export const Route = createFileRoute('/tributacao')({
  head: () => pageHead('Perfil tributário', 'Configure aplicação, alíquotas e créditos de CBS, IBS, ICMS, ISS, IPI e Imposto Seletivo.'),
  component: TaxPage,
});

function TaxPage() {
  const ws = useWorkspace();
  const q = useWorkspaceData();
  const [rules, setRules] = useState<TaxRule[]>(emptyTaxes());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setRules(emptyTaxes().map((rule) => {
      const row = q.data?.taxes.find((tax) => tax.tax === rule.tax);
      return row ? taxSchema.parse(row) : rule;
    }));
  }, [q.data, ws.tenant?.id]);

  async function save() {
    if (!ws.tenant) return;
    const parsed = taxSchema.array().safeParse(rules);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revise os valores.');
      return;
    }
    setError('');
    setBusy(true);
    const { error: saveError } = await supabase.from('tenant_tax_profiles').upsert(parsed.data.map((rule) => ({ ...rule, tenant_id: ws.tenant?.id ?? '' })), { onConflict: 'tenant_id,tax' });
    setBusy(false);
    if (saveError) {
      setError(saveError.message);
      return;
    }
    await ws.refresh();
    toast.success('Perfil tributário salvo.');
  }

  return (
    <>
      <div className="page-heading">
        <div><h1 className="page-title">Perfil tributário</h1><p className="page-subtitle">Parâmetros da organização · {ws.tenant?.name ?? 'Nenhuma organização selecionada'}</p></div>
        <span className="pill info">Tributação em transição</span>
      </div>
      <AccessNotice />
      <div className="settings-section">
        <div className="flex items-center gap-3 mb-5">
          <div className="entity-icon"><ShieldCheck size={20} /></div>
          <div><h2 className="!mb-1">Tributos e créditos</h2><span className="text-xs text-muted-foreground">Nenhuma alíquota é presumida.</span></div>
        </div>
        <div className="optional-note">
          <span className="pill neutral">Opcional (pode configurar depois)</span>
          <p>Você pode avançar sem preencher este perfil. Ajuste somente os tributos que se aplicam ao seu caso e deixe os demais como “Não se aplica”.</p>
        </div>
        {q.error ? <p className="form-error">Não foi possível carregar o perfil. <Button variant="link" onClick={() => q.refetch()}>Tentar novamente</Button></p> : <TaxFields rules={rules} onChange={setRules} disabled={!ws.isOwner || q.isLoading} />}
        <p className="form-hint mt-5">CBS e IBS: novos tributos. ICMS e ISS: transição gradual. IPI e Imposto Seletivo: aplicação conforme o item. Alíquotas representam débitos; créditos representam parcelas recuperáveis conforme sua situação fiscal.</p>
        <p className="form-hint mt-3">Produtos podem herdar estes valores ou ter parâmetros específicos. Estes cadastros não representam apuração nem recolhimento.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="flex flex-col-reverse gap-2 mt-6 sm:flex-row sm:justify-end">
          <Button variant="outline" asChild><Link to="/produtos">Configurar depois<ArrowRight /></Link></Button>
          <Button onClick={save} disabled={!ws.isOwner || busy || q.isLoading || !!q.error}><Save />{busy ? 'Salvando…' : 'Salvar perfil tributário'}</Button>
        </div>
      </div>
    </>
  );
}
