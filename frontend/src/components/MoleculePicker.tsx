import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useLab } from '../layouts/LabLayout';
import { http } from '../lib/api';
import type { Molecule, Paginated } from '../lib/types';
import { ErrorNotice } from './ui';

interface Props { selected: number[]; onChange: (ids: number[]) => void; max: number; exclude?: number[] }

export default function MoleculePicker({ selected, onChange, max, exclude = [] }: Props) {
  const { lab, api } = useLab();
  const [search, setSearch] = useState('');
  const molecules = useQuery({
    queryKey: ['lab', String(lab.id), 'picker', search],
    queryFn: () => http.get<Paginated<Molecule>>(`${api}/molecules`, { params: { search: search || undefined, per_page: 100, sort: 'name', direction: 'asc' } }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <input aria-label="Rechercher des molécules" className="field" placeholder="Rechercher des molécules…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <ErrorNotice error={molecules.error} />
      <ul className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-slate-200">
        {molecules.data && !molecules.data.data.some((m) => !exclude.includes(m.id)) && <li className="px-3 py-4 text-center text-sm text-slate-500">Aucune molécule à afficher.</li>}
        {molecules.data?.data.filter((m) => !exclude.includes(m.id)).map((m) => {
          const checked = selected.includes(m.id);
          return (
            <li key={m.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-1.5 text-sm hover:bg-slate-50">
                <input type="checkbox" checked={checked} disabled={!checked && selected.length >= max}
                  onChange={() => onChange(checked ? selected.filter((id) => id !== m.id) : [...selected, m.id])} />
                <span className="flex-1 truncate">{m.name}</span>
                <span className="font-mono text-xs text-slate-400">{m.descriptors.molecular_formula}</span>
              </label>
            </li>
          );
        })}
      </ul>
      <p className="mt-1 text-xs text-slate-500">
        {selected.length} sélectionnée(s) sur {max} possibles
        {molecules.data && molecules.data.meta.total > 100 && ' · 100 premières affichées, affinez la recherche'}
        {selected.length > 0 && <button type="button" className="ml-2 cursor-pointer text-brand-700 hover:underline" onClick={() => onChange([])}>Effacer</button>}
      </p>
    </div>
  );
}
