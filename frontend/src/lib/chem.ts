import type { Descriptors } from './types';

export type NumericDescriptor = Exclude<keyof Descriptors, 'molecular_formula'>;

export const DESCRIPTORS: { key: keyof Descriptors; label: string; unit?: string; digits?: number }[] = [
  { key: 'molecular_formula', label: 'Formule brute' },
  { key: 'molecular_weight', label: 'Masse molaire', unit: 'g/mol', digits: 2 },
  { key: 'exact_molecular_weight', label: 'Masse exacte', unit: 'Da', digits: 5 },
  { key: 'logp', label: 'LogP (Crippen)', digits: 2 },
  { key: 'tpsa', label: 'TPSA', unit: 'Å²', digits: 2 },
  { key: 'h_bond_donors', label: 'Donneurs de liaisons H', digits: 0 },
  { key: 'h_bond_acceptors', label: 'Accepteurs de liaisons H', digits: 0 },
  { key: 'rotatable_bonds', label: 'Liaisons rotatives', digits: 0 },
  { key: 'heavy_atom_count', label: 'Atomes lourds', digits: 0 },
  { key: 'ring_count', label: 'Cycles', digits: 0 },
  { key: 'fraction_csp3', label: 'Fraction de carbones sp³', digits: 3 },
];

export function formatDescriptor(values: Descriptors, key: keyof Descriptors): string {
  const value = values[key];
  if (typeof value === 'string') return value;
  return value.toFixed(DESCRIPTORS.find((d) => d.key === key)?.digits ?? 2);
}

/** RDKit SVG is shown through an <img>, so nothing inside it can ever execute. */
export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Background shade for a Tanimoto coefficient between 0 and 1. */
export function similarityColor(score: number): { backgroundColor: string; color: string } {
  const s = Math.min(1, Math.max(0, score));
  return { backgroundColor: `rgba(44, 82, 221, ${0.06 + s * 0.94})`, color: s > 0.5 ? '#fff' : '#0f172a' };
}

// The interface is in French, so dates are too, whatever the browser's language.
export const formatDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'medium' });
export const formatDateTime = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  if (minutes < 1440) return `il y a ${Math.floor(minutes / 60)} h`;
  if (minutes < 10_080) return `il y a ${Math.floor(minutes / 1440)} j`;
  return formatDate(iso);
}

/** True when a molfile (V2000 or V3000) holds no atoms, i.e. the canvas is blank. */
export function isEmptyMolfile(molfile: string): boolean {
  if (molfile.includes('V3000')) return /M {2}V30 COUNTS 0 /.test(molfile);
  return (molfile.split('\n')[3] ?? '').slice(0, 3).trim() === '0';
}
