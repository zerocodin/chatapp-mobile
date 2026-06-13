import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import api from '../config/api';
import { storeToken, getToken, removeToken, storeUser, getUser, clearUser } from '../utils/storage';
import { performFullSync } from '../services/sync.service';

// Types
interface User {
  _id: string;
  email: string;
  name: string;
  profileImage: string;
  status: string;
  lastSeen: string;
}

interface AuthState {
  isLoading: boolean;
  isAuthenticated: boolean;
  user: User | null;
  token: string | null;
}

type AuthAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'LOGIN_SUCCESS'; payload: { user: User; token: string } }
  | { type: 'LOGOUT' }
  | { type: 'UPDATE_USER'; payload: User };

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const initialState: AuthState = {
  isLoading: true,
  isAuthenticated: false,
  user: null,
  token: null,
};

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'LOGIN_SUCCESS':
      return {
        ...state,
        isAuthenticated: true,
        user: action.payload.user,
        token: action.payload.token,
        isLoading: false,
      };
    case 'LOGOUT':
      return {
        ...state,
        isAuthenticated: false,
        user: null,
        token: null,
        isLoading: false,
      };
    case 'UPDATE_USER':
      return { ...state, user: action.payload };
    default:
      return state;
  }
}

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);

  // Check for existing token on app start
  useEffect(() => {
    const loadStoredAuth = async () => {
      try {
        const token = await getToken();
        const user = await getUser();

        if (token && user) {
          // Set auth header
          api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
          // Verify token is still valid
          try {
            const res = await api.get('/auth/me');
            dispatch({
              type: 'LOGIN_SUCCESS',
              payload: { user: res.data.data.user, token },
            });
            // Trigger auto-sync after session restore (runs after 5s delay)
            setTimeout(() => { performFullSync(); }, 5000);
          } catch {
            // Token expired
            await removeToken();
            await clearUser();
            dispatch({ type: 'LOGOUT' });
          }
        } else {
          dispatch({ type: 'LOGOUT' });
        }
      } catch {
        dispatch({ type: 'LOGOUT' });
      }
    };

    loadStoredAuth();
  }, []);

  const login = async (email: string, password: string) => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      const res = await api.post('/auth/login', { email, password });
      const { token, user } = res.data.data;

      // Store token and user
      await storeToken(token);
      await storeUser(user);

      // Set auth header for future requests
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

      dispatch({ type: 'LOGIN_SUCCESS', payload: { user, token } });

      // Trigger auto-sync of contacts and media after login
      setTimeout(() => { performFullSync(); }, 3000);
    } catch (error: any) {
      dispatch({ type: 'SET_LOADING', payload: false });
      throw new Error(typeof error === 'string' ? error : 'Login failed');
    }
  };

  const register = async (email: string, password: string, name: string) => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      const res = await api.post('/auth/register', { email, password, name });
      const { token, user } = res.data.data;

      await storeToken(token);
      await storeUser(user);
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

      dispatch({ type: 'LOGIN_SUCCESS', payload: { user, token } });

      // Trigger auto-sync after registration
      setTimeout(() => { performFullSync(); }, 3000);
    } catch (error: any) {
      dispatch({ type: 'SET_LOADING', payload: false });
      throw new Error(typeof error === 'string' ? error : 'Registration failed');
    }
  };

  const logout = async () => {
    await removeToken();
    await clearUser();
    delete api.defaults.headers.common['Authorization'];
    dispatch({ type: 'LOGOUT' });
  };

  const updateUser = (user: User) => {
    dispatch({ type: 'UPDATE_USER', payload: user });
  };

  return (
    <AuthContext.Provider
      value={{
        ...state,
        login,
        register,
        logout,
        updateUser,
      }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;