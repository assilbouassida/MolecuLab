import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import showcase from '../assets/showcase.json';
import Icon, { type IconName } from '../components/Icon';
import { Loading } from '../components/ui';
import { Logo } from '../layouts/LabLayout';
import { DESCRIPTORS, formatDescriptor, svgDataUrl } from '../lib/chem';

const Viewer3D = lazy(() => import('../components/Viewer3D'));

const SECTIONS = [['fonctionnalites', 'Fonctionnalités'], ['demarche', 'Démarche'], ['rigueur', 'Rigueur scientifique'], ['equipes', 'Équipes']];

const FEATURES: [string, string, IconName, string][] = [
  ['Éditeur moléculaire', 'Dessinez avec Ketcher ou collez un SMILES. La structure est vérifiée en direct et les erreurs de valence sont expliquées.', 'editor', 'bg-brand-100 text-brand-700'],
  ['Moteur chimique RDKit', 'SMILES canonique, InChIKey, stéréochimie, charges, aromaticité et onze descripteurs calculés à partir de la structure.', 'flask', 'bg-sky-100 text-sky-700'],
  ['Bibliothèque organisée', 'Recherche par nom, formule ou SMILES, filtres par masse et LogP, détection des doublons et export CSV.', 'library', 'bg-emerald-100 text-emerald-700'],
  ['Comparaison et similarité', 'Jusqu’à dix molécules côte à côte, avec empreintes de Morgan et coefficient de Tanimoto.', 'compare', 'bg-violet-100 text-violet-700'],
  ['Projets et mesures', 'Regroupez vos composés par axe de recherche et consignez les mesures avec leur méthode et leur date.', 'projects', 'bg-orange-100 text-orange-700'],
  ['Rapports imprimables', 'Un rapport fige les données au moment de sa création. Imprimez-le ou enregistrez-le en PDF.', 'reports', 'bg-rose-100 text-rose-700'],
];

const STEPS = [
  ['Dessiner', 'Tracez la molécule dans l’éditeur ou partez d’une chaîne SMILES.'],
  ['Valider', 'RDKit contrôle la chimie et calcule les propriétés.'],
  ['Organiser', 'Enregistrez la molécule, classez-la en projet et ajoutez vos mesures.'],
  ['Partager', 'Comparez les composés et produisez un rapport pour votre équipe.'],
];

const ROLES = [
  ['Propriétaire', 'Contrôle complet du laboratoire.'],
  ['Administrateur', 'Gère les membres et les réglages.'],
  ['Chercheur', 'Crée molécules, mesures, projets et rapports.'],
  ['Lecteur', 'Consulte, compare et exporte.'],
];

const CONTAINER = 'mx-auto max-w-5xl px-6';

export default function LandingPage() {
  const { user } = useAuth();

  useEffect(() => { document.title = 'MolecuLab · Conception et gestion moléculaire'; }, []);

  const primary = user
    ? <Link to="/" className="btn-primary !px-6 !py-3">Ouvrir l’application</Link>
    : <Link to="/register" className="btn-primary !px-6 !py-3">Créer un compte</Link>;

  return (
    <div className="bg-[#eef2fa]">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/85 backdrop-blur-md">
        <div className={`${CONTAINER} flex items-center justify-between gap-4 py-4`}>
          <a href="#accueil"><Logo /></a>
          <nav aria-label="Sections" className="hidden gap-7 text-sm text-slate-500 md:flex">
            {SECTIONS.map(([id, label]) => <a key={id} href={`#${id}`} className="hover:text-slate-950">{label}</a>)}
          </nav>
          <div className="flex items-center gap-4 text-sm">
            {user ? <Link to="/" className="btn-primary">Mes laboratoires</Link> : <>
              <Link to="/login" className="font-medium text-slate-700 hover:text-slate-950">Se connecter</Link>
              <Link to="/register" className="btn-primary hidden sm:inline-flex">S’inscrire</Link>
            </>}
          </div>
        </div>
      </header>

      <main>
        <section id="accueil" className="bg-lattice">
          <div className={`${CONTAINER} pt-20 pb-24 text-center sm:pt-24`}>
          <h1 className="mx-auto max-w-3xl text-4xl leading-[1.08] font-semibold text-slate-950 sm:text-6xl">
            La gestion moléculaire, <span className="bg-linear-to-r from-brand-600 to-sky-500 bg-clip-text text-transparent">claire et rigoureuse.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-slate-500">
            Dessinez vos structures, validez leur chimie et suivez les travaux de votre laboratoire dans un même espace.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            {primary}
            <a href="#fonctionnalites" className="btn-secondary !px-6 !py-3">Découvrir</a>
          </div>
          <Preview />
          </div>
        </section>

        <section id="fonctionnalites" className="scroll-mt-20 bg-white py-24">
          <div className={CONTAINER}>
            <Heading title="Tout le cycle de travail" text="De la première esquisse au rapport final." />
            <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(([title, text, icon, tone]) => (
                <article key={title} className="card p-6 transition hover:-translate-y-1">
                  <span className={`inline-flex rounded-xl p-3 ${tone}`}><Icon name={icon} className="size-6" /></span>
                  <h3 className="mt-4 font-semibold text-slate-950">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-500">{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="py-24">
          <div className={`${CONTAINER} grid items-center gap-12 lg:grid-cols-[2fr_3fr]`}>
            <div>
              <h2 className="text-3xl font-semibold text-slate-950">Vos structures en trois dimensions</h2>
              <p className="mt-4 leading-relaxed text-slate-500">Faites tourner le modèle, changez de style, affichez ou masquez les hydrogènes.</p>
              <p className="mt-6 text-sm leading-relaxed text-slate-500">
                Exemple : {showcase.conformer.name}, coordonnées générées par {showcase.conformer.method} puis optimisées avec {showcase.conformer.force_field}.
                Il s’agit d’un modèle calculé, et non d’une structure expérimentale.
              </p>
            </div>
            <div className="card p-4">
              <Suspense fallback={<Loading />}><Viewer3D molblock={showcase.conformer.molblock} /></Suspense>
            </div>
          </div>
        </section>

        <section id="demarche" className="scroll-mt-20 py-24">
          <div className={CONTAINER}>
            <Heading title="Quatre étapes" text="Une démarche simple, du dessin au partage." />
            <ol className="mt-14 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([title, text], i) => (
                <li key={title} className="card p-6">
                  <p className="flex size-11 items-center justify-center rounded-full bg-linear-to-br from-brand-500 to-brand-700 font-semibold text-white">{i + 1}</p>
                  <h3 className="mt-4 text-lg font-semibold text-slate-950">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-500">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="rigueur" className="scroll-mt-20 bg-white py-24">
          <div className={CONTAINER}>
            <Heading title="Calculé, mesuré ou prédit, jamais confondus" text="Chaque valeur indique clairement son origine." />
            <div className="mt-14 grid gap-5 md:grid-cols-3">
              <article className="rounded-2xl border border-brand-200 bg-brand-50 p-8">
                <h3 className="flex items-center gap-2 font-semibold text-slate-950"><span className="size-2.5 rounded-full bg-brand-600" />Descripteurs calculés</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-500">Obtenus à partir de la structure par RDKit, avec la version du logiciel conservée.</p>
                <p className="mt-4 text-sm leading-loose text-slate-700">{DESCRIPTORS.map((d) => d.label).join(' · ')}</p>
              </article>
              <article className="rounded-2xl border border-orange-200 bg-orange-50 p-8">
                <h3 className="flex items-center gap-2 font-semibold text-slate-950"><span className="size-2.5 rounded-full bg-orange-500" />Mesures expérimentales</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-500">Saisies par votre équipe, avec la valeur, l’unité, la méthode, la date, les conditions, la référence et l’auteur.</p>
                <p className="mt-4 text-sm leading-relaxed text-slate-700">Une molécule qui possède des mesures voit sa structure verrouillée : les résultats restent attachés à la substance réellement mesurée.</p>
              </article>
              <article className="rounded-2xl border border-violet-200 bg-violet-50 p-8">
                <h3 className="flex items-center gap-2 font-semibold text-slate-950"><span className="size-2.5 rounded-full bg-violet-500" />Prédictions par apprentissage</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-500">La solubilité dans l’eau (LogS) est estimée par un modèle entraîné sur deux jeux publics (ESOL et AqSolDB).</p>
                <p className="mt-4 text-sm leading-relaxed text-slate-700">Chaque prédiction affiche l’erreur observée en test et signale ses limites. Elle n’est jamais enregistrée comme une propriété.</p>
              </article>
            </div>
          </div>
        </section>

        <section id="equipes" className="scroll-mt-20 bg-linear-to-br from-brand-900 to-slate-950 py-24">
          <div className={CONTAINER}>
            <Heading inverted title="Un espace séparé pour chaque laboratoire" text="Les données ne sont accessibles qu’aux membres, selon leur rôle." />
            <dl className="mx-auto mt-14 max-w-2xl divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/5">
              {ROLES.map(([role, text]) => (
                <div key={role} className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:gap-6">
                  <dt className="w-40 shrink-0 font-medium text-white">{role}</dt>
                  <dd className="text-sm text-brand-200 sm:pt-0.5">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className={`${CONTAINER} py-24`}>
          <div className="rounded-3xl bg-linear-to-br from-brand-600 to-brand-800 px-6 py-16 text-center shadow-xl shadow-brand-900/20">
          <Heading inverted title="Prêt à commencer ?" text="Créez votre laboratoire et enregistrez votre première molécule." />
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            {user
              ? <Link to="/" className="btn bg-white !px-6 !py-3 text-brand-800 hover:bg-brand-50">Ouvrir l’application</Link>
              : <>
                <Link to="/register" className="btn bg-white !px-6 !py-3 text-brand-800 hover:bg-brand-50">Créer un compte</Link>
                <Link to="/login" className="btn border border-white/30 !px-6 !py-3 text-white hover:bg-white/10">J’ai déjà un compte</Link>
              </>}
          </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className={`${CONTAINER} flex flex-wrap justify-between gap-2 text-sm text-slate-400`}>
          <p>MolecuLab · Plateforme de conception et de gestion moléculaire</p>
          <p>RDKit · Ketcher · 3Dmol.js</p>
        </div>
      </footer>
    </div>
  );
}

/** Three real compounds with the values RDKit computed for them. */
function Preview() {
  const [index, setIndex] = useState(0);
  const molecule = showcase.molecules[index];
  const shown = DESCRIPTORS.filter((d) => ['molecular_formula', 'molecular_weight', 'logp', 'tpsa'].includes(d.key));

  return (
    <figure className="mt-16 overflow-hidden rounded-2xl border border-white bg-white text-left shadow-2xl ring-1 shadow-brand-900/20 ring-brand-200">
      <div role="group" aria-label="Exemple de molécule" className="flex flex-wrap gap-1 border-b border-slate-200 bg-slate-50 p-2">
        {showcase.molecules.map((m, i) => (
          <button key={m.name} type="button" aria-pressed={i === index} onClick={() => setIndex(i)}
            className={`cursor-pointer rounded-lg px-4 py-1.5 text-sm font-medium ${i === index ? 'bg-white text-slate-950 shadow-xs ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-900'}`}>{m.name}</button>
        ))}
      </div>
      <div className="grid md:grid-cols-[3fr_2fr]">
        <div className="flex flex-col justify-center p-6 sm:p-8">
          <img src={svgDataUrl(molecule.svg)} alt={`Structure 2D : ${molecule.name}`} className="h-64 w-full object-contain" />
          <p className="mt-4 truncate text-center font-mono text-xs text-slate-400">{molecule.smiles}</p>
        </div>
        <div className="border-t border-slate-200 md:border-t-0 md:border-l">
          <dl className="divide-y divide-slate-100">
            {shown.map((d) => (
              <div key={d.key} className="px-6 py-4">
                <dt className="text-xs text-slate-500">{d.label}</dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-slate-950">{formatDescriptor(molecule.descriptors, d.key)} <span className="font-sans text-xs font-normal text-slate-400">{d.unit}</span></dd>
              </div>
            ))}
          </dl>
          <figcaption className="border-t border-slate-100 px-6 py-3 text-xs text-slate-400">Valeurs calculées avec RDKit {molecule.rdkit_version}.</figcaption>
        </div>
      </div>
    </figure>
  );
}

function Heading({ title, text, inverted = false }: { title: string; text: string; inverted?: boolean }) {
  return (
    <div className="text-center">
      <h2 className={`text-3xl font-semibold sm:text-4xl ${inverted ? 'text-white' : 'text-slate-950'}`}>{title}</h2>
      <p className={`mt-4 ${inverted ? 'text-brand-200' : 'text-slate-500'}`}>{text}</p>
    </div>
  );
}
