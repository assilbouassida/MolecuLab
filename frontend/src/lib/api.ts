import axios, { AxiosError } from 'axios';

export const http = axios.create({
  baseURL: '/api',
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: 'application/json' },
});

export const csrf = () => axios.get('/sanctum/csrf-cookie', { withCredentials: true });

http.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (typeof error.config & { retried?: boolean }) | undefined;
  // An expired CSRF token is refreshed once, then the request is replayed.
  if (error.response?.status === 419 && config && !config.retried) {
    config.retried = true;
    await csrf();
    return http(config);
  }
  if (error.response?.status === 401 && !config?.url?.startsWith('auth/')) {
    window.dispatchEvent(new Event('moleculab:signed-out'));
  }
  return Promise.reject(error);
});

export const get = <T>(url: string, params?: object) => http.get<{ data: T }>(url, { params }).then((r) => r.data.data);
export const post = <T>(url: string, body?: object) => http.post<{ data: T }>(url, body).then((r) => r.data?.data);
export const patch = <T>(url: string, body: object) => http.patch<{ data: T }>(url, body).then((r) => r.data.data);
export const put = (url: string, body?: object) => http.put(url, body);
export const remove = (url: string, body?: object) => http.delete(url, { data: body });

export function errorMessages(error: unknown): string[] {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
    if (body?.errors) return Object.values(body.errors).flat();
    const status = error.response?.status;
    if (status === 401) return ['Votre session a expiré. Reconnectez-vous.'];
    if (status === 403 && body?.message === 'This action is unauthorized.') return ["Vous n'êtes pas autorisé à effectuer cette action."];
    if (status === 419) return ['La page a expiré. Actualisez-la puis réessayez.'];
    if (status === 429) return ['Trop de requêtes. Patientez une minute puis réessayez.'];
    if (status === 500) return ['Une erreur est survenue sur le serveur.'];
    if (body?.message) return [body.message];
    if (!error.response) return ['Le serveur est injoignable.'];
  }
  return ['Une erreur est survenue.'];
}

export async function download(url: string, filename: string) {
  const response = await http.get(url, { responseType: 'blob' });
  saveFile(response.data as Blob, filename);
}

export function saveFile(content: Blob | string, filename: string) {
  const blob = typeof content === 'string' ? new Blob([content], { type: 'text/plain' }) : content;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}
