import { useQuery } from '@tanstack/react-query';
import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { ErrorBoundary } from '../components/feedback';
import Icon, { type IconName } from '../components/Icon';
import { ErrorNotice, Loading } from '../components/ui';
import { get } from '../lib/api';
import { ROLE_LABELS } from '../lib/labels';
import type { Laboratory } from '../lib/types';

export interface LabContext {
  lab: Laboratory;
  api: string;
  path: string;
  canWrite: boolean;
  canAdmin: boolean;
}

export const useLab = () => useOutletContext<LabContext>();

const NAV: { title: string; items: [string, string, IconName][] }[] = [
  { title: 'Espace de travail', items: [['', 'Tableau de bord', 'dashboard'], ['editor', 'Éditeur moléculaire', 'editor'], ['molecules', 'Bibliothèque', 'library'], ['compare', 'Comparaison', 'compare'], ['clustering', 'Regroupement', 'compare']] },
  { title: 'Recherche', items: [['projects', 'Projets', 'projects'], ['reports', 'Rapports', 'reports']] },
  { title: 'Gestion', items: [['members', 'Laboratoire', 'members'], ['archive', 'Archives', 'library']] },
];

export function Logo({ inverted = false }: { inverted?: boolean }) {
  const mark = inverted ? '#fff' : '#2c52dd';
  return (
    <span className={`flex items-center gap-2 text-lg font-semibold tracking-tight ${inverted ? 'text-white' : 'text-slate-950'}`}>
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
        <path d="M16 3l11 6.5v13L16 29 5 22.5v-13z" fill="none" stroke={mark} strokeWidth="2.5" />
        <circle cx="16" cy="16" r="4.5" fill={mark} />
      </svg>
      MolecuLab
    </span>
  );
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

export default function LabLayout() {
  const { labId } = useParams();
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { data: lab, error, isPending } = useQuery({ queryKey: ['lab', labId], queryFn: () => get<Laboratory>(`labs/${labId}`) });

  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  if (isPending) return <Loading />;
  if (error) return <div className="mx-auto mt-20 max-w-md space-y-4"><ErrorNotice error={error} /><Link to="/" className="btn-secondary">Retour aux laboratoires</Link></div>;

  const context: LabContext = {
    lab, api: `labs/${lab.id}`, path: `/labs/${lab.id}`,
    canWrite: lab.role !== 'viewer', canAdmin: lab.role === 'owner' || lab.role === 'admin',
  };

  return (
    <div className="min-h-screen lg:flex">
      <aside className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white text-slate-600 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between px-5 py-4">
          <Link to={context.path}><Logo /></Link>
          <button type="button" className="btn text-slate-700 lg:hidden" aria-label="Menu principal" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon name={open ? 'close' : 'menu'} className="size-5" />
          </button>
        </div>
        <div className={`${open ? 'block max-h-[calc(100vh-4rem)] overflow-y-auto' : 'hidden'} lg:flex lg:max-h-none lg:flex-1 lg:flex-col lg:overflow-y-auto`}>
          <Link to="/" className="mx-3 mb-5 flex items-center gap-3 rounded-xl border border-brand-100 bg-brand-50 p-2.5 hover:border-brand-300">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-brand-500 to-brand-700 text-sm font-semibold text-white">{initials(lab.name)}</span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-slate-950">{lab.name}</span>
              <span className="text-xs text-slate-500">{ROLE_LABELS[lab.role]} · changer</span>
            </span>
          </Link>
          <nav className="space-y-4 px-3">
            {NAV.map((group) => (
              <div key={group.title}>
                <p className="mb-1 px-3 text-xs font-medium text-slate-400">{group.title}</p>
                {group.items.map(([to, label, icon]) => (
                  <NavLink key={to} to={to ? `${context.path}/${to}` : context.path} end={to === ''}
                    className={({ isActive }) => `mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${isActive ? 'bg-brand-600 font-medium text-white shadow-md shadow-brand-600/30' : 'hover:bg-brand-50 hover:text-brand-800'}`}>
                    <Icon name={icon} className="size-[18px]" />{label}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
          <div className="mt-6 flex items-center gap-3 border-t border-slate-200 p-4 text-sm lg:mt-auto">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold text-slate-700">{initials(user?.name ?? '')}</span>
            <Link to="/profil" title="Mon profil" className="min-w-0 flex-1 hover:text-brand-700">
              <span className="block truncate font-medium text-slate-950">{user?.name}</span>
              <span className="block truncate text-xs text-slate-500">{user?.email}</span>
            </Link>
            <button type="button" onClick={() => void logout()} aria-label="Se déconnecter" title="Se déconnecter" className="cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-900">
              <Icon name="logout" />
            </button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-10">
        <div className="mx-auto max-w-[1400px]">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<Loading />}><Outlet context={context} /></Suspense>
          </ErrorBoundary>
        </div>
      </main>
    </div>
  );
}
