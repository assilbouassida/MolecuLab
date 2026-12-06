import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../components/feedback';
import { Badge, CardSkeletons, Empty, ErrorNotice, Field, Modal, PageHeader, formValues, plural } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { get, post } from '../lib/api';
import { STATUS_LABELS } from '../lib/labels';
import type { Project, ProjectStatus } from '../lib/types';

export const STATUSES: ProjectStatus[] = ['planning', 'active', 'on_hold', 'completed', 'archived'];

export function useProjects() {
  const { lab, api } = useLab();
  return useQuery({ queryKey: ['lab', String(lab.id), 'projects'], queryFn: () => get<Project[]>(`${api}/projects`) });
}

export function ProjectForm({ project, error, busy, onSubmit }: { project?: Project; error: unknown; busy: boolean; onSubmit: (values: object) => void }) {
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(formValues(e.currentTarget)); }}>
      <ErrorNotice error={error} />
      <Field label="Nom"><input name="name" required maxLength={150} defaultValue={project?.name} className="field" /></Field>
      <Field label="Description"><textarea name="description" rows={4} maxLength={5000} defaultValue={project?.description ?? ''} className="field" /></Field>
      <Field label="Statut">
        <select name="status" defaultValue={project?.status ?? 'planning'} className="field">
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
      </Field>
      <button type="submit" disabled={busy} className="btn-primary w-full">Enregistrer le projet</button>
    </form>
  );
}

export default function ProjectsPage() {
  const { lab, api, path, canWrite } = useLab();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [status, setStatus] = useState<ProjectStatus | ''>('');
  const toast = useToast();
  const projects = useProjects();
  const create = useMutation({
    mutationFn: (values: object) => post<Project>(`${api}/projects`, values),
    onSuccess: (project) => { toast('Projet créé.'); void client.invalidateQueries({ queryKey: ['lab', String(lab.id)] }); navigate(`${path}/projects/${project.id}`); },
  });

  return (
    <>
      <PageHeader title="Projets de recherche" actions={canWrite && <button type="button" className="btn-primary" onClick={() => setCreating(true)}>Nouveau projet</button>} />
      <ErrorNotice error={projects.error} />
      {projects.isPending && <CardSkeletons count={3} />}
      {!!projects.data?.length && (
        <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filtrer par statut">
          {(['', ...STATUSES] as const).map((s) => (
            <button key={s || 'all'} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium ${status === s ? 'border-brand-700 bg-brand-700 text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-brand-600'}`}>
              {s ? STATUS_LABELS[s] : 'Tous'} {s ? projects.data.filter((p) => p.status === s).length : projects.data.length}
            </button>
          ))}
        </div>
      )}
      {projects.data?.length === 0 && <Empty title="Aucun projet" icon="projects" action={canWrite && <button type="button" className="btn-primary" onClick={() => setCreating(true)}>Créer un projet</button>}>Les projets regroupent les molécules d'un axe de recherche.</Empty>}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects.data?.filter((p) => !status || p.status === status).map((p) => (
          <Link key={p.id} to={`${path}/projects/${p.id}`} className="card flex flex-col p-5 hover:border-brand-600">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold text-slate-900">{p.name}</h2>
              <Badge tone={p.status === 'active' ? 'brand' : p.status === 'on_hold' ? 'amber' : 'slate'}>{STATUS_LABELS[p.status]}</Badge>
            </div>
            <p className="mt-2 line-clamp-3 flex-1 text-sm text-slate-500">{p.description || 'Aucune description'}</p>
            <p className="mt-4 text-xs text-slate-500">{plural(p.molecules_count, 'molécule')} · {p.created_by?.name}</p>
          </Link>
        ))}
      </div>
      {creating && <Modal title="Nouveau projet" onClose={() => setCreating(false)}><ProjectForm error={create.error} busy={create.isPending} onSubmit={(v) => create.mutate(v)} /></Modal>}
    </>
  );
}
