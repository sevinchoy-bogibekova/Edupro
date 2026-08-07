import React, { createContext, useContext, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useGetMe, getGetMeQueryKey, User } from '@workspace/api-client-react';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  /** Query cache'ni to'g'ridan-to'g'ri yangilash (login/logout uchun) */
  setQueryUser: (user: User | null) => void;
  refetchUser: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useGetMe({
    query: {
      queryKey: getGetMeQueryKey(),
      retry: false,
      staleTime: 5 * 60 * 1000,
      // Window focus or mount refetches can overwrite manually-set user data
      // (e.g. right after login) with a stale 401 response — disable them.
      refetchOnWindowFocus: false,
      refetchOnMount: false,
    },
  });

  // Query xatolik qaytarsa yoki foydalanuvchi yo'q bo'lsa — null
  const user: User | null =
    data && typeof data === 'object' && !('error' in data) ? (data as User) : null;

  const setQueryUser = (u: User | null) => {
    queryClient.setQueryData(getGetMeQueryKey(), u);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, setQueryUser, refetchUser: refetch }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
