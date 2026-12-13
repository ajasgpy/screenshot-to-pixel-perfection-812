import { useState, type FormEvent } from 'react';
import { Building2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { organizationSchema } from '@/lib/domain';
import { useWorkspace } from '@/lib/workspace';

export function OrganizationDialog() {
  const ws = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ws.user) {
      ws.setOrganizationOpen(false);
      ws.setAuthOpen(true);
      return;
    }

    const parsed = organizationSchema.safeParse({
      name: String(new FormData(event.currentTarget).get('name') ?? ''),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Informe o nome da organização.');
      return;
    }

    setError('');
    setBusy(true);
    const { data, error: saveError } = await supabase.rpc('create_tenant', { tenant_name: parsed.data.name });
    setBusy(false);
    if (saveError) {
      setError(saveError.message);
      return;
    }

    await ws.refresh();
    if (data) ws.selectTenant(data);
    ws.setOrganizationOpen(false);
    toast.success('Organização criada. Você já pode continuar no seu ritmo.');
  }

  return (
    <Dialog open={ws.organizationOpen} onOpenChange={(open) => { ws.setOrganizationOpen(open); if (!open) setError(''); }}>
      <DialogContent>
        <div className="entity-icon"><Building2 size={20} /></div>
        <DialogTitle>Nova organização</DialogTitle>
        <DialogDescription>Comece só pelo nome. O restante pode ser configurado quando fizer sentido para você.</DialogDescription>
        <form className="flex flex-col gap-5" onSubmit={submit}>
          <label className="field">
            <span className="field-label">Nome da organização <span className="field-tag">Recomendado agora</span></span>
            <input name="name" required minLength={2} maxLength={100} placeholder="Nome da sua empresa" autoComplete="organization" />
            <span className="form-hint">Único campo necessário para criar sua organização.</span>
          </label>
          <div className="optional-note">
            <span className="pill neutral">Opcional (pode configurar depois)</span>
            <p>Canais de venda, perfil tributário, produtos e preferências de aparência não impedem esta etapa.</p>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" type="button" onClick={() => ws.setOrganizationOpen(false)}>Cancelar</Button>
            <Button disabled={busy} type="submit"><Plus />{busy ? 'Criando…' : 'Criar organização'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
