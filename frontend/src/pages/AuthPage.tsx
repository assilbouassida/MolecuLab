import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import showcase from '../assets/showcase.json';
import { useAuth } from '../auth';
import Icon, { type IconName } from '../components/Icon';
import Recaptcha from '../components/Recaptcha';
import { ErrorNotice, formValues } from '../components/ui';
import { Logo } from '../layouts/LabLayout';
import { get } from '../lib/api';
import { DESCRIPTORS, formatDescriptor, svgDataUrl } from '../lib/chem';

type Mode = 'login' | 'register';

const CONTENT = {
  login: {
    title: 'Bon retour',
    text: 'Connectez-vous pour retrouver vos laboratoires.',
    submit: 'Se connecter',
    headline: 'Vos molécules vous attendent.',
    pitch: 'Reprenez vos travaux là où vous les avez laissés.',
    molecule: 'Caféine',
  },
  register: {
    title: 'Créer votre compte',
    text: 'Quelques informations suffisent pour commencer.',
    submit: 'Créer le compte',
    headline: 'Ouvrez votre laboratoire.',
    pitch: 'Dessinez, validez et organisez vos structures avec votre équipe.',
    molecule: 'Aspirine',
  },
};

const POINTS = ['Structures validées par RDKit', 'Valeurs calculées et mesurées bien séparées', 'Accès réservé aux membres, selon leur rôle'];

export default function AuthPage({ mode }: { mode: Mode }) {
  const content = CONTENT[mode];
  const { search } = useLocation();
  useEffect(() => { document.title = `${mode === 'register' ? 'Créer un compte' : 'Connexion'} · MolecuLab`; }, [mode]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-2">
      <Aside mode={mode} />

      <div className="bg-lattice flex min-h-screen flex-col">
        <header className="flex items-center justify-between px-6 py-5">
          <Link to="/accueil" aria-label="Retour à l'accueil" className="lg:invisible"><Logo /></Link>
          <Link to="/accueil" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-950"><Icon name="arrowLeft" /> Accueil</Link>
        </header>
        <main className="flex flex-1 items-center justify-center px-4 pt-2 pb-12">
          <div className="card w-full max-w-md !rounded-3xl p-6 sm:p-9">
            <nav aria-label="Accès au compte" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-medium">
              <Tab to={`/login${search}`} active={mode === 'login'}>Connexion</Tab>
              <Tab to={`/register${search}`} active={mode === 'register'}>Créer un compte</Tab>
            </nav>
            <h1 className="mt-7 text-2xl font-semibold text-slate-950">{content.title}</h1>
            <p className="mt-1.5 text-sm text-slate-500">{content.text}</p>
            {/* Keyed so that typed values and errors never carry over from one form to the other. */}
            <AuthForm key={mode} mode={mode} />
          </div>
        </main>
      </div>
    </div>
  );
}

function Aside({ mode }: { mode: Mode }) {
  const content = CONTENT[mode];
  const molecule = showcase.molecules.find((m) => m.name === content.molecule) ?? showcase.molecules[0];
  const shown = DESCRIPTORS.filter((d) => ['molecular_formula', 'molecular_weight', 'logp'].includes(d.key));

  return (
    <aside className="relative hidden overflow-hidden bg-linear-to-br from-brand-600 via-brand-800 to-slate-950 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
      <div className="absolute inset-0 bg-[radial-gradient(rgb(255_255_255/0.14)_1px,transparent_1.5px)] bg-[size:22px_22px]" aria-hidden="true" />
      <div className="absolute -top-32 -right-24 size-96 rounded-full bg-sky-400/30 blur-3xl" aria-hidden="true" />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto px-10 py-5 xl:px-16">
        <Link to="/accueil" aria-label="Retour à l'accueil" className="self-start"><Logo inverted /></Link>
        <div className="my-auto w-full max-w-lg py-6">
          <h2 className="text-3xl leading-tight font-semibold xl:text-4xl">{content.headline}</h2>
          <p className="mt-3 text-brand-100">{content.pitch}</p>

          <figure className="mt-7 overflow-hidden rounded-2xl bg-white text-slate-950 shadow-2xl shadow-slate-950/40">
            <figcaption className="flex items-center justify-between px-5 pt-4 text-sm font-semibold">
              {molecule.name}
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-800">Calculé · RDKit</span>
            </figcaption>
            <img src={svgDataUrl(molecule.svg)} alt={`Structure 2D : ${molecule.name}`} className="h-[clamp(7rem,22vh,13rem)] w-full object-contain px-5 py-2" />
            <dl className="grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 bg-slate-50">
              {shown.map((d) => (
                <div key={d.key} className="px-4 py-3">
                  <dt className="text-xs text-slate-500">{d.label}</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold">{formatDescriptor(molecule.descriptors, d.key)} <span className="font-sans text-xs font-normal text-slate-400">{d.unit}</span></dd>
                </div>
              ))}
            </dl>
          </figure>

          <ul className="mt-7 space-y-2.5 text-sm text-brand-50">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-3">
                <span className="flex size-5 items-center justify-center rounded-full bg-white/15"><Icon name="check" className="size-3" /></span>
                {point}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}

function Tab({ to, active, children }: { to: string; active: boolean; children: ReactNode }) {
  return (
    <Link to={to} aria-current={active ? 'page' : undefined}
      className={`rounded-lg px-3 py-2 text-center transition-colors ${active ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}>
      {children}
    </Link>
  );
}

function AuthForm({ mode }: { mode: Mode }) {
  const { authenticate } = useAuth();
  const registering = mode === 'register';
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  // Without keys on the server the check is off and the form behaves as before.
  const captcha = useQuery({ queryKey: ['captcha'], queryFn: () => get<{ site_key: string | null }>('auth/captcha'), staleTime: Infinity });
  const siteKey = captcha.data?.site_key ?? null;
  const waitingForCaptcha = captcha.isPending || (siteKey !== null && !captchaToken);
  const submit = useMutation({
    mutationFn: (values: object) => authenticate(mode, siteKey ? { ...values, captcha_token: captchaToken } : values),
    onError: () => { setCaptchaToken(null); setCaptchaReset((n) => n + 1); },
  });
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const matches = password === confirmation;
  // Mirrors the server rule; the server remains the one that decides.
  const rules: [string, boolean][] = [
    ['10 caractères au moins', password.length >= 10],
    ['une lettre', /\p{L}/u.test(password)],
    ['un chiffre', /\p{N}/u.test(password)],
  ];
  const type = visible ? 'text' : 'password';

  return (
    <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); submit.mutate(formValues(e.currentTarget)); }}>
      <ErrorNotice error={submit.error} />
      {registering && <Input label="Nom complet" icon="user" name="name" required maxLength={100} autoComplete="name" placeholder="Prénom et nom" />}
      <Input label="Adresse e-mail" icon="mail" name="email" type="email" required autoComplete="email" placeholder="vous@exemple.com" />
      <div>
        <Input label="Mot de passe" icon="lock" name="password" type={type} required autoComplete={registering ? 'new-password' : 'current-password'}
          value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={registering ? 'password-rules' : undefined}
          action={
            <button type="button" aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={visible} onClick={() => setVisible(!visible)}
              className={`absolute inset-y-0 right-0 flex cursor-pointer items-center px-3.5 ${visible ? 'text-brand-600' : 'text-slate-400 hover:text-slate-700'}`}>
              <Icon name="eye" className="size-4.5" />
            </button>
          } />
        {registering && (
          <ul id="password-rules" className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
            {rules.map(([label, met]) => (
              <li key={label} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${met ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                {met ? <Icon name="check" className="size-3" /> : <span className="mx-0.5 size-1.5 rounded-full bg-slate-300" />}
                {label}<span className="sr-only">{met ? ' : respecté' : ' : à compléter'}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {registering && (
        <div>
          <Input label="Confirmer le mot de passe" icon="lock" name="password_confirmation" type={type} required autoComplete="new-password"
            value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
          {confirmation && <p role="status" className={`mt-1.5 text-xs ${matches ? 'text-emerald-700' : 'text-red-700'}`}>{matches ? 'Les mots de passe correspondent.' : 'Les mots de passe ne correspondent pas.'}</p>}
        </div>
      )}
      {!registering && <p className="text-right text-sm"><Link to="/forgot-password" className="font-medium text-brand-700 hover:underline">Mot de passe oublié ?</Link></p>}
      {siteKey && <Recaptcha siteKey={siteKey} onToken={setCaptchaToken} resetKey={captchaReset} />}
      <button type="submit" disabled={submit.isPending || waitingForCaptcha}
        className="btn-primary !mt-6 w-full !rounded-xl bg-linear-to-r from-brand-600 to-brand-500 !py-3 shadow-lg shadow-brand-600/30 hover:brightness-110">
        {submit.isPending ? 'Veuillez patienter…' : CONTENT[mode].submit}
      </button>
    </form>
  );
}

function Input({ label, icon, action, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; icon: IconName; action?: ReactNode }) {
  const id = `auth-${props.name}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
      <div className="group relative">
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 group-focus-within:text-brand-600"><Icon name={icon} className="size-4.5" /></span>
        <input id={id} {...props} className={`field !rounded-xl !bg-slate-50 !py-3 !pl-11 focus:!bg-white ${action ? '!pr-12' : ''}`} />
        {action}
      </div>
    </div>
  );
}
