import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useToast } from '../components/feedback';
import MoleculePicker from '../components/MoleculePicker';
import { Empty, ErrorNotice, Field, Loading, Modal, PageHeader, formValues } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { get, post } from '../lib/api';
import { formatDate } from '../lib/chem';
import type { Report, ReportSummary } from '../lib/types';
import { useProjects } from './ProjectsPage';

export default function ReportsPage() {
  const { lab, api, path, canWrite } = useLab();
  const [params, setParams] = useSearchParams();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const preset = (params.get('new') ?? '').split(',').map(Number).filter(Boolean);
  const [open, setOpen] = useState(preset.length > 0);
  const [ids, setIds] = useState(preset);
  const reports = useQuery({ queryKey: ['lab', String(lab.id), 'reports'], queryFn: () => get<ReportSummary[]>(`${api}/reports`) });
  const projects = useProjects();
  const create = useMutation({
    mutationFn: (values: Record<string, string>) => post<Report>(`${api}/reports`, { ...values, project_id: values.project_id || null, molecule_ids: ids }),
    onSuccess: (report) => { toast('Rapport généré.'); void client.invalidateQueries({ queryKey: ['lab', String(lab.id)] }); navigate(`${path}/reports/${report.id}`); },
  });
  const close = () => { setOpen(false); if (params.has('new')) setParams({}, { replace: true }); };

  return (
    <>
      <PageHeader title="Rapports scientifiques" subtitle="Un rapport fige les données de ses molécules au moment de sa création."
        actions={canWrite && <button type="button" className="btn-primary" onClick={() => setOpen(true)}>Nouveau rapport</button>} />
      <ErrorNotice error={reports.error} />
      {reports.isPending && <Loading />}
      {reports.data?.length === 0 && <Empty title="Aucun rapport" icon="reports" action={canWrite && <button type="button" className="btn-primary" onClick={() => setOpen(true)}>Rédiger le premier rapport</button>}>Un rapport réunit structures, descripteurs, mesures et similarité dans un document imprimable.</Empty>}
      {!!reports.data?.length && (
        <div className="card overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Titre</th><th>Projet</th><th>Molécules</th><th>Auteur</th><th>Créé le</th></tr></thead>
            <tbody>
              {reports.data.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td><Link to={`${path}/reports/${r.id}`} className="font-medium text-brand-700 hover:underline">{r.title}</Link></td>
                  <td>{r.project?.name ?? '—'}</td><td>{r.molecules_count}</td><td>{r.created_by?.name}</td><td>{formatDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && canWrite && (
        <Modal title="Nouveau rapport" onClose={close}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); create.mutate(formValues(e.currentTarget)); }}>
            <ErrorNotice error={create.error} />
            <Field label="Titre"><input name="title" required maxLength={200} className="field" /></Field>
            <Field label="Projet">
              <select name="project_id" key={projects.data ? 'ready' : 'loading'} defaultValue={params.get('project') ?? ''} className="field">
                <option value="">Aucun</option>
                {projects.data?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </Field>
            <Field label="Objectif"><textarea name="objective" rows={2} maxLength={5000} className="field" /></Field>
            <Field label="Observations et conclusions"><textarea name="conclusions" rows={3} maxLength={10000} className="field" /></Field>
            <MoleculePicker selected={ids} onChange={setIds} max={20} />
            <button type="submit" disabled={!ids.length || create.isPending} className="btn-primary w-full">{create.isPending ? 'Génération…' : 'Générer le rapport'}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
