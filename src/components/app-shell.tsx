import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard, Store, Package, SlidersHorizontal, Settings2, LockKeyhole,
  Calculator, ShoppingCart, ReceiptText, ChartNoAxesCombined, ChevronsUpDown,
  Plus, Moon, Sun, Menu, ArrowUpRight, LogOut, Building2, ShieldCheck, X, ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useWorkspace } from '@/lib/workspace';
import { supabase } from '@/integrations/supabase/client';
import { AuthDialog } from './auth-dialog';
import { OrganizationDialog } from './organization-dialog';

export function Logo() {
  return (
    <div className="brand">
      <svg className="brand-mark" viewBox="0 0 36 40" aria-hidden="true">
        <path d="M4 31V9L18 2l14 7v22L18 38z" fill="none" stroke="currentColor" strokeWidth="2.8" />
        <path d="m4 9 14 8 14-8M18 17v21M4 31l14-8 14 8" fill="none" stroke="currentColor" strokeWidth="2.8" />
      </svg>
      precifica<span className="text-primary">.</span>
    </div>
  );
}

const nav = [
  { to: '/' as const, label: 'Visão geral', icon: LayoutDashboard },
  { to: '/canais' as const, label: 'Canais de venda', icon: Store },
  { to: '/produtos' as const, label: 'Produtos', icon: Package },
  { to: '/tributacao' as const, label: 'Perfil tributário', icon: SlidersHorizontal },
];

export function AppShell({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [mobile, setMobile] = useState(false);
  const page = location.pathname === '/precificacao' ? 'Precificação' : nav.find((item) => item.to === location.pathname)?.label ?? 'Configurações';

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    const { error } = await supabase.auth.signOut();
    if (error) {
      toast.error('Não foi possível sair.');
      return;
    }
    await navigate({ to: '/', replace: true });
  }

  function openOrganization() {
    if (ws.user) ws.setOrganizationOpen(true);
    else ws.setAuthOpen(true);
  }

  return (
    <>
      <aside className={`app-sidebar ${mobile ? 'open' : ''}`}>
        <div className="sidebar-brand flex items-center justify-between">
          <Logo />
          <Button className="mobile-menu" variant="ghost" size="icon" aria-label="Fechar menu" onClick={() => setMobile(false)}><X /></Button>
        </div>
        <div className="account-control">
          <div className="entity-icon shrink-0"><Building2 size={17} /></div>
          <div className="min-w-0 flex-1">
            <span className="account-label block text-[9px] text-muted-foreground mb-1">ORGANIZAÇÃO ATIVA</span>
            <select
              aria-label="Organização ativa"
              title={ws.tenant?.name ?? 'Selecione sua organização'}
              value={ws.tenant?.id ?? ''}
              onChange={(event) => ws.selectTenant(event.target.value)}
            >
              {!ws.tenant && <option value="">Selecione sua organização</option>}
              {ws.tenants.map((tenant) => <option value={tenant.id} key={tenant.id}>{tenant.name}</option>)}
            </select>
          </div>
          <ChevronsUpDown size={13} className="text-muted-foreground shrink-0" />
        </div>
        <Button variant="ghost" size="sm" className="justify-start text-muted-foreground text-[11px]" onClick={openOrganization}>
          <Plus />Nova organização
        </Button>
        <div className="sidebar-label">PRINCIPAL</div>
        <nav>
          {nav.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} className={`nav-item ${location.pathname === to ? 'active' : ''}`} onClick={() => setMobile(false)}>
              <Icon />{label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-label">GESTÃO DO NEGÓCIO</div>
        <div>
          <Link to="/precificacao" className={`nav-item ${location.pathname === '/precificacao' ? 'active' : ''}`} onClick={() => setMobile(false)}><Calculator />Precificação</Link>
          {[
            { label: 'Aquisições', icon: ShoppingCart },
            { label: 'Vendas', icon: ReceiptText },
            { label: 'Resultados', icon: ChartNoAxesCombined },
          ].map(({ label, icon: Icon }) => (
            <div key={label} className="nav-item locked" aria-disabled="true" title="Disponível após autorização de uma próxima etapa">
              <Icon />{label}<LockKeyhole className="lock" />
            </div>
          ))}
        </div>
        <div className="mt-auto pt-8">
          <div className="flex items-center justify-between px-3 py-4 border-b border-border mb-3">
            <span className="text-[11px] text-muted-foreground">Etapa 2 · Simulações</span>
            <span className="pill">Em andamento</span>
          </div>
          <Link to="/configuracoes" className={`nav-item ${location.pathname === '/configuracoes' ? 'active' : ''}`} onClick={() => setMobile(false)}>
            <Settings2 />Configurações
          </Link>
          <div className="flex items-center gap-2 px-3 text-[10px] text-muted-foreground">
            <ShieldCheck size={14} />{ws.user ? 'Sessão autenticada' : 'Acesso seguro por organização'}
          </div>
        </div>
      </aside>
      {mobile && <div className="fixed inset-0 z-20 bg-overlay" onClick={() => setMobile(false)} />}
      <div className="app-main">
        <header className="topbar">
          <div className="flex items-center gap-3">
            <Button className="mobile-menu" size="icon" variant="ghost" aria-label="Abrir menu" onClick={() => setMobile(true)}><Menu /></Button>
            <span className="breadcrumb-secondary text-xs text-muted-foreground">Workspace</span>
            <ChevronRight className="breadcrumb-secondary text-muted-foreground" size={13} />
            <span className="text-xs font-semibold">{page}</span>
          </div>
          <div className="topbar-right">
            <span className="pill neutral breadcrumb-secondary"><span className="dot" />Etapa 2</span>
            <Button variant="ghost" size="icon" aria-label={ws.theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} title="Alterar tema" onClick={ws.toggleTheme}>
              {ws.theme === 'light' ? <Moon /> : <Sun />}
            </Button>
            <span className="h-6 w-px bg-border mx-1" />
            {ws.user ? (
              <>
                <div className="profile-avatar">{ws.displayName.slice(0, 2).toUpperCase()}</div>
                <span className="user-name text-xs font-semibold max-w-32 truncate">{ws.displayName}</span>
                <Button variant="ghost" size="icon" aria-label="Sair" title="Sair da conta" onClick={signOut}><LogOut /></Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={() => ws.setAuthOpen(true)}>Entrar<ArrowUpRight /></Button>
            )}
          </div>
        </header>
        <main className="content">
          {children}
          <footer className="footer">
            <span>© 2026 Precifica · Gestão com clareza.</span>
            <span className="flex items-center gap-1.5"><ShieldCheck size={12} />Dados separados por organização</span>
          </footer>
        </main>
      </div>
      <AuthDialog />
      <OrganizationDialog />
    </>
  );
}

export function AccessNotice() {
  const ws = useWorkspace();
  if (!ws.user) {
    return (
      <div className="status-banner">
        <ShieldCheck size={16} />
        <span className="flex-1">Entre para acessar os dados da sua organização.</span>
        <Button variant="link" size="sm" onClick={() => ws.setAuthOpen(true)}>Entrar<ArrowUpRight /></Button>
      </div>
    );
  }
  if (!ws.tenant) {
    return (
      <div className="status-banner">
        <Building2 size={16} />
        <span className="flex-1">Crie uma organização para guardar seus dados. Você só precisa informar o nome.</span>
        <Button variant="link" size="sm" onClick={() => ws.setOrganizationOpen(true)}>Criar organização<ArrowUpRight /></Button>
      </div>
    );
  }
  return null;
}
