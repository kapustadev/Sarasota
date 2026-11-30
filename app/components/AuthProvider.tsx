'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';

interface User {
  id: string;
  username: string;
  role: 'OWNER' | 'ACCOUNTANT' | 'EMPLOYEE' | 'DESIGNER';
  name: string;
}

interface AuthContextType {
  user: User | null;
  login: (u: User) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // The server session (httpOnly cookie) is the source of truth; localStorage only caches the profile.
    let cancelled = false;
    fetch('/api/me', { cache: 'no-store' })
      .then(async (res) => {
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          localStorage.setItem('auth_user', JSON.stringify(data.user));
        } else {
          setUser(null);
          localStorage.removeItem('auth_user');
        }
      })
      .catch(() => {
        if (cancelled) return;
        // Network error: fall back to cached profile; API calls will still require a valid session.
        const stored = localStorage.getItem('auth_user');
        if (stored) {
          try { setUser(JSON.parse(stored)); } catch (e) {}
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user && pathname !== '/login') {
        router.push('/login');
      } else if (user && pathname === '/login') {
        router.push('/');
      }
    }
  }, [user, loading, pathname, router]);

  const login = (u: User) => {
    setUser(u);
    localStorage.setItem('auth_user', JSON.stringify(u));
    router.push('/');
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('auth_user');
    fetch('/api/logout', { method: 'POST' }).catch(() => {});
    router.push('/login');
  };

  if (loading) return null; // Or a nice splash screen loader
  if (!user && pathname !== '/login') return null;

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
