import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SimilarityMatrix } from '../components/Descriptors';
import MoleculePicker from '../components/MoleculePicker';
import { CalculatedBadge, Card, Empty, ErrorNotice, Field, Loading, PageHeader, Structure } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { post } from '../lib/api';
import { DESCRIPTORS, formatDescriptor, type NumericDescriptor } from '../lib/chem';
import type { Molecule, Similarity } from '../lib/types';

export default function ComparePage() {
  const { lab, api, path, canWrite } = useLab();
  const [params, setParams] = useSearchParams();
  const ids = (params.get('ids') ?? '').split(',').map(Number).filter(Boolean).slice(0, 10);
  const [options, setOptions] = useState({ radius: 2, n_bits: 2048, use_chirality: true });
  const [property, setProperty] = useState<NumericDescriptor>('molecular_weight');

  const comparison = useQuery({
    queryKey: ['lab', String(lab.id), 'compare', ids, options],
    queryFn: () => post<{ molecules: Molecule[]; similarity: Similarity }>(`${api}/compare`, { molecule_ids: ids, ...options }),
    enabled: ids.length >= 2,
  });
  const data = ids.length >= 2 ? comparison.data : undefined;

  return (
    <>
      <PageHeader title="Comparaison de molécules" subtitle="Structures, descripteurs calculés et similarité des empreintes pour 2 à 10 molécules."
        actions={data && canWrite && <Link to={`${path}/reports?new=${ids.join(',')}`} className="btn-primary">Créer un rapport</Link>} />
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <Card title="Sélection"><MoleculePicker selected={ids} max={10} onChange={(next) => setParams(next.length ? { ids: next.join(',') } : {}, { replace: true })} /></Card>
        <Card title="Réglages des empreintes">
          <div className="space-y-3">
            <Field label="Rayon de Morgan">
              <select className="field" value={options.radius} onChange={(e) => setOptions({ ...options, radius: Number(e.target.value) })}>
                {[1, 2, 3, 4].map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="Longueur (bits)">
              <select className="field" value={options.n_bits} onChange={(e) => setOptions({ ...options, n_bits: Number(e.target.value) })}>
                {[1024, 2048, 4096].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={options.use_chirality} onChange={(e) => setOptions({ ...options, use_chirality: e.target.checked })} /> Tenir compte de la chiralité</label>
          </div>
        </Card>
      </div>

      <div className="mt-6 space-y-6">
        {ids.length < 2 && <Empty title={ids.length ? 'Sélectionnez une autre molécule' : 'Sélectionnez au moins deux molécules'} icon="compare">Cochez des molécules dans la liste ci-dessus pour les voir côte à côte.</Empty>}
        <ErrorNotice error={comparison.error} />
        {comparison.error && <button type="button" className="btn-secondary" onClick={() => setParams({}, { replace: true })}>Effacer la sélection</button>}
        {ids.length >= 2 && comparison.isPending && <Loading label="Comparaison en cours…" />}
        {data && <>
          <Card title="Structures et descripteurs" aside={<div className="flex items-center gap-3 text-xs text-slate-500"><span className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-brand-100" />Valeur maximale de la ligne</span><CalculatedBadge /></div>}>
            <div className="-m-5 overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr><th>Propriété</th>{data.molecules.map((m) => (
                    <th key={m.id} className="min-w-52 !normal-case">
                      <Structure svg={m.svg} name={m.name} className="h-32" />
                      <Link to={`${path}/molecules/${m.id}`} className="text-sm text-slate-900 hover:text-brand-700">{m.name}</Link>
                    </th>
                  ))}</tr>
                </thead>
                <tbody>
                  {DESCRIPTORS.map(({ key, label, unit }) => (
                    <tr key={key}>
                      <td className="text-slate-500">{label}{unit && ` (${unit})`}</td>
                      {data.molecules.map((m) => {
                        const values = data.molecules.map((x) => x.descriptors[key]);
                        const highest = key !== 'molecular_formula' && new Set(values).size > 1 && m.descriptors[key] === Math.max(...(values as number[]));
                        return <td key={m.id} className={`font-mono ${highest ? 'bg-brand-50 font-semibold text-brand-900' : ''}`}>{formatDescriptor(m.descriptors, key)}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card title="Similarité de Tanimoto">
              <SimilarityMatrix names={data.molecules.map((m) => m.name)} matrix={data.similarity.matrix} />
              <p className="mt-3 text-xs text-slate-500">
                Empreintes de Morgan, rayon {data.similarity.parameters.radius}, {data.similarity.parameters.n_bits} bits,
                chiralité {data.similarity.parameters.use_chirality ? 'prise en compte' : 'ignorée'}, RDKit {data.similarity.parameters.rdkit_version}.
                Des empreintes similaires n'impliquent pas un comportement biologique ou physique similaire.
              </p>
            </Card>
            <Card title="Graphique de propriété" aside={
              <select aria-label="Propriété affichée" className="field !w-48" value={property} onChange={(e) => setProperty(e.target.value as NumericDescriptor)}>
                {DESCRIPTORS.filter((d) => d.key !== 'molecular_formula').map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
              </select>}>
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart data={data.molecules.map((m) => ({ name: m.name, value: m.descriptors[property] }))}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" fontSize={11} interval={0} angle={-20} textAnchor="end" height={60} />
                    <YAxis fontSize={12} width={48} />
                    <Tooltip />
                    <Bar dataKey="value" name={DESCRIPTORS.find((d) => d.key === property)!.label} fill="#2c52dd" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        </>}
      </div>
    </>
  );
}
