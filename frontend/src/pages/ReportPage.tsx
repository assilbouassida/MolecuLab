import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { SimilarityMatrix } from '../components/Descriptors';
import { useConfirm, useToast } from '../components/feedback';
import { CalculatedBadge, Card, ErrorNotice, ExperimentalBadge, Loading, PageHeader, Structure } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { get, remove } from '../lib/api';
import { DESCRIPTORS, formatDate, formatDateTime, formatDescriptor } from '../lib/chem';
import type { Report } from '../lib/types';

export default function ReportPage() {
  const { reportId } = useParams();
  const { lab, api, path } = useLab();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const url = `${api}/reports/${reportId}`;
  const query = useQuery({ queryKey: ['lab', String(lab.id), 'report', reportId], queryFn: () => get<Report>(url) });
  const destroy = useMutation({ mutationFn: () => remove(url), onSuccess: () => { toast('Rapport archivé.'); navigate(`${path}/reports`); void client.invalidateQueries({ queryKey: ['lab', String(lab.id)] }); } });

  if (query.isPending) return <Loading />;
  if (query.error) return <ErrorNotice error={query.error} />;
  const report = query.data;
  const { snapshot } = report;
  const measured = snapshot.molecules.flatMap((m) => m.measurements.map((x) => ({ ...x, molecule: m.name })));

  return (
    <article className="space-y-6">
      <PageHeader title={report.title} back={{ to: `${path}/reports`, label: 'Rapports' }}
        subtitle={`${snapshot.laboratory}${snapshot.project ? ` · ${snapshot.project}` : ''} · ${snapshot.author} · données du ${formatDateTime(snapshot.generated_at)}`}
        actions={<>
          <button type="button" className="btn-primary" onClick={() => window.print()}>Imprimer / enregistrer en PDF</button>
          {report.permissions.delete && <button type="button" className="btn-danger" onClick={() => void confirm({ title: 'Archiver le rapport', message: 'Archiver ce rapport ? Il pourra être restauré depuis les Archives.', action: 'Archiver le rapport', danger: true }).then((ok) => ok && destroy.mutate())}>Archiver</button>}
        </>} />
      <ErrorNotice error={destroy.error} />
      {report.objective && <Card title="Objectif"><p className="text-sm whitespace-pre-wrap">{report.objective}</p></Card>}

      <Card title="Composés">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {snapshot.molecules.map((m, i) => (
            <figure key={m.id} className="rounded-lg border border-slate-200 p-3 break-inside-avoid">
              <Structure svg={m.svg} name={m.name} />
              <figcaption className="text-sm"><strong>{i + 1}. {m.name}</strong>
                <p className="font-mono text-xs break-all text-slate-500">{m.canonical_smiles}</p>
                {m.inchikey && <p className="font-mono text-xs text-slate-500">{m.inchikey}</p>}
                {m.warnings.map((w) => <p key={w} className="mt-1 text-xs text-amber-800">{w}</p>)}
              </figcaption>
            </figure>
          ))}
        </div>
      </Card>

      <Card title="Descripteurs moléculaires" aside={<CalculatedBadge software={`RDKit ${[...new Set(snapshot.molecules.map((m) => m.rdkit_version))].join(', ')}`} />}>
        <div className="-m-5 overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Propriété</th>{snapshot.molecules.map((m, i) => <th key={m.id} title={m.name}>{snapshot.molecules.length > 5 ? i + 1 : m.name}</th>)}</tr></thead>
            <tbody>
              {DESCRIPTORS.map(({ key, label, unit }) => (
                <tr key={key}><td className="text-slate-500">{label}{unit && ` (${unit})`}</td>{snapshot.molecules.map((m) => <td key={m.id} className="font-mono">{formatDescriptor(m.descriptors, key)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Mesures expérimentales" aside={<ExperimentalBadge />}>
        {measured.length ? (
          <div className="-m-5 overflow-x-auto">
            <table className="data-table">
              <thead><tr><th>Composé</th><th>Propriété</th><th>Valeur</th><th>Méthode</th><th>Conditions / référence</th><th>Date</th><th>Saisie par</th></tr></thead>
              <tbody>{measured.map((m, i) => (
                <tr key={i}><td>{m.molecule}</td><td>{m.property}</td><td className="font-mono">{m.value} {m.unit}</td><td>{m.method}</td><td>{[m.conditions, m.reference].filter(Boolean).join(' · ') || '—'}</td><td>{formatDate(m.measured_on)}</td><td>{m.recorded_by}</td></tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="text-sm text-slate-500">Aucune mesure expérimentale n'avait été enregistrée pour ces composés.</p>}
      </Card>

      {snapshot.similarity && (
        <Card title="Similarité structurale">
          <SimilarityMatrix names={snapshot.molecules.map((m) => m.name)} matrix={snapshot.similarity.matrix} />
          <p className="mt-3 text-xs text-slate-500">Coefficient de Tanimoto sur empreintes de Morgan (rayon {snapshot.similarity.parameters.radius}, {snapshot.similarity.parameters.n_bits} bits, chiralité {snapshot.similarity.parameters.use_chirality ? 'prise en compte' : 'ignorée'}).</p>
        </Card>
      )}
      {report.conclusions && <Card title="Observations et conclusions"><p className="text-sm whitespace-pre-wrap">{report.conclusions}</p></Card>}
    </article>
  );
}
