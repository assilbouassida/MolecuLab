import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useConfirm, useToast } from '../components/feedback';
import { Badge, Card, ErrorNotice, Field, Loading, PageHeader, formValues } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { get, patch, post, remove } from '../lib/api';
import { ROLE_LABELS } from '../lib/labels';
import type { Invitation, Member, Role } from '../lib/types';

const ROLES: Role[] = ['owner', 'admin', 'researcher', 'viewer'];
const ROLE_HELP: Record<Role, string> = {
  owner: 'Contrôle total : administrateurs, propriétaires et suppression du laboratoire.',
  admin: 'Gère les chercheurs, les lecteurs et les réglages ; peut archiver tout enregistrement.',
  researcher: 'Crée des molécules, des mesures, des projets et des rapports.',
  viewer: 'Consulte, compare et exporte, sans rien modifier.',
};

export default function MembersPage() {
  const { lab, api, canAdmin } = useLab();
  const { user } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();
  const members = useQuery({ queryKey: ['lab', String(lab.id), 'members'], queryFn: () => get<Member[]>(`${api}/members`) });
  const refresh = () => client.invalidateQueries();
  const invitations = useQuery({ queryKey: ['lab', String(lab.id), 'invitations'], queryFn: () => get<Invitation[]>(`${api}/invitations`), enabled: canAdmin });
  const sendInvitation = useMutation({
    mutationFn: ({ values }: { values: object; form: HTMLFormElement }) => post(`${api}/invitations`, values),
    onSuccess: (_, { form }) => { form.reset(); toast('Invitation envoyée.'); void refresh(); },
  });
  const cancelInvitation = useMutation({ mutationFn: (id: number) => remove(`${api}/invitations/${id}`), onSuccess: () => { toast('Invitation annulée.'); void refresh(); } });

  const invite = useMutation({
    mutationFn: ({ values }: { values: object; form: HTMLFormElement }) => post(`${api}/members`, values),
    onSuccess: (_, { form }) => { form.reset(); toast('Membre ajouté.'); void refresh(); },
  });
  const change = useMutation({ mutationFn: ({ id, role }: { id: number; role: string }) => patch(`${api}/members/${id}`, { role }), onSuccess: () => { toast('Rôle mis à jour.'); void refresh(); } });
  const kick = useMutation({
    mutationFn: (member: Member) => remove(`${api}/members/${member.id}`),
    onSuccess: (_, member) => { toast(member.user.id === user?.id ? 'Vous avez quitté le laboratoire.' : `${member.user.name} ne fait plus partie du laboratoire.`); if (member.user.id === user?.id) navigate('/'); void refresh(); },
  });
  const update = useMutation({ mutationFn: (values: object) => patch(api, values), onSuccess: () => { toast('Réglages enregistrés.'); void refresh(); } });
  const destroy = useMutation({ mutationFn: (values: object) => remove(api, values), onSuccess: () => { toast('Laboratoire archivé. Vous pouvez le restaurer depuis la page Vos laboratoires.'); navigate('/'); void refresh(); } });

  const assignable = lab.role === 'owner' ? ROLES : ROLES.slice(2);
  const manageable = (role: Role) => canAdmin && assignable.includes(role);
  const soleOwner = (m: Member) => m.role === 'owner' && members.data?.filter((x) => x.role === 'owner').length === 1;

  async function removeMember(member: Member) {
    const self = member.user.id === user?.id;
    const ok = await confirm({
      title: self ? 'Quitter le laboratoire' : 'Retirer le membre',
      message: self ? "Vous n'aurez plus accès à ce laboratoire." : `${member.user.name} n'aura plus accès. Les enregistrements créés sont conservés.`,
      action: self ? 'Quitter' : 'Retirer', danger: true,
    });
    if (ok) kick.mutate(member);
  }

  return (
    <>
      <PageHeader title="Laboratoire" subtitle="Membres, rôles et réglages." />
      <div className="space-y-6">
        <Card title="Membres">
          <div className="space-y-3">
            <ErrorNotice error={members.error ?? change.error ?? kick.error} />
            {members.isPending && <Loading />}
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead><tr><th>Nom</th><th>Adresse e-mail</th><th>Rôle</th><th /></tr></thead>
                <tbody>
                  {members.data?.map((m) => (
                    <tr key={m.id}>
                      <td className="font-medium">{m.user.name}</td><td>{m.user.email}</td>
                      <td>{manageable(m.role) && !soleOwner(m) ? (
                        <select aria-label={`Rôle de ${m.user.name}`} className="field !w-44" value={m.role} onChange={(e) => change.mutate({ id: m.id, role: e.target.value })}>
                          {assignable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>) : <Badge>{ROLE_LABELS[m.role]}</Badge>}</td>
                      <td className="text-right">{soleOwner(m) ? <span className="text-xs text-slate-400">Seul propriétaire</span> : (manageable(m.role) || m.user.id === user?.id) && (
                        <button type="button" className="cursor-pointer text-sm text-red-700 hover:underline" onClick={() => void removeMember(m)}>
                          {m.user.id === user?.id ? 'Quitter' : 'Retirer'}
                        </button>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ROLES.map((r) => (
            <div key={r} className={`card p-3.5 ${r === lab.role ? '!border-brand-600' : ''}`}>
              <p className="flex items-center justify-between text-sm font-semibold">{ROLE_LABELS[r]}{r === lab.role && <Badge tone="brand">Vous</Badge>}</p>
              <p className="mt-1 text-xs text-slate-500">{ROLE_HELP[r]}</p>
            </div>
          ))}
        </div>
        {canAdmin && <>
          <Card title="Ajouter un membre">
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); invite.mutate({ values: formValues(e.currentTarget), form: e.currentTarget }); }}>
              <div className="min-w-64 flex-1"><Field label="E-mail d'un utilisateur inscrit"><input name="email" type="email" required className="field" /></Field></div>
              <Field label="Rôle"><select name="role" defaultValue="researcher" className="field">{assignable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></Field>
              <button type="submit" className="btn-primary" disabled={invite.isPending}>Ajouter</button>
              <div className="w-full"><ErrorNotice error={invite.error} /></div>
            </form>
          </Card>
          <Card title="Inviter par e-mail">
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); sendInvitation.mutate({ values: formValues(e.currentTarget), form: e.currentTarget }); }}>
              <p className="w-full text-sm text-slate-600">La personne reçoit un lien valable 7 jours. Elle pourra créer son compte ou se connecter, puis rejoindre le laboratoire.</p>
              <div className="min-w-64 flex-1"><Field label="Adresse e-mail"><input name="email" type="email" required className="field" /></Field></div>
              <Field label="Rôle"><select name="role" defaultValue="researcher" className="field">{assignable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></Field>
              <button type="submit" className="btn-primary" disabled={sendInvitation.isPending}>Envoyer l'invitation</button>
              <div className="w-full"><ErrorNotice error={sendInvitation.error ?? cancelInvitation.error ?? invitations.error} /></div>
            </form>
            {invitations.data && invitations.data.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="data-table">
                  <caption className="mb-1 text-left text-sm font-medium text-slate-700">Invitations en attente</caption>
                  <thead><tr><th>Adresse e-mail</th><th>Rôle</th><th>Expire le</th><th /></tr></thead>
                  <tbody>
                    {invitations.data.map((i) => (
                      <tr key={i.id}>
                        <td>{i.email}</td><td><Badge>{ROLE_LABELS[i.role]}</Badge></td>
                        <td>{new Date(i.expires_at).toLocaleDateString('fr-FR')}</td>
                        <td className="text-right"><button type="button" className="cursor-pointer text-sm text-red-700 hover:underline" onClick={() => cancelInvitation.mutate(i.id)}>Annuler</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title="Réglages">
            <form key={lab.name} className="max-w-xl space-y-3" onSubmit={(e) => { e.preventDefault(); update.mutate(formValues(e.currentTarget)); }}>
              <ErrorNotice error={update.error} />
              <Field label="Nom"><input name="name" required defaultValue={lab.name} className="field" /></Field>
              <Field label="Description"><textarea name="description" rows={3} defaultValue={lab.description ?? ''} className="field" /></Field>
              <button type="submit" className="btn-primary" disabled={update.isPending}>Enregistrer les réglages</button>
            </form>
          </Card>
        </>}
        {lab.role === 'owner' && (
          <Card title="Archiver le laboratoire" className="!border-red-200">
            <form className="flex max-w-xl flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); destroy.mutate(formValues(e.currentTarget)); }}>
              <p className="w-full text-sm text-slate-600">Le laboratoire disparaît pour tous ses membres, avec ses molécules, projets, mesures et rapports. Rien n'est détruit : vous pourrez le restaurer depuis la page « Vos laboratoires ».</p>
              <div className="min-w-64 flex-1"><Field label={`Saisissez « ${lab.name} » pour confirmer`}><input name="confirm_name" required autoComplete="off" className="field" /></Field></div>
              <button type="submit" className="btn-danger" disabled={destroy.isPending}>Archiver le laboratoire</button>
              <div className="w-full"><ErrorNotice error={destroy.error} /></div>
            </form>
          </Card>
        )}
      </div>
    </>
  );
}
