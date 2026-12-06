import { DESCRIPTORS, formatDescriptor, similarityColor } from '../lib/chem';
import type { Descriptors, Stereo } from '../lib/types';

export function DescriptorGrid({ values }: { values: Descriptors }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg bg-slate-200 sm:grid-cols-3">
      {DESCRIPTORS.map(({ key, label, unit }) => (
        <div key={key} className={`bg-white px-3 py-2.5 ${key === 'molecular_formula' ? 'col-span-2 sm:col-span-1' : ''}`}>
          <dt className="text-xs text-slate-500">{label}</dt>
          <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
            {formatDescriptor(values, key)}
            {unit && <span className="ml-1 font-sans text-xs font-normal text-slate-500">{unit}</span>}
          </dd>
        </div>
      ))}
      <div className="hidden bg-white sm:block" />
    </dl>
  );
}

export function StereoSummary({ stereo, charge }: { stereo: Stereo; charge: number }) {
  const rows = [
    ['Charge formelle', charge > 0 ? `+${charge}` : String(charge)],
    ['Stéréocentres (non définis)', `${stereo.stereocenters} (${stereo.unspecified_stereocenters})`],
    ['Doubles liaisons stéréogènes (non définies)', `${stereo.stereo_double_bonds} (${stereo.unspecified_stereo_double_bonds})`],
    ['Groupes de stéréochimie étendue', String(stereo.enhanced_stereo_groups)],
  ];
  return (
    <dl className="divide-y divide-slate-100 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-1.5">
          <dt className="text-slate-500">{label}</dt>
          <dd className="font-mono">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SimilarityMatrix({ names, matrix }: { names: string[]; matrix: number[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1 text-sm">
        <thead>
          <tr>
            <th />
            {names.map((name, i) => <th key={i} title={name} className="max-w-28 truncate px-2 text-xs font-medium text-slate-500">{name}</th>)}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, i) => (
            <tr key={i}>
              <th className="max-w-40 truncate pr-3 text-right text-xs font-medium text-slate-600">{names[i]}</th>
              {row.map((score, j) => (
                <td key={j} style={similarityColor(score)} className="min-w-20 rounded-md px-3 py-2 text-center font-mono print:[print-color-adjust:exact]">
                  {score.toFixed(3)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
