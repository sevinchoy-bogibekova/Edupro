import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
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
  // Login'dan so'ng darhol o'rnatiladigan foydalanuvchi. Bu query cache
  // bilan yuzaga keladigan poyga (race) holatlarida ham himoya qiladi:
  // avvaldan boshlangan /api/auth/me so'rovi 401 bilan qaytib, yangi
  // sessiyani "o'chirib qo'yishi" mumkin edi — natijada foydalanuvchi
  // login/parolni ikkinchi marta kiritishga majbur bo'lardi.
  const [manualUser, setManualUser] = useState<User | null | undefined>(undefined);

  const { data, isLoading, refetch } = useGetMe({
    query: {
      queryKey: getGetMeQueryKey(),
      retry: false,
      staleTime: 5 * 60 * 1000,
      // Window focus or mount refetches can overwrite manually-set user data
      // (e.g. right after login) with a stale 401 response — disable them.
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      refetchOnReconnect: false,
    },
  });

  // Query xatolik qaytarsa yoki foydalanuvchi yo'q bo'lsa — null
  const queryUser: User | null =
    data && typeof data === 'object' && !('error' in data) ? (data as User) : null;

  // Login'dan keyin profil tahrirlansa, query'dagi yangi ma'lumotni saqlab qolamiz.
  useEffect(() => {
    if (queryUser) {
      setManualUser((prev) => (prev && prev.id === queryUser.id ? queryUser : prev));
    }
  }, [queryUser?.id, queryUser?.firstName, queryUser?.lastName, queryUser?.phone, queryUser?.photoUrl]);

  const user: User | null = manualUser !== undefined ? manualUser : queryUser;

  const setQueryUser = (u: User | null) => {
    setManualUser(u);
    queryClient.setQueryData(getGetMeQueryKey(), u);
  };

  const refetchUser = () => {
    setManualUser(undefined);
    refetch();
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, setQueryUser, refetchUser }}>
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
