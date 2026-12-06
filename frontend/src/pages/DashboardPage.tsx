import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts';
import Icon, { type IconName } from '../components/Icon';
import { CalculatedBadge, Card, CardSkeletons, Empty, ErrorNotice, PageHeader, Structure, plural } from '../components/ui';
import { initials, useLab } from '../layouts/LabLayout';
import { get } from '../lib/api';
import { formatDateTime, timeAgo } from '../lib/chem';
import type { Dashboard } from '../lib/types';

export default function DashboardPage() {
  const { lab, api, path, canWrite } = useLab();
  const navigate = useNavigate();
  const { data, error, isPending } = useQuery({ queryKey: ['lab', String(lab.id), 'dashboard'], queryFn: () => get<Dashboard>(`${api}/dashboard`) });

  if (isPending) return <CardSkeletons />;
  if (error) return <ErrorNotice error={error} />;

  const tiles: [string, number, string, string, IconName][] = [
    ['Molécules', data.counts.molecules, 'dans la bibliothèque', 'molecules', 'library'],
    ['Projets', data.counts.projects, plural(data.counts.active_projects, 'actif'), 'projects', 'projects'],
    ['Mesures', data.counts.measurements, 'valeurs expérimentales', 'molecules', 'flask'],
    ['Rapports', data.counts.reports, `${plural(data.counts.members, 'membre')} dans l'équipe`, 'reports', 'reports'],
  ];
  const actions: [string, string, string, IconName][] = [
    ...(canWrite ? [['Concevoir une molécule', 'Dessiner et valider une structure', 'editor', 'editor'] as [string, string, string, IconName]] : []),
    ['Parcourir la bibliothèque', 'Rechercher et filtrer les structures', 'molecules', 'search'],
    ['Comparer des molécules', 'Descripteurs et similarité', 'compare', 'compare'],
  ];

  return (
    <>
      <PageHeader title={lab.name} subtitle={lab.description ?? "Vue d'ensemble du laboratoire"}
        actions={canWrite && <Link to={`${path}/editor`} className="btn-primary"><Icon name="plus" />Nouvelle molécule</Link>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map(([label, value, hint, to, icon], i) => (
          <Link key={label} to={`${path}/${to}`} className={`card flex items-start justify-between gap-3 p-5 transition hover:-translate-y-0.5 ${i === 0 ? '!border-transparent !bg-brand-700 bg-linear-to-br from-brand-500 to-brand-800 text-white' : ''}`}>
            <div>
              <p className={`text-sm ${i === 0 ? 'text-brand-100' : 'text-slate-500'}`}>{label}</p>
              <p className={`mt-2 text-4xl font-semibold tracking-tight ${i === 0 ? 'text-white' : 'text-slate-950'}`}>{value}</p>
              <p className={`mt-1 text-xs ${i === 0 ? 'text-brand-200' : 'text-slate-500'}`}>{hint}</p>
            </div>
            <span className={`hidden rounded-xl p-2.5 sm:block ${['bg-white/15 text-white', 'bg-sky-100 text-sky-700', 'bg-orange-100 text-orange-700', 'bg-brand-100 text-brand-700'][i]}`}><Icon name={icon} className="size-5" /></span>
          </Link>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {actions.map(([title, hint, to, icon]) => (
          <Link key={to} to={`${path}/${to}`} title={hint} className="btn-secondary"><Icon name={icon} className="size-4 text-brand-600" />{title}</Link>
        ))}
      </div>

      {data.counts.molecules === 0 ? (
        <div className="mt-6">
          <Empty title="Démarrez votre bibliothèque" action={canWrite && <Link to={`${path}/editor`} className="btn-primary">Ouvrir l'éditeur moléculaire</Link>}>
            Dessinez une structure ou collez un SMILES ; les graphiques apparaissent dès qu'une molécule est enregistrée.
          </Empty>
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            <Card title="Dernières molécules" aside={<Link to={`${path}/molecules`} className="text-sm font-medium text-brand-700 hover:underline">Tout voir</Link>} className="lg:col-span-2">
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {data.latest_molecules.map((m) => (
                  <li key={m.id}>
                    <Link to={`${path}/molecules/${m.id}`} className="block rounded-xl border border-slate-200 bg-slate-50/60 p-2 transition-colors hover:border-brand-300 hover:bg-brand-50/40">
                      <Structure svg={m.svg} name={m.name} className="h-24" />
                      <p className="mt-1 truncate text-sm font-medium text-slate-900">{m.name}</p>
                      <p className="truncate font-mono text-xs text-slate-500">{m.molecular_formula} · {m.molecular_weight.toFixed(1)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
            <Card title="Avancement de la bibliothèque">
              <div className="space-y-5">
                <Progress label="Avec au moins une mesure expérimentale" value={data.counts.molecules - data.counts.without_measurements} total={data.counts.molecules} bar="bg-orange-500" />
                <Progress label="Rattachées à un projet" value={data.counts.molecules - data.counts.without_project} total={data.counts.molecules} bar="bg-brand-600" />
              </div>
              <p className="mt-5 text-xs leading-relaxed text-slate-500">
                {data.counts.without_measurements > 0
                  ? `${plural(data.counts.without_measurements, 'molécule')} sans mesure : ouvrez-en une pour saisir une valeur mesurée.`
                  : 'Toutes les molécules ont au moins une mesure expérimentale.'}
              </p>
            </Card>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card title="Taille des molécules" aside={<CalculatedBadge />}>
              <p className="mb-3 text-sm text-slate-500">Nombre de molécules par tranche de masse molaire. Plus la masse est élevée, plus la molécule est grosse.</p>
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={data.molecular_weight_distribution} margin={{ bottom: 18, left: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="range" fontSize={12} tickLine={false} label={{ value: 'Masse molaire (g/mol)', position: 'insideBottom', offset: -12, fontSize: 12, fill: '#64748b' }} />
                    <YAxis allowDecimals={false} fontSize={12} width={40} axisLine={false} tickLine={false} label={{ value: 'Molécules', angle: -90, position: 'insideLeft', fontSize: 12, fill: '#64748b' }} />
                    <Tooltip cursor={{ fill: '#f1f5f9' }} />
                    <Bar dataKey="count" name="Molécules" fill="#2c52dd" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title="Taille et affinité pour les graisses" aside={<CalculatedBadge />}>
              <p className="mb-3 text-sm text-slate-500">
                Un point par molécule : à droite, plus lourde ; en haut, plus soluble dans les graisses que dans l'eau (LogP élevé). Cliquez un point pour l'ouvrir.
              </p>
              <div className="h-64">
                <ResponsiveContainer>
                  <ScatterChart margin={{ bottom: 18, left: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <ReferenceArea x1={0} x2={500} y1={-20} y2={5} ifOverflow="hidden" fill="#2c52dd" fillOpacity={0.07} />
                    <XAxis type="number" dataKey="molecular_weight" name="Masse molaire" fontSize={12} domain={[0, (max: number) => Math.max(600, Math.ceil(max / 100) * 100)]}
                      label={{ value: 'Masse molaire (g/mol)', position: 'insideBottom', offset: -12, fontSize: 12, fill: '#64748b' }} />
                    <YAxis type="number" dataKey="logp" name="LogP" fontSize={12} width={40} label={{ value: 'LogP', angle: -90, position: 'insideLeft', fontSize: 12, fill: '#64748b' }} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ payload }) => payload?.length ? (
                      <div className="card px-3 py-2 text-xs">
                        <p className="font-semibold">{payload[0].payload.name}</p>
                        <p>MM {payload[0].payload.molecular_weight.toFixed(2)} · LogP {payload[0].payload.logp.toFixed(2)}</p>
                      </div>
                    ) : null} />
                    <Scatter data={data.property_space} fill="#2c52dd" cursor="pointer" onClick={(point: { id?: number }) => navigate(`${path}/molecules/${point.id}`)} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                <span className="inline-block h-3 w-5 rounded-sm bg-brand-600/15 ring-1 ring-brand-600/30" />
                Zone de la règle de Lipinski (masse ≤ 500, LogP ≤ 5) : repère usuel pour les médicaments pris par voie orale, non une prédiction.
              </p>
            </Card>
          </div>
        </>
      )}

      <Card title="Activité récente" className="mt-4">
        <ul className="space-y-3 text-sm">
          {data.recent_activity.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{initials(item.user ?? '?')}</span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-slate-800">{item.description}</span>
                <span className="text-xs text-slate-500">{item.user ?? 'Ancien utilisateur'}</span>
              </span>
              <time title={formatDateTime(item.created_at)} dateTime={item.created_at} className="shrink-0 text-xs text-slate-400">{timeAgo(item.created_at)}</time>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function Progress({ label, value, total, bar }: { label: string; value: number; total: number; bar: string }) {
  const percent = total ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-slate-700">{label}</span>
        <span className="font-mono text-slate-950">{value}/{total}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
