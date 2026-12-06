import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DescriptorGrid, StereoSummary } from '../components/Descriptors';
import { useConfirm, useToast } from '../components/feedback';
import Icon from '../components/Icon';
import SolubilityPrediction from '../components/SolubilityPrediction';
import { Badge, CalculatedBadge, Card, ErrorNotice, ExperimentalBadge, CopyButton, Field, Loading, Modal, PageHeader, Structure, Warnings, formValues } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { errorMessages, get, post, put, remove, saveFile } from '../lib/api';
import { formatDate, formatDateTime } from '../lib/chem';
import type { Conformer, Molecule } from '../lib/types';
import { useProjects } from './ProjectsPage';

const Viewer3D = lazy(() => import('../components/Viewer3D'));

export default function MoleculePage() {
  const { moleculeId } = useParams();
  const { lab, api, path, canWrite } = useLab();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [measuring, setMeasuring] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const url = `${api}/molecules/${moleculeId}`;
  const query = useQuery({ queryKey: ['lab', String(lab.id), 'molecule', moleculeId], queryFn: () => get<Molecule>(url) });
  const projects = useProjects();
  const refresh = () => client.invalidateQueries({ queryKey: ['lab', String(lab.id)] });

  const conformer = useMutation({ mutationFn: () => post<Conformer>(`${url}/conformer`) });
  const destroy = useMutation({ mutationFn: () => remove(url), onSuccess: () => { toast('Molécule archivée.'); navigate(`${path}/molecules`); void refresh(); } });
  const link = useMutation({
    mutationFn: ({ projectId, add }: { projectId: number; add: boolean }) =>
      (add ? put : remove)(`${api}/projects/${projectId}/molecules/${moleculeId}`),
    onSuccess: (_, { add }) => { toast(add ? 'Ajoutée au projet.' : 'Retirée du projet.'); void refresh(); },
    onError: (error) => toast(errorMessages(error)[0], 'error'),
  });
  const addMeasurement = useMutation({
    mutationFn: (values: object) => post(`${url}/measurements`, values),
    onSuccess: () => { setMeasuring(false); toast('Mesure enregistrée.'); void refresh(); },
  });
  const removeMeasurement = useMutation({ mutationFn: (id: number) => remove(`${url}/measurements/${id}`), onSuccess: () => { toast('Mesure archivée.'); void refresh(); } });

  if (query.isPending) return <Loading />;
  if (query.error) return <ErrorNotice error={query.error} />;
  const molecule = query.data;
  const model = conformer.data ?? molecule.conformer;
  const slug = molecule.name.replace(/[^\w-]+/g, '_');
  const unlinked = projects.data?.filter((p) => !molecule.projects?.some((m) => m.id === p.id)) ?? [];

  return (
    <>
      <PageHeader title={molecule.name} back={{ to: `${path}/molecules`, label: 'Bibliothèque' }} subtitle={`Enregistrée par ${molecule.created_by?.name ?? 'un ancien utilisateur'} · mise à jour le ${formatDateTime(molecule.updated_at)}`}
        actions={<>
          <button type="button" className="btn-secondary" onClick={() => saveFile(molecule.molblock_2d, `${slug}.mol`)}>Télécharger MOL 2D</button>
          <Link to={`${path}/compare?ids=${molecule.id}`} className="btn-secondary">Comparer</Link>
          {molecule.permissions?.update && <Link to={`${path}/molecules/${molecule.id}/edit`} className="btn-primary">Modifier</Link>}
          {molecule.permissions?.delete && (
            <button type="button" className="btn-danger" disabled={destroy.isPending}
              onClick={() => void confirm({ title: 'Archiver la molécule', message: `Archiver « ${molecule.name} » avec ses mesures et son historique ? Elle disparaît de la bibliothèque mais pourra être restaurée depuis les Archives.`, action: 'Archiver la molécule', danger: true }).then((ok) => ok && destroy.mutate())}><Icon name="trash" />Archiver</button>
          )}
        </>} />
      <div className="space-y-4"><ErrorNotice error={destroy.error ?? link.error ?? removeMeasurement.error} /><Warnings items={molecule.warnings} /></div>

      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <Card title="Structure 2D"><Structure svg={molecule.svg} name={molecule.name} className="h-96" /></Card>
        <Card title="Modèle 3D" aside={model && <button type="button" className="btn-secondary" onClick={() => saveFile(model.molblock_3d, `${slug}_3d.mol`)}>Télécharger MOL 3D</button>}>
          {model ? (
            <div className="space-y-3">
              <Suspense fallback={<Loading />}><Viewer3D molblock={model.molblock_3d} /></Suspense>
              <p className="text-xs text-slate-500">
                {model.method} · {model.force_field ?? 'non optimisé'}
                {model.energy_kcal_mol !== null && ` · ${model.energy_kcal_mol.toFixed(2)} kcal/mol (énergie du champ de force)`}
                {` · meilleur de ${model.conformers_generated} conformères, graine ${model.random_seed}. Modèle calculé : ni structure expérimentale ni minimum global.`}
              </p>
              <Warnings items={model.warnings} />
            </div>
          ) : (
            <div className="flex h-96 flex-col items-center justify-center gap-3 text-center">
              <ErrorNotice error={conformer.error} />
              <p className="max-w-xs text-sm text-slate-500">Génère des coordonnées avec ETKDG puis les optimise avec MMFF94s ou UFF.</p>
              <button type="button" className="btn-primary" disabled={conformer.isPending} onClick={() => conformer.mutate()}>{conformer.isPending ? 'Génération…' : 'Générer le modèle 3D'}</button>
            </div>
          )}
        </Card>

        <Card title="Propriétés moléculaires" aside={<CalculatedBadge software={molecule.descriptor_source.software} />} className="lg:col-span-2">
          <DescriptorGrid values={molecule.descriptors} />
          <p className="mt-3 text-xs text-slate-500">Valeurs calculées à partir de la structure. Ce ne sont pas des mesures expérimentales.</p>
        </Card>

        <SolubilityPrediction key={`${molecule.id}:${molecule.canonical_smiles}`} url={url} />

        <Card title="Mesures expérimentales" className="lg:col-span-2"
          aside={<div className="flex items-center gap-2"><ExperimentalBadge />{canWrite && <button type="button" className="btn-secondary" onClick={() => setMeasuring(true)}>Ajouter une mesure</button>}</div>}>
          {molecule.measurements?.length ? (
            <div className="-m-5 overflow-x-auto">
              <table className="data-table">
                <thead><tr><th>Propriété</th><th>Valeur</th><th>Méthode</th><th>Conditions / référence</th><th>Date</th><th>Saisie par</th><th /></tr></thead>
                <tbody>
                  {molecule.measurements.map((m) => (
                    <tr key={m.id}>
                      <td className="font-medium">{m.property}</td><td className="font-mono">{m.value} {m.unit}</td><td>{m.method}</td>
                      <td className="text-slate-500">{[m.conditions, m.reference].filter(Boolean).join(' · ') || '—'}</td>
                      <td>{formatDate(m.measured_on)}</td><td>{m.recorded_by}</td>
                      <td>{m.can_delete && <button type="button" className="cursor-pointer text-red-700 hover:underline" onClick={() => void confirm({ title: 'Archiver la mesure', message: `Archiver la mesure « ${m.property} : ${m.value} ${m.unit} » ? Elle pourra être restaurée depuis les Archives.`, action: 'Archiver', danger: true }).then((ok) => ok && removeMeasurement.mutate(m.id!))}>Archiver</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-slate-500">Aucune valeur mesurée enregistrée.</p>}
        </Card>

        <Card title="Identifiants et stéréochimie">
          <dl className="space-y-3 text-sm">
            {[['SMILES canonique', molecule.canonical_smiles], ['InChI', molecule.inchi], ['InChIKey', molecule.inchikey]].map(([label, value]) => (
              <div key={label}>
                <dt className="flex items-center justify-between text-slate-500">{label}{value && <CopyButton value={value} label={label!} />}</dt>
                <dd className="mt-0.5 rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-xs break-all">{value ?? 'Non disponible'}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4"><StereoSummary stereo={molecule.stereochemistry} charge={molecule.formal_charge} /></div>
        </Card>

        <Card title="Projets, notes et historique">
          <div className="flex flex-wrap gap-2">
            {molecule.projects?.map((p) => (
              <span key={p.id} className="inline-flex items-center gap-1">
                <Link to={`${path}/projects/${p.id}`}><Badge tone="brand">{p.name}</Badge></Link>
                {canWrite && <button type="button" aria-label={`Retirer de ${p.name}`} className="cursor-pointer text-slate-400 hover:text-red-700" onClick={() => link.mutate({ projectId: p.id, add: false })}>×</button>}
              </span>
            ))}
            {!molecule.projects?.length && <span className="text-sm text-slate-500">N'appartient à aucun projet.</span>}
          </div>
          {canWrite && unlinked.length > 0 && (
            <select aria-label="Ajouter à un projet" className="field mt-3" value="" onChange={(e) => link.mutate({ projectId: Number(e.target.value), add: true })}>
              <option value="" disabled>Ajouter à un projet…</option>
              {unlinked.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          <p className="mt-4 text-sm whitespace-pre-wrap">{molecule.notes}</p>
          <h3 className="mt-4 text-xs font-semibold text-slate-500 uppercase">Historique de la structure</h3>
          <ol className="mt-1 space-y-2 text-xs">
            {molecule.revisions?.map((r) => (
              <li key={r.id}><span className="text-slate-500">{formatDateTime(r.created_at)} · {r.created_by} · RDKit {r.rdkit_version}</span><p className="font-mono break-all">{r.canonical_smiles}</p></li>
            ))}
          </ol>
        </Card>
      </div>

      {measuring && (
        <Modal title="Saisir une mesure expérimentale" onClose={() => setMeasuring(false)}>
          <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); addMeasurement.mutate(formValues(e.currentTarget)); }}>
            <div className="col-span-2"><ErrorNotice error={addMeasurement.error} /></div>
            <div className="col-span-2"><Field label="Propriété"><input name="property" required className="field" placeholder="ex. Point de fusion" /></Field></div>
            <Field label="Valeur"><input name="value" type="number" step="any" required className="field" /></Field>
            <Field label="Unité"><input name="unit" required className="field" placeholder="°C" /></Field>
            <Field label="Méthode"><input name="method" required className="field" placeholder="ex. DSC" /></Field>
            <Field label="Date de la mesure"><input name="measured_on" type="date" required className="field" max={new Date().toLocaleDateString('en-CA')} /></Field>
            <div className="col-span-2"><Field label="Conditions"><input name="conditions" className="field" /></Field></div>
            <div className="col-span-2"><Field label="Référence (cahier, analyse, DOI)"><input name="reference" className="field" /></Field></div>
            <button type="submit" disabled={addMeasurement.isPending} className="btn-primary col-span-2">Enregistrer la mesure</button>
          </form>
        </Modal>
      )}
    </>
  );
}
