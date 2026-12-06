import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Ketcher } from 'ketcher-core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { DescriptorGrid, StereoSummary } from '../components/Descriptors';
import { useToast } from '../components/feedback';
import Icon from '../components/Icon';
import KetcherEditor from '../components/KetcherEditor';
import { CalculatedBadge, Card, CopyButton, ErrorNotice, Field, Loading, Modal, PageHeader, Structure, Warnings, formValues } from '../components/ui';
import { useLab } from '../layouts/LabLayout';
import { errorMessages, get, patch, post } from '../lib/api';
import { isEmptyMolfile } from '../lib/chem';
import type { Analysis, Molecule, SearchResult } from '../lib/types';

const EXAMPLES = [
  ['Aspirine', 'CC(=O)Oc1ccccc1C(=O)O'],
  ['Caféine', 'Cn1c(=O)c2c(ncn2C)n(C)c1=O'],
  ['(S)-Alanine', 'C[C@H](N)C(=O)O'],
  ['Glucose', 'OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O'],
];

type Status = { state: 'empty' } | { state: 'checking' } | { state: 'valid'; result: Analysis } | { state: 'invalid'; problems: string[] };

export default function EditorPage() {
  const { moleculeId } = useParams();
  const { lab, api } = useLab();
  const existing = useQuery({
    queryKey: ['lab', String(lab.id), 'molecule', moleculeId],
    queryFn: () => get<Molecule>(`${api}/molecules/${moleculeId}`),
    enabled: !!moleculeId,
  });
  if (moleculeId && existing.isPending) return <Loading />;
  if (existing.error) return <ErrorNotice error={existing.error} />;
  return <Workbench key={moleculeId ?? 'new'} molecule={existing.data} />;
}

/** Re-validates the canvas shortly after the user stops drawing. */
function useLiveAnalysis(ketcher: Ketcher | null, api: string, draftKey: string | null) {
  const [status, setStatus] = useState<Status>({ state: 'empty' });
  const timer = useRef<number>(undefined);
  const sequence = useRef(0);
  const lastMolfile = useRef('');

  const check = useCallback(async () => {
    if (!ketcher) return;
    const ticket = ++sequence.current;
    try {
      const molfile = await ketcher.getMolfile();
      // The second line of a molfile carries a timestamp, so compare without the header.
      const body = molfile.split('\n').slice(3).join('\n');
      if (body === lastMolfile.current) return;
      if (isEmptyMolfile(molfile)) {
        lastMolfile.current = body;
        if (draftKey) sessionStorage.removeItem(draftKey);
        setStatus({ state: 'empty' });
        return;
      }
      if (draftKey) sessionStorage.setItem(draftKey, molfile);
      setStatus({ state: 'checking' });
      const result = await post<Analysis>(`${api}/structures/analyze`, { structure: molfile, format: 'molfile' });
      if (ticket !== sequence.current) return;
      lastMolfile.current = body;
      setStatus({ state: 'valid', result });
    } catch (error) {
      if (ticket !== sequence.current) return;
      lastMolfile.current = '';
      setStatus({ state: 'invalid', problems: errorMessages(error) });
    }
  }, [ketcher, api, draftKey]);

  const schedule = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void check(), 700);
  }, [check]);

  useEffect(() => {
    if (!ketcher) return;
    const subscriber = ketcher.editor.subscribe('change', schedule);
    return () => {
      window.clearTimeout(timer.current);
      sequence.current++;
      ketcher.editor.unsubscribe('change', subscriber);
    };
  }, [ketcher, schedule]);

  return { status, schedule };
}

function Workbench({ molecule }: { molecule?: Molecule }) {
  const { lab, api, path, canWrite } = useLab();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const [ketcher, setKetcher] = useState<Ketcher | null>(null);
  const [editorError, setEditorError] = useState('');
  const [smiles, setSmiles] = useState('');
  const [saving, setSaving] = useState(false);
  const draftKey = molecule ? null : `moleculab-draft-${lab.id}`;
  const { status, schedule } = useLiveAnalysis(ketcher, api, draftKey);
  const canSave = canWrite && (!molecule || molecule.permissions?.update);

  async function structure() {
    return { structure: await ketcher!.getMolfile(), format: 'molfile' as const };
  }

  const search = useMutation({ mutationFn: async () => post<SearchResult>(`${api}/structures/search`, { ...(await structure()), threshold: 0.3 }) });
  const save = useMutation({
    mutationFn: async (values: Record<string, string>) => {
      const body = { ...values, ...(await structure()) };
      return molecule ? patch<Molecule>(`${api}/molecules/${molecule.id}`, body) : post<Molecule>(`${api}/molecules`, body);
    },
    onSuccess: async (saved) => {
      if (draftKey) sessionStorage.removeItem(draftKey);
      toast(molecule ? `Modifications de ${saved.name} enregistrées.` : `${saved.name} : ajout à la bibliothèque effectué.`);
      await client.invalidateQueries({ queryKey: ['lab', String(lab.id)] });
      navigate(`${path}/molecules/${saved.id}`);
    },
  });

  const load = useMutation({
    mutationFn: async (text: string) => {
      // RDKit validates first, so only chemically acceptable structures reach the canvas.
      const result = await post<Analysis>(`${api}/structures/analyze`, { structure: text, format: 'smiles' });
      await ketcher!.setMolecule(result.molblock_2d);
    },
    onSuccess: () => { search.reset(); schedule(); },
  });

  // Search results describe the drawing they were run on, so a new drawing discards them.
  const resetSearch = search.reset;
  useEffect(() => {
    if (status.state === 'checking' || status.state === 'empty') resetSearch();
  }, [status.state, resetSearch]);

  // Fill the canvas once: with the molecule being edited, or with the draft left from earlier.
  useEffect(() => {
    if (!ketcher) return;
    // Ketcher takes focus while starting, which scrolls small screens past the page title.
    window.setTimeout(() => window.scrollTo(0, 0), 100);
    const initial = molecule?.molblock_2d ?? (draftKey ? sessionStorage.getItem(draftKey) : null);
    if (initial) void ketcher.setMolecule(initial).then(schedule);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ketcher]);

  async function clear() {
    if (draftKey) sessionStorage.removeItem(draftKey);
    await ketcher!.setMolecule('');
    setSmiles('');
    search.reset();
    schedule();
  }

  const result = status.state === 'valid' ? status.result : null;

  return (
    <>
      <PageHeader title={molecule ? `Modifier la structure : ${molecule.name}` : 'Éditeur moléculaire'}
        subtitle="Dessinez ou collez une structure. RDKit la valide et calcule ses propriétés en direct."
        back={molecule ? { to: `${path}/molecules/${molecule.id}`, label: molecule.name } : undefined}
        actions={<>
          <button type="button" className="btn-secondary" disabled={!ketcher} onClick={() => void clear()}><Icon name="trash" />Effacer</button>
          <button type="button" className="btn-secondary" disabled={!result || search.isPending} onClick={() => search.mutate()}><Icon name="search" />{search.isPending ? 'Recherche…' : 'Molécules similaires'}</button>
          {canSave && <button type="button" className="btn-primary" disabled={!result} title={result ? undefined : "Dessinez d'abord une structure valide"} onClick={() => { save.reset(); setSaving(true); }}><Icon name="check" />{molecule ? 'Enregistrer' : 'Ajouter à la bibliothèque'}</button>}
        </>} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="min-w-0 space-y-3">
          <div className="card p-3">
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); load.mutate(smiles); }}>
              <input aria-label="SMILES" className="field min-w-52 flex-1 font-mono" placeholder="Collez un SMILES" value={smiles} onChange={(e) => setSmiles(e.target.value)} />
              <button type="submit" className="btn-secondary" disabled={!ketcher || !smiles.trim() || load.isPending}>{load.isPending ? 'Chargement…' : 'Charger'}</button>
            </form>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              Essayer :
              {EXAMPLES.map(([name, value]) => (
                <button key={name} type="button" disabled={!ketcher || load.isPending} className="cursor-pointer rounded-full border border-slate-200 px-2.5 py-1 hover:border-brand-600 hover:text-brand-700 disabled:opacity-50"
                  onClick={() => { setSmiles(value); load.mutate(value); }}>{name}</button>
              ))}
            </div>
          </div>
          <ErrorNotice error={load.error} />
          {editorError && <Warnings items={[editorError]} />}
          <div className="card relative h-[calc(100vh-17rem)] min-h-[480px] overflow-hidden">
            {!ketcher && <div className="absolute inset-0 z-10 flex items-center justify-center bg-white"><Loading label="Démarrage de l'éditeur moléculaire…" /></div>}
            <KetcherEditor onReady={setKetcher} onError={setEditorError} />
          </div>
        </div>

        <div className="space-y-4 xl:max-h-[calc(100vh-9rem)] xl:overflow-y-auto">
          <StatusBanner status={status} />
          {search.data && (
            <Card title={`Molécules similaires (${search.data.hits.length} sur ${search.data.searched})`}
              aside={<button type="button" aria-label="Fermer les résultats" className="cursor-pointer text-slate-400 hover:text-slate-700" onClick={() => search.reset()}><Icon name="close" /></button>}>
              <ul className="space-y-2">
                {search.data.hits.map(({ molecule: hit, similarity }) => (
                  <li key={hit.id}>
                    <Link to={`${path}/molecules/${hit.id}`} className="block rounded-lg border border-slate-200 p-2.5 text-sm hover:border-brand-600">
                      <span className="flex justify-between gap-3"><span className="truncate font-medium">{hit.name}</span><span className="font-mono">{similarity.toFixed(3)}</span></span>
                      <span className="mt-1.5 block h-1.5 rounded-full bg-slate-100"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${similarity * 100}%` }} /></span>
                    </Link>
                  </li>
                ))}
                {!search.data.hits.length && <li className="text-sm text-slate-500">Aucune molécule au-dessus du seuil de 0,30.</li>}
              </ul>
              <p className="mt-3 text-xs text-slate-500">Similarité de Tanimoto sur empreintes de Morgan.</p>
            </Card>
          )}
          <ErrorNotice error={search.error} />
          {result && (
            <Card title="Propriétés" aside={<CalculatedBadge software={`RDKit ${result.rdkit_version}`} />}>
              <div className="space-y-4">
                <Warnings items={result.warnings} />
                <Structure svg={result.svg} name="structure en cours" className="h-36" />
                <div className="rounded-lg bg-slate-100 p-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">SMILES canonique<CopyButton value={result.canonical_smiles} label="SMILES" /></div>
                  <p className="mt-1 font-mono text-xs break-all">{result.canonical_smiles}</p>
                </div>
                <DescriptorGrid values={result.descriptors} />
                <StereoSummary stereo={result.stereochemistry} charge={result.formal_charge} />
              </div>
            </Card>
          )}
        </div>
      </div>

      {saving && (
        <Modal title={molecule ? 'Enregistrer les modifications' : 'Ajouter à la bibliothèque'} onClose={() => setSaving(false)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(formValues(e.currentTarget)); }}>
            <ErrorNotice error={save.error} />
            {result && <p className="rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs break-all">{result.descriptors.molecular_formula} · {result.canonical_smiles}</p>}
            <Field label="Nom"><input name="name" required autoFocus maxLength={150} defaultValue={molecule?.name} className="field" /></Field>
            <Field label="Notes (facultatif)"><textarea name="notes" rows={3} maxLength={5000} defaultValue={molecule?.notes ?? ''} className="field" /></Field>
            <button type="submit" disabled={save.isPending} className="btn-primary w-full">{save.isPending ? 'Enregistrement…' : 'Enregistrer la molécule'}</button>
          </form>
        </Modal>
      )}
    </>
  );
}

function StatusBanner({ status }: { status: Status }) {
  const views = {
    empty: { style: 'border-slate-200 bg-white text-slate-600', icon: 'editor' as const, title: 'Zone de dessin vide', body: 'Dessinez une molécule, collez un SMILES ou choisissez un exemple.' },
    checking: { style: 'border-sky-200 bg-sky-50 text-sky-900', icon: 'search' as const, title: 'Vérification en cours…', body: 'RDKit analyse le dessin.' },
    valid: { style: 'border-brand-200 bg-brand-50 text-brand-900', icon: 'check' as const, title: 'Structure valide', body: 'Les propriétés ci-dessous correspondent au dessin actuel.' },
    invalid: { style: 'border-red-200 bg-red-50 text-red-900', icon: 'alert' as const, title: 'Structure refusée', body: '' },
  };
  const view = views[status.state];
  return (
    <div role="status" className={`flex gap-3 rounded-2xl border p-4 ${view.style}`}>
      <Icon name={view.icon} className={`mt-0.5 size-5 ${status.state === 'checking' ? 'animate-pulse' : ''}`} />
      <div className="min-w-0 text-sm">
        <p className="font-semibold">{view.title}</p>
        {view.body && <p className="opacity-80">{view.body}</p>}
        {status.state === 'invalid' && status.problems.map((p) => <p key={p} className="mt-1 break-words">{p}</p>)}
      </div>
    </div>
  );
}
