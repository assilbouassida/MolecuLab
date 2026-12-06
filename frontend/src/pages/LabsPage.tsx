import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useToast } from '../components/feedback';
import { Badge, CardSkeletons, Empty, ErrorNotice, Field, Modal, PageHeader, formValues, plural } from '../components/ui';
import { Logo, initials } from '../layouts/LabLayout';
import { get, post } from '../lib/api';
import { ROLE_LABELS } from '../lib/labels';
import type { Laboratory } from '../lib/types';

export default function LabsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [creating, setCreating] = useState(false);
  const toast = useToast();
  const labs = useQuery({ queryKey: ['labs'], queryFn: () => get<Laboratory[]>('labs') });
  const archived = useQuery({ queryKey: ['labs', 'archived'], queryFn: () => get<{ id: number; name: string; archived_at: string }[]>('labs/archived') });
  const restoreLab = useMutation({
    mutationFn: (id: number) => post<Laboratory>(`labs/${id}/restore`),
    onSuccess: (lab) => { toast('Laboratoire restauré.'); void client.invalidateQueries({ queryKey: ['labs'] }); navigate(`/labs/${lab.id}`); },
  });
  const create = useMutation({
    mutationFn: (values: object) => post<Laboratory>('labs', values),
    onSuccess: (lab) => { toast('Laboratoire créé.'); void client.invalidateQueries({ queryKey: ['labs'] }); navigate(`/labs/${lab.id}`); },
  });

  return (
    <div className="bg-lattice min-h-screen">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <Link to="/accueil" aria-label="Page d'accueil"><Logo /></Link>
        <div className="flex items-center gap-4 text-sm">
          <Link to="/profil" className="hidden text-slate-600 hover:text-brand-700 hover:underline sm:inline">{user?.name} · Mon profil</Link>
          <button type="button" onClick={() => void logout()} className="cursor-pointer font-medium text-brand-700 hover:underline">Se déconnecter</button>
        </div>
      </div>
      <main className="mx-auto max-w-5xl px-4 py-16">
        <PageHeader title="Vos laboratoires" subtitle="Chaque laboratoire possède sa bibliothèque, ses projets, ses rapports et ses membres."
          actions={<button type="button" className="btn-primary" onClick={() => setCreating(true)}>Nouveau laboratoire</button>} />
        <ErrorNotice error={labs.error} />
        {labs.isPending && <CardSkeletons count={3} />}
        {labs.data?.length === 0 && <Empty title="Aucun laboratoire">Créez-en un, ou demandez à un administrateur d'ajouter <strong>{user?.email}</strong>.</Empty>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {labs.data?.map((lab) => (
            <Link key={lab.id} to={`/labs/${lab.id}`} className="card flex flex-col border-t-4 !border-t-brand-500 p-5 transition hover:-translate-y-1">
              <div className="flex items-start justify-between gap-2">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-brand-500 to-brand-700 text-sm font-semibold text-white">{initials(lab.name)}</span>
                <h2 className="flex-1 font-semibold text-slate-900">{lab.name}</h2>
                <Badge>{ROLE_LABELS[lab.role]}</Badge>
              </div>
              <p className="mt-2 line-clamp-2 flex-1 text-sm text-slate-500">{lab.description || 'Aucune description'}</p>
              <p className="mt-4 text-xs text-slate-500">{plural(lab.molecules_count, 'molécule')} · {plural(lab.projects_count, 'projet')} · {plural(lab.members_count, 'membre')}</p>
            </Link>
          ))}
        </div>
        {archived.data && archived.data.length > 0 && (
          <section className="mt-12" aria-labelledby="archived-labs">
            <h2 id="archived-labs" className="text-sm font-semibold text-slate-700">Laboratoires archivés</h2>
            <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {archived.data.map((lab) => (
                <li key={lab.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span>{lab.name}</span>
                  <button type="button" className="cursor-pointer font-medium text-brand-700 hover:underline" disabled={restoreLab.isPending} onClick={() => restoreLab.mutate(lab.id)}>Restaurer</button>
                </li>
              ))}
            </ul>
            <ErrorNotice error={restoreLab.error} />
          </section>
        )}
      </main>
      {creating && (
        <Modal title="Nouveau laboratoire" onClose={() => setCreating(false)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); create.mutate(formValues(e.currentTarget)); }}>
            <ErrorNotice error={create.error} />
            <Field label="Nom"><input name="name" required maxLength={120} className="field" /></Field>
            <Field label="Description"><textarea name="description" rows={3} maxLength={2000} className="field" /></Field>
            <button type="submit" disabled={create.isPending} className="btn-primary w-full">Créer le laboratoire</button>
          </form>
        </Modal>
      )}
    </div>
  );
}
