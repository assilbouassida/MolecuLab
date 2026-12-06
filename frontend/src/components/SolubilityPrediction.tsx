import { useMutation } from '@tanstack/react-query';
import { post } from '../lib/api';
import { formatDate } from '../lib/chem';
import type { SolubilityPrediction as Prediction } from '../lib/types';
import { Card, ErrorNotice, PredictionBadge, Warnings } from './ui';

/** Predicted values get their own card and colour: they are neither calculated descriptors nor measurements. */
export default function SolubilityPrediction({ url }: { url: string }) {
  const prediction = useMutation({ mutationFn: () => post<Prediction>(`${url}/predictions/solubility`) });
  const result = prediction.data;

  return (
    <Card title="Solubilité dans l'eau" aside={<PredictionBadge />} className="border-violet-200 lg:col-span-2">
      {result ? (
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <div className="rounded-xl bg-violet-50 p-5">
            <p className="text-xs text-violet-800">LogS prédit</p>
            <p className="mt-1 font-mono text-4xl font-semibold text-slate-950">{result.value.toFixed(2)}</p>
            <p className="mt-1 text-xs text-slate-500">log10 de la solubilité en mol/L. Plus la valeur est basse, moins le composé se dissout.</p>
          </div>
          <div className="space-y-3 text-sm">
            <Warnings items={result.warnings} />
            <p>
              Erreur typique sur des molécules au squelette nouveau : <strong>{result.model.rmse_new_scaffolds.toFixed(2)} unité LogS</strong> (RMSE),
              soit un facteur d'environ {Math.round(10 ** result.model.rmse_new_scaffolds)} sur la solubilité. Certaines molécules s'en écartent davantage.
            </p>
            <p className="text-slate-500">
              Plus proche molécule des données d'entraînement : similarité {result.nearest_similarity.toFixed(2)} (Tanimoto, de 0 à 1).
              Une similarité élevée ne garantit pas une prédiction juste.
            </p>
            <p className="text-xs text-slate-500">
              {result.model.algorithm}, version {result.model.version}, entraînée le {formatDate(result.model.trained_on)} sur {result.model.n_molecules} molécules ({result.model.dataset}).
              Cette valeur n'est pas enregistrée et ne remplace pas une mesure.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <ErrorNotice error={prediction.error} />
          <p className="max-w-2xl text-sm text-slate-500">Un modèle d'apprentissage automatique estime la solubilité à partir de la structure seule.</p>
          <button type="button" className="btn-primary" disabled={prediction.isPending} onClick={() => prediction.mutate()}>{prediction.isPending ? 'Prédiction…' : 'Prédire la solubilité'}</button>
        </div>
      )}
    </Card>
  );
}
