import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useConfirm, useToast } from '../components/feedback';
import Icon from '../components/Icon';
import MoleculePicker from '../components/MoleculePicker';
import { Empty, ErrorNotice, Loading, Modal, PageHeader, Structure, plural } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { get, patch, put, remove } from '../lib/api';
import { STATUS_LABELS } from '../lib/labels';
import type { Project } from '../lib/types';
import { ProjectForm } from './ProjectsPage';

export default function ProjectPage() {
  const { projectId } = useParams();
  const { lab, api, path, canWrite } = useLab();
  const client = useQueryClient();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'edit' | 'add' | null>(null);
  const [adding, setAdding] = useState<number[]>([]);
  const toast = useToast();
  const confirm = useConfirm();
  const url = `${api}/projects/${projectId}`;
  const query = useQuery({ queryKey: ['lab', String(lab.id), 'project', projectId], queryFn: () => get<Project>(url) });
  const refresh = () => client.invalidateQueries({ queryKey: ['lab', String(lab.id)] });
  const done = () => { setDialog(null); setAdding([]); void refresh(); };

  const save = useMutation({ mutationFn: (values: object) => patch(url, values), onSuccess: () => { toast('Projet enregistré.'); done(); } });
  const add = useMutation({ mutationFn: () => Promise.all(adding.map((id) => put(`${url}/molecules/${id}`))), onSuccess: () => { toast(`Ajout au projet : ${plural(adding.length, 'molécule')}.`); done(); } });
  const detach = useMutation({ mutationFn: (id: number) => remove(`${url}/molecules/${id}`), onSuccess: () => { toast('Retirée du projet. Elle reste dans la bibliothèque.'); void refresh(); } });
  const destroy = useMutation({ mutationFn: () => remove(url), onSuccess: () => { toast('Projet archivé.'); navigate(`${path}/projects`); void refresh(); } });

  if (query.isPending) return <Loading />;
  if (query.error) return <ErrorNotice error={query.error} />;
  const project = query.data;
  const molecules = project.molecules ?? [];
  const ids = molecules.slice(0, 10).map((m) => m.id).join(',');

  return (
    <>
      <PageHeader title={project.name} back={{ to: `${path}/projects`, label: 'Projets' }} subtitle={`${STATUS_LABELS[project.status]} · ${plural(molecules.length, 'molécule')}`}
        actions={<>
          {molecules.length >= 2 && <Link to={`${path}/compare?ids=${ids}`} className="btn-secondary">Comparer{molecules.length > 10 ? ' les 10 premières' : ''}</Link>}
          {canWrite && molecules.length >= 1 && <Link to={`${path}/reports?new=${molecules.slice(0, 20).map((m) => m.id).join(',')}&project=${project.id}`} className="btn-secondary">Créer un rapport</Link>}
          {project.permissions?.update && <>
            <button type="button" className="btn-secondary" onClick={() => setDialog('edit')}>Modifier</button>
            <button type="button" className="btn-primary" onClick={() => setDialog('add')}>Ajouter des molécules</button>
          </>}
          {project.permissions?.delete && <button type="button" className="btn-danger" onClick={() => void confirm({ title: 'Archiver le projet', message: 'Archiver ce projet ? Ses molécules restent dans la bibliothèque et le projet pourra être restauré depuis les Archives.', action: 'Archiver le projet', danger: true }).then((ok) => ok && destroy.mutate())}>Archiver</button>}
        </>} />
      <ErrorNotice error={destroy.error ?? detach.error} />
      {project.description && <p className="mb-6 max-w-3xl text-sm whitespace-pre-wrap">{project.description}</p>}
      {!molecules.length && <Empty title="Aucune molécule dans ce projet" icon="library" action={project.permissions?.update && <button type="button" className="btn-primary" onClick={() => setDialog('add')}><Icon name="plus" />Ajouter des molécules</button>} />}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {molecules.map((m) => (
          <article key={m.id} className="card p-3">
            <Link to={`${path}/molecules/${m.id}`}><Structure svg={m.svg} name={m.name} /></Link>
            <div className="mt-2 flex items-center justify-between gap-2 text-sm">
              <Link to={`${path}/molecules/${m.id}`} className="truncate font-medium hover:text-brand-700">{m.name}</Link>
              {project.permissions?.update && <button type="button" className="cursor-pointer text-xs text-slate-400 hover:text-red-700" onClick={() => detach.mutate(m.id)}>Retirer</button>}
            </div>
          </article>
        ))}
      </div>
      {dialog === 'edit' && <Modal title="Modifier le projet" onClose={() => setDialog(null)}><ProjectForm project={project} error={save.error} busy={save.isPending} onSubmit={(v) => save.mutate(v)} /></Modal>}
      {dialog === 'add' && canWrite && (
        <Modal title="Ajouter des molécules" onClose={() => setDialog(null)}>
          <div className="space-y-3">
            <ErrorNotice error={add.error} />
            <MoleculePicker selected={adding} onChange={setAdding} max={50} exclude={molecules.map((m) => m.id)} />
            <button type="button" className="btn-primary w-full" disabled={!adding.length || add.isPending} onClick={() => add.mutate()}>Ajouter au projet</button>
          </div>
        </Modal>
      )}
    </>
  );
}
