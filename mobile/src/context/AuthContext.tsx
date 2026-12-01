import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest, getAuthToken, setAuthToken } from '../api/client';
import { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  unreadNotifications: number;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: Record<string, any>) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const USER_CACHE_KEY = 'protege_cached_user';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const refreshUnreadCount = async () => {
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await apiRequest<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(res.unreadCount || 0);
    } catch {
      // Ignore offline/network notification count errors
    }
  };

  const refreshUser = async () => {
    const res = await apiRequest<{ user: User }>('/api/auth/me');
    setUser(res.user);
    await AsyncStorage.setItem(USER_CACHE_KEY, JSON.stringify(res.user));
    await refreshUnreadCount();
  };

  useEffect(() => {
    (async () => {
      try {
        const token = await getAuthToken();
        if (token) {
          try {
            await refreshUser();
          } catch {
            // Fallback to cached user if server unreachable briefly
            const cached = await AsyncStorage.getItem(USER_CACHE_KEY);
            if (cached) {
              setUser(JSON.parse(cached));
            } else {
              await setAuthToken(null);
            }
          }
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    await setAuthToken(res.token);
    await AsyncStorage.setItem(USER_CACHE_KEY, JSON.stringify(res.user));
    setUser(res.user);
    await refreshUnreadCount();
    return res.user;
  };

  const register = async (payload: Record<string, any>) => {
    const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
    await setAuthToken(res.token);
    await AsyncStorage.setItem(USER_CACHE_KEY, JSON.stringify(res.user));
    setUser(res.user);
    setUnreadNotifications(0);
    return res.user;
  };

  const logout = async () => {
    await setAuthToken(null);
    await AsyncStorage.removeItem(USER_CACHE_KEY);
    setUser(null);
    setUnreadNotifications(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        unreadNotifications,
        login,
        register,
        logout,
        refreshUser,
        refreshUnreadCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
