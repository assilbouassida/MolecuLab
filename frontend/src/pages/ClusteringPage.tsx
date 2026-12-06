import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, CalculatedBadge, Card, Empty, ErrorNotice, Field, PageHeader, Structure, plural } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { post } from '../lib/api';

interface Group { number: number; size: number; representative_id: number; molecules: { id: number; name: string; molecular_formula: string; molecular_weight: number; svg: string }[] }
interface Clustering { groups: Group[]; silhouette: number | null; total: number }

const quality = (s: number | null) => (s === null ? '' : s >= 0.5 ? 'groupes bien séparés' : s >= 0.25 ? 'séparation moyenne' : 'groupes peu distincts');

export default function ClusteringPage() {
  const { lab, api, path } = useLab();
  const [k, setK] = useState(3);
  const run = useMutation({ mutationFn: () => post<Clustering>(`${api}/clustering`, { k }) });
  const tooSmall = lab.molecules_count < 4;

  return (
    <>
      <PageHeader title="Regroupement de molécules" subtitle="Rassemble les molécules de la bibliothèque qui se ressemblent par leur structure (K-Means sur empreintes de Morgan)." />
      <div className="space-y-6">
        <Card title="Paramètres">
          {tooSmall ? <Empty title="Pas assez de molécules">Il faut au moins 4 molécules dans la bibliothèque.</Empty> : (
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); run.mutate(); }}>
              <Field label="Nombre de groupes" hint="Entre 2 et 12.">
                <input type="number" min={2} max={Math.min(12, lab.molecules_count - 1)} value={k} onChange={(e) => setK(Number(e.target.value))} className="field !w-32" />
              </Field>
              <button type="submit" className="btn-primary" disabled={run.isPending}>{run.isPending ? 'Calcul…' : 'Regrouper'}</button>
              <p className="w-full text-sm text-slate-500">Chaque molécule est décrite par ses fragments (empreinte). L'algorithme place les molécules dans {k} groupes de structures proches. Le résultat est reproductible.</p>
              <div className="w-full"><ErrorNotice error={run.error} /></div>
            </form>
          )}
        </Card>
        {run.data && (
          <>
            <p className="text-sm text-slate-600">
              {plural(run.data.total, 'molécule')} en {run.data.groups.length} groupes. <CalculatedBadge software="scikit-learn · RDKit" />
              {run.data.silhouette !== null && <> Indice de silhouette : <strong>{run.data.silhouette}</strong> ({quality(run.data.silhouette)}). Plus il est proche de 1, plus les groupes sont distincts.</>}
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              {run.data.groups.map((g) => (
                <Card key={g.number} title={`Groupe ${g.number}`} aside={<Badge>{plural(g.size, 'molécule')}</Badge>}>
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {g.molecules.map((m) => (
                      <li key={m.id}>
                        <Link to={`${path}/molecules/${m.id}`} className="block rounded-lg border border-slate-200 p-2 hover:border-brand-400">
                          <Structure svg={m.svg} name={m.name} className="h-24" />
                          <span className="mt-1 block truncate text-xs font-medium">{m.name}</span>
                          {m.id === g.representative_id && <span className="text-xs text-brand-700">Plus représentative</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
