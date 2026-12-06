import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { useEffect } from 'react';
import { csrf, get, http, post } from './lib/api';
import type { User } from './lib/types';

export function useAuth() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['user'],
    queryFn: () =>
      get<User>('auth/user').catch((error) => {
        if (axios.isAxiosError(error) && error.response?.status === 401) return null;
        throw error;
      }),
    staleTime: Infinity,
    retry: false,
  });

  useEffect(() => {
    const signedOut = () => {
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'user' });
      client.setQueryData(['user'], null);
    };
    window.addEventListener('moleculab:signed-out', signedOut);
    return () => window.removeEventListener('moleculab:signed-out', signedOut);
  }, [client]);

  /** Nothing cached for the previous session may survive. The user query itself is kept so its observers update. */
  function switchUser(user: User | null) {
    client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'user' });
    client.setQueryData(['user'], user);
  }

  return {
    user: query.data,
    isLoading: query.isPending,
    error: query.error,
    async authenticate(mode: 'login' | 'register', body: object) {
      await csrf();
      const user = await post<User>(`auth/${mode}`, body);
      switchUser(user);
    },
    async logout() {
      await http.post('auth/logout');
      switchUser(null);
    },
  };
}
