import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Outlet, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test-utils';
import ArchivePage from './ArchivePage';

const posted: string[] = [];
vi.mock('../layouts/LabLayout', () => ({ useLab: () => ({ lab: { id: 1 }, api: 'labs/1', path: '/labs/1' }) }));
vi.mock('../lib/api', async (original) => ({
  ...(await original<typeof import('../lib/api')>()),
  get: vi.fn().mockResolvedValue([
    { type: 'molecules', id: 4, label: 'Molécule Éthanol', archived_at: '2026-12-06T10:00:00Z', can_restore: true },
    { type: 'reports', id: 2, label: 'Rapport A', archived_at: '2026-12-05T10:00:00Z', can_restore: false },
  ]),
  post: vi.fn((url: string) => { posted.push(url); return Promise.resolve(undefined); }),
}));

describe('ArchivePage', () => {
  it('lists archived items and restores the ones the person may restore', async () => {
    renderApp(<Routes><Route element={<Outlet />}><Route path="/" element={<ArchivePage />} /></Route></Routes>);
    expect(await screen.findByText('Molécule Éthanol')).not.toBeNull();
    expect(screen.getAllByRole('button', { name: 'Restaurer' })).toHaveLength(1);
    expect(screen.getByText(/Réservé à son auteur/)).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Restaurer' }));
    expect(posted).toContain('labs/1/archive/molecules/4/restore');
  });
});
