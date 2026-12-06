import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { useToast } from '../components/feedback';
import { Badge, Card, ErrorNotice, Field, Loading, formValues } from '../components/ui';
import { Logo } from '../layouts/LabLayout';
import { csrf, get, http, post, put } from '../lib/api';
import { ROLE_LABELS } from '../lib/labels';
import type { Role, User } from '../lib/types';

/** Only in-app paths are accepted, so a crafted link cannot send someone to another site after signing in. */
export const safeNext = (value: string | null) => (value && value.startsWith('/') && !value.startsWith('//') ? value : null);

function Shell({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · MolecuLab`; }, [title]);
  return (
    <div className="bg-lattice flex min-h-screen flex-col items-center px-4 py-10">
      <Link to="/accueil" aria-label="Page d'accueil"><Logo /></Link>
      <main className="card mt-10 w-full max-w-md !rounded-3xl p-6 sm:p-9">
        <h1 className="text-2xl font-semibold text-slate-950">{title}</h1>
        <div className="mt-4 space-y-4 text-sm text-slate-600">{children}</div>
      </main>
    </div>
  );
}

export function ForgotPasswordPage() {
  const send = useMutation({ mutationFn: async (values: object) => { await csrf(); await http.post('auth/forgot-password', values); } });
  return (
    <Shell title="Mot de passe oublié">
      {send.isSuccess ? (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-800">Si un compte existe pour cette adresse, un e-mail vient d'être envoyé. Le lien est valable 60 minutes.</p>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); send.mutate(formValues(e.currentTarget)); }}>
          <p>Indiquez l'adresse de votre compte : nous vous enverrons un lien pour choisir un nouveau mot de passe.</p>
          <ErrorNotice error={send.error} />
          <Field label="Adresse e-mail"><input name="email" type="email" required autoComplete="email" className="field" /></Field>
          <button type="submit" disabled={send.isPending} className="btn-primary w-full">{send.isPending ? 'Envoi…' : 'Envoyer le lien'}</button>
        </form>
      )}
      <Link to="/login" className="block text-center font-medium text-brand-700 hover:underline">Retour à la connexion</Link>
    </Shell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const email = params.get('email') ?? '';
  const reset = useMutation({ mutationFn: async (values: object) => { await csrf(); await http.post('auth/reset-password', { ...values, token, email }); } });
  return (
    <Shell title="Nouveau mot de passe">
      {!token || !email ? <p className="rounded-lg bg-red-50 p-3 text-red-800">Ce lien est incomplet. <Link to="/forgot-password" className="underline">Demandez-en un nouveau.</Link></p>
        : reset.isSuccess ? (
          <>
            <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-800">Mot de passe modifié. Vous pouvez vous connecter.</p>
            <Link to="/login" className="btn-primary w-full">Se connecter</Link>
          </>
        ) : (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); reset.mutate(formValues(e.currentTarget)); }}>
            <p>Compte : <strong>{email}</strong></p>
            <ErrorNotice error={reset.error} />
            <Field label="Nouveau mot de passe" hint="10 caractères au moins, avec une lettre et un chiffre."><input name="password" type="password" required autoComplete="new-password" className="field" /></Field>
            <Field label="Confirmer le mot de passe"><input name="password_confirmation" type="password" required autoComplete="new-password" className="field" /></Field>
            <button type="submit" disabled={reset.isPending} className="btn-primary w-full">Enregistrer</button>
          </form>
        )}
    </Shell>
  );
}

export function VerifyEmailPage() {
  const { id, hash } = useParams();
  const { search } = useLocation();
  const { user } = useAuth();
  const client = useQueryClient();
  const started = useRef(false);
  const verify = useMutation({
    mutationFn: () => http.post(`auth/email/verify/${id}/${hash}${search}`),
    onSuccess: () => client.setQueryData<User | null>(['user'], (u) => (u ? { ...u, email_verified: true } : u)),
  });
  useEffect(() => {
    if (user && !started.current) { started.current = true; verify.mutate(); }
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Shell title="Confirmation de l'adresse e-mail">
      {!user ? (
        <>
          <p>Connectez-vous avec le compte concerné pour terminer la confirmation.</p>
          <Link to={`/login?next=${encodeURIComponent(`/verify-email/${id}/${hash}${search}`)}`} className="btn-primary w-full">Se connecter</Link>
        </>
      ) : verify.isPending || verify.isIdle ? <Loading label="Confirmation…" />
        : verify.isSuccess ? (
          <>
            <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-800">Votre adresse e-mail est confirmée.</p>
            <Link to="/" className="btn-primary w-full">Continuer</Link>
          </>
        ) : (
          <>
            <ErrorNotice error={verify.error} />
            <p>Le lien est peut-être expiré. Vous pouvez en demander un nouveau depuis la bannière en haut de la page d'accueil.</p>
            <Link to="/" className="btn-secondary w-full">Retour</Link>
          </>
        )}
    </Shell>
  );
}

interface InvitationOffer { laboratory: string; role: Role; email: string; invited_by: string | null; expires_at: string }

export function InvitationPage() {
  const { token } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const offer = useQuery({ queryKey: ['invitation', token], queryFn: () => get<InvitationOffer>(`invitations/${token}`) });
  const accept = useMutation({
    mutationFn: () => post<{ laboratory_id: number }>(`invitations/${token}/accept`),
    onSuccess: (data) => {
      toast('Invitation acceptée.');
      client.setQueryData<User | null>(['user'], (u) => (u ? { ...u, email_verified: true } : u));
      void client.invalidateQueries({ queryKey: ['labs'] });
      navigate(`/labs/${data?.laboratory_id}`);
    },
  });
  const next = encodeURIComponent(`/invitation/${token}`);

  return (
    <Shell title="Invitation">
      {offer.isPending && <Loading />}
      <ErrorNotice error={offer.error} />
      {offer.data && (
        <>
          <p>
            {offer.data.invited_by ? <strong>{offer.data.invited_by}</strong> : 'Un administrateur'} vous invite à rejoindre le laboratoire{' '}
            <strong>« {offer.data.laboratory} »</strong> avec le rôle <Badge tone="brand">{ROLE_LABELS[offer.data.role]}</Badge>.
          </p>
          <p>Cette invitation est réservée à <strong>{offer.data.email}</strong>.</p>
          {!user ? (
            <div className="grid grid-cols-2 gap-2">
              <Link to={`/login?next=${next}`} className="btn-primary">Se connecter</Link>
              <Link to={`/register?next=${next}`} className="btn-secondary">Créer un compte</Link>
            </div>
          ) : user.email.toLowerCase() !== offer.data.email.toLowerCase() ? (
            <p className="rounded-lg bg-amber-50 p-3 text-amber-900">Vous êtes connecté avec <strong>{user.email}</strong>. Déconnectez-vous puis utilisez le compte <strong>{offer.data.email}</strong>.</p>
          ) : (
            <>
              <ErrorNotice error={accept.error} />
              <button type="button" className="btn-primary w-full" disabled={accept.isPending} onClick={() => accept.mutate()}>Accepter l'invitation</button>
            </>
          )}
        </>
      )}
    </Shell>
  );
}

export function ProfilePage() {
  const { user } = useAuth();
  const client = useQueryClient();
  const toast = useToast();
  const profile = useMutation({
    mutationFn: (values: object) => http.patch<{ data: User }>('auth/profile', values).then((r) => r.data.data),
    onSuccess: (updated) => { client.setQueryData(['user'], updated); toast('Profil mis à jour.'); },
  });
  const password = useMutation({
    mutationFn: (values: object) => put('auth/password', values),
    onSuccess: () => toast('Mot de passe modifié.'),
  });
  if (!user) return null;
  return (
    <div className="bg-lattice min-h-screen">
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <Link to="/" aria-label="Retour aux laboratoires"><Logo /></Link>
        <Link to="/" className="text-sm font-medium text-brand-700 hover:underline">← Mes laboratoires</Link>
      </div>
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        <h1 className="text-2xl font-semibold text-slate-950">Mon profil</h1>
        <Card title="Informations">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); profile.mutate(formValues(e.currentTarget)); }}>
            <ErrorNotice error={profile.error} />
            <Field label="Nom"><input name="name" required maxLength={100} defaultValue={user.name} className="field" /></Field>
            <Field label="Adresse e-mail" hint={user.email_verified ? 'Adresse confirmée.' : 'Adresse non confirmée.'}><input name="email" type="email" required defaultValue={user.email} className="field" /></Field>
            <Field label="Mot de passe actuel" hint="Nécessaire seulement si vous changez l'adresse e-mail."><input name="current_password" type="password" autoComplete="current-password" className="field" /></Field>
            <button type="submit" className="btn-primary" disabled={profile.isPending}>Enregistrer</button>
          </form>
        </Card>
        <Card title="Mot de passe">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; password.mutate(formValues(form), { onSuccess: () => form.reset() }); }}>
            <ErrorNotice error={password.error} />
            <Field label="Mot de passe actuel"><input name="current_password" type="password" required autoComplete="current-password" className="field" /></Field>
            <Field label="Nouveau mot de passe" hint="10 caractères au moins, avec une lettre et un chiffre."><input name="password" type="password" required autoComplete="new-password" className="field" /></Field>
            <Field label="Confirmer le nouveau mot de passe"><input name="password_confirmation" type="password" required autoComplete="new-password" className="field" /></Field>
            <button type="submit" className="btn-primary" disabled={password.isPending}>Changer le mot de passe</button>
          </form>
        </Card>
      </main>
    </div>
  );
}

/** Shown on every signed-in page while the address is unconfirmed. */
export function VerificationBanner() {
  const { user } = useAuth();
  const toast = useToast();
  const resend = useMutation({ mutationFn: () => http.post('auth/email/verification-notification'), onSuccess: () => toast('E-mail de confirmation envoyé.') });
  if (!user || user.email_verified) return null;
  return (
    <div role="status" className="no-print flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-amber-50 px-4 py-2 text-sm text-amber-900">
      <span>Confirmez votre adresse e-mail (<strong>{user.email}</strong>) grâce au lien que nous vous avons envoyé.</span>
      <button type="button" disabled={resend.isPending || resend.isSuccess} onClick={() => resend.mutate()} className="cursor-pointer font-medium underline disabled:no-underline disabled:opacity-60">
        {resend.isSuccess ? 'E-mail envoyé' : 'Renvoyer le lien'}
      </button>
    </div>
  );
}
