import { Link } from 'react-router-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { errorMessages } from '../lib/api';
import { svgDataUrl } from '../lib/chem';
import Icon, { type IconName } from './Icon';

export function PageHeader({ title, subtitle, actions, back }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { to: string; label: string } }) {
  useEffect(() => {
    if (typeof title === 'string') document.title = `${title} · MolecuLab`;
  }, [title]);
  return (
    <header className="mb-8">
      {back && (
        <Link to={back.to} className="no-print mb-2 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-brand-700">
          <Icon name="arrowLeft" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight font-semibold break-words text-slate-950">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[0.95rem] text-slate-500">{subtitle}</p>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function Card({ title, aside, children, className = '' }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
          <h2 className="text-[0.95rem] font-semibold text-slate-950">{title}</h2>
          {aside}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const tones = {
  slate: 'bg-slate-100 text-slate-700',
  brand: 'bg-brand-50 text-brand-800 ring-1 ring-brand-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-1 ring-amber-600/20',
  violet: 'bg-orange-50 text-orange-800 ring-1 ring-orange-600/20',
  purple: 'bg-violet-50 text-violet-800 ring-1 ring-violet-600/20',
};

export function Badge({ children, tone = 'slate' }: { children: ReactNode; tone?: keyof typeof tones }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export const CalculatedBadge = ({ software }: { software?: string }) => <Badge tone="brand">Calculé{software ? ` · ${software}` : ''}</Badge>;
export const ExperimentalBadge = () => <Badge tone="violet">Expérimental</Badge>;
export const PredictionBadge = () => <Badge tone="purple">Prédiction ML</Badge>;

export function ErrorNotice({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      {errorMessages(error).map((message, i) => <p key={i}>{message}</p>)}
    </div>
  );
}

export function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}

export const Loading = ({ label = 'Chargement…' }: { label?: string }) => (
  <div role="status" className="flex items-center justify-center gap-3 py-12 text-sm text-slate-500">
    <span className="size-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-700" />
    {label}
  </div>
);

export function Empty({ title, icon = 'flask', action, children }: { title: string; icon?: IconName; action?: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-16 text-center">
      <span className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-700"><Icon name={icon} className="size-6" /></span>
      <p className="font-medium text-slate-800">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-md text-sm text-slate-500">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function CardSkeletons({ count = 6 }: { count?: number }) {
  return (
    <div role="status" aria-label="Chargement" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card animate-pulse p-4">
          <div className="h-32 rounded-lg bg-slate-100" />
          <div className="mt-4 h-3 w-1/2 rounded bg-slate-200" />
          <div className="mt-2 h-3 w-3/4 rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" aria-label={`Copier : ${label}`} title={`Copier : ${label}`}
      className="no-print inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-slate-500 hover:bg-slate-100 hover:text-brand-700"
      onClick={() => void navigator.clipboard.writeText(value).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); })}>
      <Icon name={copied ? 'check' : 'copy'} className="size-3.5" /> {copied ? 'Copié' : 'Copier'}
    </button>
  );
}

export const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

export function Structure({ svg, name, className = 'h-40' }: { svg: string; name: string; className?: string }) {
  return <img src={svgDataUrl(svg)} alt={`Structure 2D : ${name}`} className={`w-full object-contain ${className}`} />;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} onMouseDown={(e) => e.target === ref.current && onClose()} className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl p-0 shadow-2xl backdrop:bg-slate-900/50 backdrop:backdrop-blur-xs">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Fermer" className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Icon name="close" /></button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export function formValues(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(new FormData(form)) as Record<string, string>;
}
