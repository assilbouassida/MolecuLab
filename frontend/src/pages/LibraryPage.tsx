import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useToast } from '../components/feedback';
import Icon from '../components/Icon';
import { CardSkeletons, Empty, ErrorNotice, PageHeader, Structure, plural } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { download, errorMessages, http } from '../lib/api';
import { svgDataUrl } from '../lib/chem';
import type { Molecule, Paginated, Project } from '../lib/types';
import { useProjects } from './ProjectsPage';

const RANGES = [['mw_min', 'Masse min.'], ['mw_max', 'Masse max.'], ['logp_min', 'LogP min.'], ['logp_max', 'LogP max.']];

export default function LibraryPage() {
  const { lab, api, path, canWrite } = useLab();
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [view, setView] = useState(() => localStorage.getItem('moleculab-library-view') ?? 'grid');
  const activeRanges = RANGES.filter(([key]) => params.has(key)).length;
  const [showRanges, setShowRanges] = useState(activeRanges > 0);
  const filters = Object.fromEntries(params);
  const molecules = useQuery({
    queryKey: ['lab', String(lab.id), 'molecules', filters],
    queryFn: () => http.get<Paginated<Molecule>>(`${api}/molecules`, { params: filters }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
  const projects = useProjects();
  const exportCsv = useMutation({
    mutationFn: () => download(`${api}/molecules/export`, `moleculab-${lab.id}-molecules.csv`),
    onSuccess: () => toast('Bibliothèque exportée au format CSV.'),
    onError: (error) => toast(errorMessages(error)[0], 'error'),
  });

  function update(changes: Record<string, string>) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      if (!('page' in changes)) next.delete('page');
      return next;
    }, { replace: true });
  }

  // Wait for a pause in typing before querying.
  useEffect(() => {
    if (search === (params.get('search') ?? '')) return;
    const timer = window.setTimeout(() => update({ search }), 300);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const changeView = (next: string) => { localStorage.setItem('moleculab-library-view', next); setView(next); };
  const reset = () => { setSearch(''); setParams({}, { replace: true }); };
  const toggle = (id: number) => setSelected((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : ids.length < 10 ? [...ids, id] : ids));
  const checkbox = (m: Molecule) => (
    <input type="checkbox" className="size-4 accent-brand-700" aria-label={`Sélectionner ${m.name} pour la comparaison`} checked={selected.includes(m.id)}
      disabled={!selected.includes(m.id) && selected.length >= 10} onChange={() => toggle(m.id)} />
  );
  const meta = molecules.data?.meta;
  const list = molecules.data?.data;
  const filtered = [...params.keys()].some((k) => !['sort', 'direction', 'page'].includes(k));

  return (
    <>
      <PageHeader title="Bibliothèque de molécules" subtitle={meta ? `${plural(meta.total, 'molécule')}${filtered ? ' selon vos filtres' : ''} · cochez-en jusqu'à 10 pour comparer` : undefined}
        actions={<>
          <button type="button" className="btn-secondary" disabled={exportCsv.isPending} onClick={() => exportCsv.mutate()}><Icon name="download" />Exporter en CSV</button>
          {canWrite && <Link to={`${path}/editor`} className="btn-primary"><Icon name="plus" />Nouvelle molécule</Link>}
        </>} />

      <div className="card mb-5 p-3">
        <div className="flex flex-wrap gap-2">
          <label className="relative min-w-60 flex-1">
            <Icon name="search" className="pointer-events-none absolute top-3 left-3 size-4 text-slate-400" />
            <input aria-label="Recherche" className="field !pl-9" placeholder="Nom, formule, SMILES ou InChIKey" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <select aria-label="Projet" className="field !w-44" value={params.get('project_id') ?? ''} onChange={(e) => update({ project_id: e.target.value })}>
            <option value="">Tous les projets</option>
            {projects.data?.map((p: Project) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select aria-label="Tri" className="field !w-44" value={`${params.get('sort') ?? 'created_at'}:${params.get('direction') ?? 'desc'}`}
            onChange={(e) => { const [sort, direction] = e.target.value.split(':'); update({ sort, direction }); }}>
            <option value="created_at:desc">Plus récentes</option>
            <option value="name:asc">Nom A–Z</option>
            <option value="molecular_weight:asc">Plus légères</option>
            <option value="molecular_weight:desc">Plus lourdes</option>
            <option value="logp:desc">LogP le plus élevé</option>
            <option value="tpsa:desc">TPSA la plus élevée</option>
          </select>
          <button type="button" className="btn-secondary" aria-expanded={showRanges} onClick={() => setShowRanges(!showRanges)}>Filtres{activeRanges ? ` (${activeRanges})` : ''}</button>
          <div className="flex overflow-hidden rounded-lg border border-slate-300" role="group" aria-label="Affichage">
            {(['grid', 'list'] as const).map((mode) => (
              <button key={mode} type="button" aria-label={mode === 'grid' ? 'Vue en grille' : 'Vue en liste'} aria-pressed={view === mode} onClick={() => changeView(mode)}
                className={`cursor-pointer px-3 ${view === mode ? 'bg-brand-700 text-white' : 'bg-white text-slate-500 hover:bg-slate-100'}`}><Icon name={mode} /></button>
            ))}
          </div>
        </div>
        {showRanges && (
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {RANGES.map(([key, label]) => (
              <input key={key} type="number" step="any" aria-label={label} placeholder={label} className="field" value={params.get(key) ?? ''} onChange={(e) => update({ [key]: e.target.value })} />
            ))}
          </div>
        )}
        {filtered && <button type="button" className="mt-2 cursor-pointer text-xs font-medium text-brand-700 hover:underline" onClick={reset}>Réinitialiser les filtres</button>}
      </div>

      <ErrorNotice error={molecules.error} />
      {molecules.isPending && <CardSkeletons />}
      {list?.length === 0 && (filtered
        ? <Empty title="Aucune molécule ne correspond" icon="search" action={<button type="button" className="btn-secondary" onClick={reset}>Réinitialiser les filtres</button>}>Élargissez les filtres ou essayez un autre terme.</Empty>
        : <Empty title="La bibliothèque est vide" action={canWrite && <Link to={`${path}/editor`} className="btn-primary">Dessiner la première molécule</Link>}>Les structures enregistrées apparaissent ici.</Empty>)}

      {view === 'grid' && !!list?.length && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {list.map((m) => (
            <article key={m.id} className={`card relative overflow-hidden transition-colors hover:border-slate-300 ${selected.includes(m.id) ? 'ring-2 ring-brand-600' : ''}`}>
              <div className="absolute top-3 left-3">{checkbox(m)}</div>
              <Link to={`${path}/molecules/${m.id}`} className="block">
                <div className="bg-linear-to-b from-brand-50 to-white px-6 pt-8 pb-3"><Structure svg={m.svg} name={m.name} /></div>
                <div className="border-t border-slate-100 p-4">
                  <p className="truncate font-semibold text-slate-900">{m.name}</p>
                  <p className="mt-0.5 font-mono text-xs text-slate-600">{m.descriptors.molecular_formula}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs text-slate-600">
                    {[`MM ${m.descriptors.molecular_weight.toFixed(2)}`, `LogP ${m.descriptors.logp.toFixed(2)}`, `TPSA ${m.descriptors.tpsa.toFixed(1)}`].map((chip) => (
                      <span key={chip} className="rounded-md bg-brand-50 px-1.5 py-0.5 text-brand-800">{chip}</span>
                    ))}
                  </div>
                </div>
              </Link>
            </article>
          ))}
        </div>
      )}

      {view === 'list' && !!list?.length && (
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead><tr><th /><th>Structure</th><th>Nom</th><th>Formule</th><th>Masse (g/mol)</th><th>LogP</th><th>TPSA (Å²)</th><th>Donneurs / accepteurs H</th></tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50 [&>td]:!align-middle">
                  <td>{checkbox(m)}</td>
                  <td><img src={svgDataUrl(m.svg)} alt="" className="h-14 w-24 object-contain" /></td>
                  <td><Link to={`${path}/molecules/${m.id}`} className="font-medium text-brand-800 hover:underline">{m.name}</Link></td>
                  <td className="font-mono">{m.descriptors.molecular_formula}</td>
                  <td className="font-mono">{m.descriptors.molecular_weight.toFixed(2)}</td>
                  <td className="font-mono">{m.descriptors.logp.toFixed(2)}</td>
                  <td className="font-mono">{m.descriptors.tpsa.toFixed(2)}</td>
                  <td className="font-mono">{m.descriptors.h_bond_donors} / {m.descriptors.h_bond_acceptors}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {meta && meta.last_page > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3 text-sm">
          <button type="button" className="btn-secondary" disabled={meta.current_page <= 1} onClick={() => update({ page: String(meta.current_page - 1) })}>Précédent</button>
          <span>Page {meta.current_page} sur {meta.last_page}</span>
          <button type="button" className="btn-secondary" disabled={meta.current_page >= meta.last_page} onClick={() => update({ page: String(meta.current_page + 1) })}>Suivant</button>
        </div>
      )}

      {selected.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto mt-6 flex w-fit flex-wrap items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
          <span>{plural(selected.length, 'molécule')} en sélection</span>
          <button type="button" className="btn-primary !bg-brand-600" disabled={selected.length < 2} onClick={() => navigate(`${path}/compare?ids=${selected.join(',')}`)}>
            <Icon name="compare" />{selected.length < 2 ? 'Choisissez-en une autre' : 'Comparer'}
          </button>
          <button type="button" className="cursor-pointer text-slate-300 hover:text-white" onClick={() => setSelected([])}>Effacer</button>
        </div>
      )}
    </>
  );
}
