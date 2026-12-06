import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test-utils';
import { ForgotPasswordPage, ResetPasswordPage, safeNext } from './AccountPages';

const calls: [string, unknown][] = [];
vi.mock('../lib/api', async (original) => ({
  ...(await original<typeof import('../lib/api')>()),
  csrf: vi.fn().mockResolvedValue(undefined),
  http: { post: vi.fn((url: string, body: unknown) => { calls.push([url, body]); return Promise.resolve({}); }) },
}));

describe('safeNext', () => {
  it('accepts in-app paths only', () => {
    expect(safeNext('/invitation/abc')).toBe('/invitation/abc');
    expect(safeNext('//evil.example')).toBeNull();
    expect(safeNext('https://evil.example')).toBeNull();
    expect(safeNext(null)).toBeNull();
  });
});

describe('password recovery', () => {
  it('gives the same confirmation whatever the address', async () => {
    renderApp(<ForgotPasswordPage />);
    await userEvent.type(screen.getByLabelText('Adresse e-mail'), 'inconnu@exemple.com');
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer le lien' }));
    expect((await screen.findByRole('status')).textContent).toContain("Si un compte existe pour cette adresse");
    expect(calls.at(-1)).toEqual(['auth/forgot-password', { email: 'inconnu@exemple.com' }]);
  });

  it('refuses an incomplete reset link', () => {
    renderApp(<ResetPasswordPage />, '/reset-password?token=abc');
    expect(screen.getByText(/lien est incomplet/)).not.toBeNull();
  });

  it('sends the token and e-mail from the link with the new password', async () => {
    renderApp(<ResetPasswordPage />, '/reset-password?token=tok&email=a%40b.fr');
    await userEvent.type(screen.getByLabelText(/^Nouveau mot de passe/), 'nouveau-mdp-12');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'nouveau-mdp-12');
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(calls.at(-1)?.[0]).toBe('auth/reset-password'));
    expect(calls.at(-1)?.[1]).toMatchObject({ token: 'tok', email: 'a@b.fr', password: 'nouveau-mdp-12' });
    expect((await screen.findByRole('status')).textContent).toContain('Mot de passe modifié');
  });
});
