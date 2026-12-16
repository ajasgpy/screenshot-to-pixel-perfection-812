import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import {
  Store, Package, SlidersHorizontal, ShieldCheck, ArrowUpRight, ArrowRight,
  Plus, Check, FlaskConical,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AccessNotice } from '@/components/app-shell';
import { useWorkspace } from '@/lib/workspace';
import { useWorkspaceData } from '@/lib/data';
import { TAXES } from '@/lib/domain';
import { pageHead } from '@/lib/metadata';

export const Route = createFileRoute('/')({
  head: () => pageHead('Visão geral', 'Base do seu negócio: organizações, canais de venda, produtos e tributação configurável.'),
  component: Index,
});

function Index() {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const q = useWorkspaceData();
  const data = q.data;
  const configured = data?.taxes.filter((tax) => tax.treatment !== 'not_applicable').length ?? 0;
  const showGuide = !ws.tenant || (!!data && !data.channelCount && !data.productCount && configured === 0);
  const steps = [
    { label: 'Canais de venda', detail: 'Comissões, tarifas e custos padrão.', to: '/canais' as const, done: !!data?.channelCount },
    { label: 'Catálogo de produtos', detail: 'Identificação e custos dos seus itens.', to: '/produtos' as const, done: !!data?.productCount },
    { label: 'Perfil tributário', detail: 'Tributos aplicáveis à sua organização.', to: '/tributacao' as const, done: configured > 0 },
  ];

  function openOrganization() {
    if (ws.user) ws.setOrganizationOpen(true);
    else ws.setAuthOpen(true);
  }

  function startProduct() {
    if (!ws.user) ws.setAuthOpen(true);
    else if (!ws.tenant) ws.setOrganizationOpen(true);
    else void navigate({ to: '/produtos' });
  }

  return (
    <>
      <div className="page-heading">
        <div><h1 className="page-title">Visão geral</h1><p className="page-subtitle">Seu negócio, sob uma nova perspectiva.</p></div>
        <span className="pill neutral"><span className="dot" />Precificação e simulação</span>
      </div>
      {q.error && <p className="form-error">Não foi possível carregar os dados. <Button variant="link" onClick={() => q.refetch()}>Tentar novamente</Button></p>}

      <section className="welcome-band">
        <div className="welcome-main">
          <div>
            <span className="eyebrow">CADA DECISÃO COMEÇA COM UMA BOA BASE</span>
            <h2>{ws.tenant ? `Tudo começa na ${ws.tenant.name}.` : 'Organize a base do seu negócio.'}</h2>
            <p>{ws.tenant ? 'Canais, produtos e tributos da sua organização, em um só lugar.' : 'Uma visão clara dos seus canais, produtos e parâmetros tributários.'}</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild><Link to="/precificacao">Simular preço<ArrowRight /></Link></Button>
              <Button variant="outline" onClick={startProduct}><Plus />Cadastrar produto</Button>
              <Button variant="outline" onClick={openOrganization}><Plus />Criar organização</Button>
              <Button variant="ghost" className="text-foreground" asChild><Link to="/tributacao">Perfil tributário<ArrowUpRight /></Link></Button>
            </div>
          </div>
          <svg className="welcome-art" viewBox="0 0 200 155" aria-hidden="true">
            <path d="m48 44 42-24 42 24-42 25zM48 44v48l42 25V69m42-25v48l-42 25" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="m104 76 35-20 35 20-35 20zM104 76v40l35 20V96m35-20v40l-35 20" fill="var(--accent)" stroke="currentColor" strokeWidth="1.5" />
            <path d="m20 87 29-17 29 17-29 17zM20 87v33l29 17v-33m29-17v33l-29 17" fill="var(--accent)" stroke="currentColor" strokeWidth="1.5" />
            <path d="m90 20 0-12m58 34 14-7m-143 28 12 4" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </div>

        {showGuide && (
          <div className="onboarding-guide" aria-labelledby="onboarding-title">
            <div className="onboarding-heading">
              <div><h3 id="onboarding-title">Comece com calma, em três passos</h3><p>Só a organização é necessária agora. Você pode voltar e completar o restante quando quiser.</p></div>
              <span className="pill neutral">Sem bloqueios entre etapas</span>
            </div>
            <div className="onboarding-grid">
              <article className="onboarding-step">
                <span className="setup-number">01</span>
                <div><div className="onboarding-step-title"><h4>Criar organização</h4><span className="field-tag">Recomendado agora</span></div><p>Informe apenas o nome para ter um espaço seguro e separado.</p><button type="button" className="guide-action" onClick={openOrganization}>Criar agora<ArrowRight size={13} /></button></div>
              </article>
              <article className="onboarding-step">
                <span className="setup-number">02</span>
                <div><div className="onboarding-step-title"><h4>Configurar canais e tributos</h4><span className="field-tag">Opcional (pode configurar depois)</span></div><p>Use os valores iniciais ou ajuste cada caso no seu tempo.</p><div className="guide-actions"><Link to="/canais">Canais</Link><Link to="/tributacao">Perfil tributário<ArrowRight size={13} /></Link></div></div>
              </article>
              <article className="onboarding-step">
                <span className="setup-number">03</span>
                <div><div className="onboarding-step-title"><h4>Cadastrar produto</h4><span className="field-tag">Opcional (pode configurar depois)</span></div><p>Comece pela identificação; custos e tributos podem ser refinados depois.</p><button type="button" className="guide-action" onClick={startProduct}>Cadastrar produto<ArrowRight size={13} /></button></div>
              </article>
            </div>
          </div>
        )}
      </section>

      <section className="context-band" aria-labelledby="context-title">
        <div className="context-heading"><span className="eyebrow">CLAREZA PARA EXPLORAR E DECIDIR</span><h2 id="context-title">Cada informação no seu lugar</h2></div>
        <div className="context-grid">
          <article className="context-item">
            <div className="entity-icon"><FlaskConical size={18} /></div>
            <div><h3>Simulação e pesquisa ficam separadas do real</h3><p>Estudos e pesquisas servem para explorar cenários. Dados reais e consolidados permanecem separados, sem serem alterados por essas simulações.</p></div>
          </article>
          <article className="context-item">
            <div className="entity-icon"><SlidersHorizontal size={18} /></div>
            <div><h3>Perfil tributário flexível durante a transição</h3><p>CBS, IBS, ICMS/ISS, IPI e Imposto Seletivo são configuráveis por caso. Marque apenas o que se aplica; nenhum tributo é imposto a quem não se enquadra.</p><Link className="guide-action" to="/tributacao">Conhecer o perfil tributário<ArrowUpRight size={13} /></Link></div>
          </article>
        </div>
      </section>

      <div className="stat-grid">
        {[
          { label: 'Produtos cadastrados', value: data?.productCount ?? 0, note: 'Itens no seu catálogo', icon: Package, color: 'info' },
          { label: 'Canais de venda', value: data?.channelCount ?? 0, note: 'Canais da organização', icon: Store, color: '' },
          { label: 'Tributos aplicáveis', value: `${configured} / 6`, note: 'Perfil tributário da conta', icon: SlidersHorizontal, color: 'warning' },
          { label: 'Organização ativa', value: ws.tenant ? 'Conectada' : 'Pendente', note: ws.tenant ? 'Dados isolados e protegidos' : 'Nenhuma conta selecionada', icon: ShieldCheck, color: '' },
        ].map(({ label, value, note, icon: Icon, color }) => (
          <div className="stat-card" key={label}>
            <div className="stat-top"><span>{label}</span><div className={`stat-icon ${color}`}><Icon size={17} /></div></div>
            <div className={`stat-value ${typeof value === 'string' && value.length > 6 ? '!text-xl !my-4' : ''}`}>{q.isLoading ? '—' : value}</div>
            <div className="stat-note">{note}</div>
          </div>
        ))}
      </div>

      {!showGuide && (
        <>
          <div className="section-heading"><h2>Prepare sua organização</h2><span className="text-[11px] text-muted-foreground">{steps.filter((step) => step.done).length} de 3 cadastros iniciados</span></div>
          <section className="setup-grid">
            {steps.map((step, index) => (
              <div className="setup-item" key={step.to}>
                <span className={`setup-number ${step.done ? 'bg-positive-soft text-positive' : ''}`}>{step.done ? <Check size={14} /> : String(index + 1).padStart(2, '0')}</span>
                <h3>{step.label}</h3><p>{step.detail}</p>
                <Link className="inline-flex gap-1.5 items-center text-primary text-[11px] font-semibold" to={step.to}>{step.done ? 'Gerenciar' : 'Configurar'}<ArrowRight size={13} /></Link>
              </div>
            ))}
          </section>
        </>
      )}

      <div className="two-columns">
        <section>
          <div className="section-heading"><h2>Seus canais de venda</h2><Button variant="link" size="sm" asChild><Link to="/canais">Ver todos<ArrowUpRight /></Link></Button></div>
          {data?.channels.length ? (
            <div className="tax-summary">{data.channels.slice(0, 4).map((channel) => <div className="tax-summary-row" key={channel.id}><span className="flex items-center gap-2"><Store size={16} className="text-primary" />{channel.name}</span><span className={`pill ${channel.active ? '' : 'neutral'}`}>{channel.active ? 'Ativo' : 'Inativo'}</span></div>)}</div>
          ) : (
            <div className="empty-state"><Store /><h3>Nenhum canal cadastrado</h3><p>Seus canais de venda aparecerão aqui.</p><Button variant="outline" size="sm" asChild><Link to="/canais"><Plus />Adicionar canal</Link></Button></div>
          )}
        </section>
        <section>
          <div className="section-heading"><h2>Tributação em transição</h2><span className="pill info">CBS + IBS</span></div>
          <div className="tax-summary">
            {TAXES.map((tax) => {
              const row = data?.taxes.find((item) => item.tax === tax);
              return <div className="tax-summary-row" key={tax}><span className="font-semibold">{tax}<span className="ml-3 text-[10px] text-muted-foreground">{tax === 'CBS' || tax === 'IBS' ? 'Novo modelo' : tax === 'ICMS' || tax === 'ISS' ? 'Em transição' : 'Tributo específico'}</span></span><span className={`pill ${row && row.treatment !== 'not_applicable' ? '' : 'neutral'}`}>{row ? row.treatment === 'not_applicable' ? 'Não se aplica' : row.treatment === 'zeroed' ? 'Zerado' : `Ativo ${row.rate}%` : 'Não configurado'}</span></div>;
            })}
          </div>
        </section>
      </div>
      <div className="mt-6"><AccessNotice /></div>
    </>
  );
}
