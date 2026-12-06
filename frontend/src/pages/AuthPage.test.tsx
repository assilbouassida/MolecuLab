import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { get } from '../lib/api';
import { renderApp } from '../test-utils';
import AuthPage from './AuthPage';

const authenticate = vi.fn().mockResolvedValue(undefined);
vi.mock('../auth', () => ({ useAuth: () => ({ authenticate, user: null }) }));
vi.mock('../lib/api', async (original) => ({ ...(await original<typeof import('../lib/api')>()), get: vi.fn().mockResolvedValue({ site_key: null }) }));
// The Google widget needs the network: stand-in with a button that hands over a token.
vi.mock('../components/Recaptcha', () => ({
  default: ({ onToken }: { onToken: (t: string | null) => void }) => <button type="button" onClick={() => onToken('jeton-google')}>Je ne suis pas un robot</button>,
}));

describe('AuthPage', () => {
  it('offers password recovery on the login form only', () => {
    const { unmount } = renderApp(<AuthPage mode="login" />);
    expect(screen.getByRole('link', { name: 'Mot de passe oublié ?' }).getAttribute('href')).toBe('/forgot-password');
    unmount();
    renderApp(<AuthPage mode="register" />);
    expect(screen.queryByRole('link', { name: 'Mot de passe oublié ?' })).toBeNull();
  });

  it('shows which password rules are met while typing', async () => {
    renderApp(<AuthPage mode="register" />);
    expect(document.getElementById('password-rules')!.textContent).toContain('à compléter');
    await userEvent.type(screen.getByLabelText('Mot de passe', { selector: 'input' }), 'abcdefghij1');
    expect(document.getElementById('password-rules')!.textContent).not.toContain('à compléter');
  });

  it('warns when the confirmation differs', async () => {
    renderApp(<AuthPage mode="register" />);
    await userEvent.type(screen.getByLabelText('Mot de passe', { selector: 'input' }), 'abcdefghij1');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'autre');
    expect(screen.getByRole('status').textContent).toContain('ne correspondent pas');
  });

  it('sends the typed credentials', async () => {
    renderApp(<AuthPage mode="login" />);
    await userEvent.type(screen.getByLabelText('Adresse e-mail'), 'a@b.fr');
    await userEvent.type(screen.getByLabelText('Mot de passe', { selector: 'input' }), 'secret-123');
    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(authenticate).toHaveBeenCalledWith('login', expect.objectContaining({ email: 'a@b.fr', password: 'secret-123' }));
  });

  it('asks for the anti-robot check on sign-up only when the server has keys', async () => {
    vi.mocked(get).mockResolvedValue({ site_key: 'cle-publique' });
    authenticate.mockClear();
    renderApp(<AuthPage mode="register" />);
    const submit = await screen.findByRole('button', { name: 'Créer le compte' });
    await screen.findByRole('button', { name: 'Je ne suis pas un robot' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('Nom complet'), 'Aya');
    await userEvent.type(screen.getByLabelText('Adresse e-mail'), 'aya@exemple.com');
    await userEvent.type(screen.getByLabelText('Mot de passe', { selector: 'input' }), 'abcdefghij1');
    await userEvent.type(screen.getByLabelText('Confirmer le mot de passe'), 'abcdefghij1');
    await userEvent.click(screen.getByRole('button', { name: 'Je ne suis pas un robot' }));
    expect((submit as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(submit);
    expect(authenticate).toHaveBeenCalledWith('register', expect.objectContaining({ captcha_token: 'jeton-google' }));
  });

  it('asks for the check on the login form too', async () => {
    vi.mocked(get).mockResolvedValue({ site_key: 'cle-publique' });
    authenticate.mockClear();
    renderApp(<AuthPage mode="login" />);
    const submit = await screen.findByRole('button', { name: 'Se connecter' });
    await screen.findByRole('button', { name: 'Je ne suis pas un robot' });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(screen.getByLabelText('Adresse e-mail'), 'a@b.fr');
    await userEvent.type(screen.getByLabelText('Mot de passe', { selector: 'input' }), 'secret-123');
    await userEvent.click(screen.getByRole('button', { name: 'Je ne suis pas un robot' }));
    await userEvent.click(submit);
    expect(authenticate).toHaveBeenCalledWith('login', expect.objectContaining({ captcha_token: 'jeton-google' }));
  });
});
