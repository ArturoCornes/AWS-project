import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { API_BASE_URL } from '../config/env';
import { getAuthToken, setAuthToken, clearAuthToken } from '../config/authToken';

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'restaurant';
  restaurant_id?: number;
}

interface AuthContextType {
  user: User | null;
  restaurant: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  restaurantLogin: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  restaurantLogout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [restaurant, setRestaurant] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [token, internalSetToken] = useState<string | null>(null);

  const withBase = (path: string) => new URL(path, API_BASE_URL).toString();

  useEffect(() => {
    const url = new URL(window.location.href);
    const urlToken = url.searchParams.get('token');
    if (urlToken) {
      setAuthToken(urlToken);
      internalSetToken(urlToken);
      url.searchParams.delete('token');
      window.history.replaceState({}, '', url.toString());
      return;
    }

    const stored = getAuthToken();
    if (stored) {
      internalSetToken(stored);
    } else {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setRestaurant(null);
      setLoading(false);
      return;
    }

    setAuthToken(token);
    const abortController = new AbortController();

    const fetchUser = async () => {
      try {
        setLoading(true);
        const response = await fetch(withBase('/api/auth/me'), {
          headers: {
            Authorization: `Bearer ${token}`
          },
          signal: abortController.signal
        });

        if (!response.ok) {
          throw new Error('Unauthorized');
        }

        const data = await response.json();
        if (data.role === 'restaurant') {
          setRestaurant(data);
          setUser(null);
        } else {
          setUser(data);
          setRestaurant(null);
        }
      } catch (error) {
        console.error('Error fetching user:', error);
        clearAuthToken();
        internalSetToken(null);
        setUser(null);
        setRestaurant(null);
      } finally {
        setLoading(false);
      }
    };

    fetchUser();

    return () => {
      abortController.abort();
    };
  }, [token]);

  const login = async (email: string, password: string) => {
    const response = await fetch(withBase('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      throw new Error('Credenciales inválidas');
    }

    const data = await response.json();
    if (!data.token || !data.user) {
      throw new Error('Respuesta de autenticación inválida');
    }

    setAuthToken(data.token);
    internalSetToken(data.token);
    setUser(data.user);
    setRestaurant(null);
  };

  const restaurantLogin = async (email: string, password: string) => {
    const response = await fetch(withBase('/api/auth/restaurant/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      throw new Error('Credenciales inválidas');
    }

    const data = await response.json();
    if (!data.token || !data.user) {
      throw new Error('Respuesta de autenticación inválida');
    }

    setAuthToken(data.token);
    internalSetToken(data.token);
    setRestaurant(data.user);
    setUser(null);
  };

  const logout = async () => {
    try {
      await fetch(withBase('/api/auth/logout'), {
        method: 'POST'
      });
    } catch (error) {
      console.warn('Error during logout request', error);
    } finally {
      clearAuthToken();
      internalSetToken(null);
      setUser(null);
      setRestaurant(null);
    }
  };

  const restaurantLogout = async () => {
    try {
      await fetch(withBase('/api/auth/logout'), {
        method: 'POST'
      });
    } catch (error) {
      console.warn('Error during restaurant logout request', error);
    } finally {
      clearAuthToken();
      internalSetToken(null);
      setRestaurant(null);
      setUser(null);
    }
  };

  const value = {
    user,
    restaurant,
    loading,
    login,
    restaurantLogin,
    logout,
    restaurantLogout
  };

  return (
    <AuthContext.Provider value={value}>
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
