"use client";

import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { 
  LayoutDashboard, 
  Users, 
  Flame,
  Trophy,
  Calendar,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { createClient } from '@/src/utils/supabase/client';
import { useState, useEffect } from 'react';
import { useAdminLayout } from './AdminLayoutContext';

type SubItem = {
  name: string;
  href: string;
};

type MenuItem = {
  name: string;
  icon: any;
  href?: string;
  subItems?: SubItem[];
};

type MenuGroup = {
  title: string;
  items: MenuItem[];
};

const menuGroups: MenuGroup[] = [
  {
    title: 'Competición Hyrox',
    items: [
      { name: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard },
      { name: 'Gestión de Eventos', href: '/admin/eventos', icon: Calendar },
      { name: 'Leaderboard Oficial', href: '/admin/leaderboard', icon: Trophy },
      { name: 'Atletas', href: '/admin/atletas', icon: Users },
    ]
  }
];

interface SidebarProps {
  initialRole?: string;
  initialName?: string;
  initialEmail?: string;
}

export default function Sidebar({ initialRole, initialName, initialEmail }: SidebarProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isSidebarCollapsed, toggleSidebar } = useAdminLayout();

  const [, setRole] = useState<string>(initialRole || 'ADMIN');
  const [userName, setUserName] = useState<string>(initialName || 'Administrador');
  const [userEmail, setUserEmail] = useState<string>(initialEmail || '');

  useEffect(() => {
    if (initialRole && initialName && initialEmail) return;

    const supabaseClient = createClient();
    supabaseClient.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.email) {
        if (!initialName) setUserName(session.user.user_metadata?.name || 'Administrador');
        if (!initialEmail) setUserEmail(session.user.email || '');

        if (!initialRole) {
          supabaseClient
            .from('usuarios')
            .select('rol, nombres')
            .eq('email', session.user.email)
            .maybeSingle()
            .then(({ data, error }) => {
              if (!error && data?.rol) {
                setRole(data.rol);
                if (data.nombres) setUserName(data.nombres);
              }
            });
        }
      }
    });
  }, [initialRole, initialName, initialEmail]);

  const handleLogout = async () => {
    const supabaseClient = createClient();
    await supabaseClient.auth.signOut();
    router.push('/admin/login');
    router.refresh();
  };

  return (
    <aside
      className={`${
        isSidebarCollapsed ? 'w-16' : 'w-64'
      } h-full bg-zinc-950/90 backdrop-blur-2xl border-r border-white/10 flex flex-col shadow-2xl z-40 shrink-0 transition-all duration-300 ease-in-out`}
    >
      {/* Brand Header */}
      <div
        className={`border-b border-white/5 flex items-center ${
          isSidebarCollapsed
            ? 'p-3 justify-center'
            : 'p-5 justify-between'
        }`}
      >
        {isSidebarCollapsed ? (
          <button
            type="button"
            onClick={toggleSidebar}
            title="Expandir menú lateral"
            className="w-10 h-10 rounded-xl bg-[#02D7E5]/10 border border-[#02D7E5]/30 flex items-center justify-center text-[#02D7E5] hover:bg-[#02D7E5]/20 transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4 text-[#02D7E5]" />
          </button>
        ) : (
          <>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-7 h-7 rounded-lg bg-[#02D7E5]/10 border border-[#02D7E5]/30 flex items-center justify-center text-[#02D7E5] shrink-0">
                  <Flame className="w-4 h-4 text-[#02D7E5]" />
                </div>
                <span className="text-[10px] font-bold text-[#02D7E5] uppercase tracking-widest truncate">
                  Hyrox Race Director
                </span>
              </div>
              <h2 className="text-xl font-bold italic text-white tracking-wide truncate">
                Fitness <span className="text-[#02D7E5]">Factory</span>
              </h2>
            </div>

            <button
              type="button"
              onClick={toggleSidebar}
              title="Colapsar menú lateral"
              className="p-2 rounded-xl text-zinc-500 hover:text-white hover:bg-white/5 transition-colors cursor-pointer shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      {/* Navigation */}
      <nav
        className={`flex-1 py-4 overflow-y-auto space-y-6 ${
          isSidebarCollapsed ? 'px-2' : 'px-3'
        }`}
      >
        {menuGroups.map((group, idx) => (
          <div key={idx}>
            {!isSidebarCollapsed && (
              <h3 className="px-3 text-[10px] uppercase tracking-widest text-zinc-500 font-bold mb-2 truncate">
                {group.title}
              </h3>
            )}
            <ul className="space-y-1.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/admin/dashboard' &&
                    pathname?.startsWith(item.href || ''));

                return (
                  <li key={item.name}>
                    <Link
                      href={item.href || '#'}
                      title={item.name}
                      className={`flex items-center rounded-2xl transition-all duration-200 group text-xs font-bold ${
                        isSidebarCollapsed
                          ? 'justify-center w-11 h-11 mx-auto'
                          : 'gap-3 px-3.5 py-2.5'
                      } ${
                        isActive
                          ? 'text-black bg-[#02D7E5] shadow-[0_4px_15px_rgba(2,215,229,0.3)]'
                          : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          isActive
                            ? 'text-black'
                            : 'text-zinc-400 group-hover:text-[#02D7E5]'
                        }`}
                      />
                      {!isSidebarCollapsed && (
                        <span className="tracking-wide truncate">{item.name}</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Perfil Inferior */}
      <div
        className={`border-t border-white/5 bg-black/40 flex items-center ${
          isSidebarCollapsed
            ? 'p-2.5 flex-col gap-2 justify-center'
            : 'p-4 gap-3'
        }`}
      >
        <div
          title={`${userName} (${userEmail || 'admin@hyrox.local'})`}
          className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#02D7E5] to-cyan-700 flex items-center justify-center text-black font-extrabold text-xs shadow-md shadow-[#02D7E5]/20 shrink-0"
        >
          {userName.substring(0, 2).toUpperCase()}
        </div>

        {!isSidebarCollapsed && (
          <div className="flex-1 overflow-hidden">
            <p className="text-xs font-bold text-white truncate">{userName}</p>
            <p className="text-[10px] text-zinc-500 truncate">
              {userEmail || 'admin@hyrox.local'}
            </p>
          </div>
        )}

        <button
          onClick={handleLogout}
          title="Cerrar Sesión"
          className="p-2 rounded-xl text-zinc-500 hover:bg-red-500/10 hover:text-red-400 transition-colors shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
}
