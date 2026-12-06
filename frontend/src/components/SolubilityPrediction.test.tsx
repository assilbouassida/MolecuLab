import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test-utils';
import SolubilityPrediction from './SolubilityPrediction';

vi.mock('../lib/api', async (original) => ({
  ...(await original<typeof import('../lib/api')>()),
  post: vi.fn().mockResolvedValue({
    property: 'LogS', value: -2.345, nearest_similarity: 0.62, warnings: ['Structure éloignée des données.'],
    model: { rmse_new_scaffolds: 0.8, algorithm: 'Gradient boosting', version: '2', trained_on: '2026-12-06', n_molecules: 9000, dataset: 'ESOL + AqSolDB' },
  }),
}));

describe('SolubilityPrediction', () => {
  it('only predicts on request, then shows the value with its limits', async () => {
    renderApp(<SolubilityPrediction url="labs/1/molecules/2" />);
    expect(screen.queryByText('-2.35')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Prédire la solubilité' }));
    expect(await screen.findByText('-2.35')).not.toBeNull();
    expect(screen.getByText(/Structure éloignée/)).not.toBeNull();
    expect(screen.getByText(/n'est pas enregistrée/)).not.toBeNull();
    expect(screen.getByText('Prédiction ML')).not.toBeNull();
  });
});
