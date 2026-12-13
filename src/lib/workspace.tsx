import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { User } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { toast } from 'sonner';

type Tenant = Database['public']['Tables']['tenants']['Row'];
type Workspace = {
  user: User | null;
  ready: boolean;
  tenants: Tenant[];
  tenant: Tenant | null;
  isOwner: boolean;
  selectTenant: (id: string) => void;
  refresh: () => Promise<void>;
  authOpen: boolean;
  setAuthOpen: (value: boolean) => void;
  organizationOpen: boolean;
  setOrganizationOpen: (value: boolean) => void;
  theme: string;
  toggleTheme: () => void;
  displayName: string;
};

const Context = createContext<Workspace | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [organizationOpen, setOrganizationOpen] = useState(false);
  const [theme, setTheme] = useState('light');

  useEffect(() => {
    let live = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
        if (live) {
          setUser(session?.user ?? null);
          setReady(true);
        }
        if (event === 'SIGNED_OUT') {
          qc.clear();
          setActive('');
          setOrganizationOpen(false);
        } else if (event !== 'INITIAL_SESSION') {
          void qc.invalidateQueries();
        }
      }
    });
    void supabase.auth.getUser().then(({ data }) => {
      if (live) {
        setUser(data.user);
        setReady(true);
      }
    });
    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, [qc]);

  const tenantsQuery = useQuery({
    queryKey: ['tenants', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('tenants').select('*').order('created_at').limit(100);
      if (error) throw error;
      return data;
    },
  });
  const membersQuery = useQuery({
    queryKey: ['members', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('tenant_members').select('tenant_id,role').eq('user_id', user?.id ?? '').limit(100);
      if (error) throw error;
      return data;
    },
  });
  const profile = useQuery({
    queryKey: ['profile', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('display_name,theme').eq('id', user?.id ?? '').single();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (profile.data) setTheme(profile.data.theme);
  }, [profile.data]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const tenants = user ? (tenantsQuery.data ?? []) : [];
  const tenant = tenants.find((item) => item.id === active) ?? tenants[0] ?? null;

  async function refresh() {
    await qc.invalidateQueries();
  }
  function selectTenant(id: string) {
    void qc.cancelQueries();
    setActive(id);
  }
  async function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (user) {
      const { error } = await supabase.from('profiles').update({ theme: next }).eq('id', user.id);
      if (error) toast.error('Não foi possível salvar a preferência de tema.');
    }
  }

  return (
    <Context.Provider
      value={{
        user,
        ready: ready && !tenantsQuery.isLoading,
        tenants,
        tenant,
        isOwner: membersQuery.data?.some((member) => member.tenant_id === tenant?.id && member.role === 'owner') ?? false,
        selectTenant,
        refresh,
        authOpen,
        setAuthOpen,
        organizationOpen,
        setOrganizationOpen,
        theme,
        toggleTheme,
        displayName: profile.data?.display_name || user?.email?.split('@')[0] || 'Visitante',
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(Context);
  if (!context) throw new Error('WorkspaceProvider required');
  return context;
}
