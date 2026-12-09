import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AuthUser } from '@rqc/shared';
import type { LoginInput, ResetPasswordInput } from '@rqc/validation';

import { ApiError, apiRequest } from '@/lib/api-client';

export const ME_KEY = ['auth', 'me'] as const;

/** `data` bernilai null bila belum login. */
export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async ({ signal }) => {
      try {
        return (await apiRequest<AuthUser>('/auth/me', { signal })).data;
      } catch (error) {
        if (error instanceof ApiError && error.kind === 'unauthorized') return null;
        throw error;
      }
    },
    retry: false,
    staleTime: 60_000,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: LoginInput) =>
      (await apiRequest<AuthUser>('/auth/login', { method: 'POST', body: JSON.stringify(input) }))
        .data,
    onSuccess: (user) => {
      // Buang data milik pengguna sebelumnya.
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
      queryClient.setQueryData(ME_KEY, user);
    },
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (input: ResetPasswordInput) =>
      apiRequest('/auth/reset-password', { method: 'POST', body: JSON.stringify(input) }),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => apiRequest('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
      queryClient.setQueryData(ME_KEY, null);
    },
  });
}
