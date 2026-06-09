import { create } from 'zustand';
import { authApi, tokenStorage } from '../api/auth.api';
import type {
  User,
  LoginCredentials,
  MfaVerifyCredentials,
  MfaRequiredData,
} from '../types/auth.types';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  mfaPending: MfaRequiredData | null;
  error: string | null;

  // Actions
  login: (credentials: LoginCredentials) => Promise<{ requiresMfa: boolean }>;
  verifyMfa: (payload: MfaVerifyCredentials) => Promise<void>;
  logout: (allDevices?: boolean) => Promise<void>;
  refreshUser: () => Promise<void>;
  clearError: () => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  hydrateFromStorage: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: tokenStorage.getAccess(),
  isAuthenticated: !!tokenStorage.getAccess(),
  isLoading: false,
  mfaPending: null,
  error: null,

  // ---- Login ----
  login: async (credentials) => {
    set({ isLoading: true, error: null });
    try {
      const response = await authApi.login(credentials);

      if (response.status === 'mfa_required') {
        const mfaData = response.data as MfaRequiredData;
        set({ mfaPending: mfaData, isLoading: false });
        return { requiresMfa: true };
      }

      const successData = response.data as { accessToken: string; refreshToken: string; user: User };
      tokenStorage.setAccess(successData.accessToken);
      tokenStorage.setRefresh(successData.refreshToken);

      set({
        user: successData.user,
        accessToken: successData.accessToken,
        isAuthenticated: true,
        isLoading: false,
        mfaPending: null,
        error: null,
      });
      return { requiresMfa: false };
    } catch (err: any) {
      const message = err.response?.data?.message || 'Login failed. Please try again.';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  // ---- MFA Verify ----
  verifyMfa: async (payload) => {
    set({ isLoading: true, error: null });
    try {
      const response = await authApi.verifyMfa(payload);
      const successData = response.data as { accessToken: string; refreshToken: string; user?: User };

      tokenStorage.setAccess(successData.accessToken);
      if ((successData as any).refreshToken) {
        tokenStorage.setRefresh((successData as any).refreshToken);
      }

      // Fetch user profile
      const user = await authApi.me();

      set({
        user,
        accessToken: successData.accessToken,
        isAuthenticated: true,
        isLoading: false,
        mfaPending: null,
        error: null,
      });
    } catch (err: any) {
      const message = err.response?.data?.message || 'MFA verification failed.';
      set({ error: message, isLoading: false });
      throw err;
    }
  },

  // ---- Logout ----
  logout: async (allDevices = false) => {
    try {
      await authApi.logout(allDevices);
    } finally {
      tokenStorage.clear();
      set({
        user: null,
        accessToken: null,
        isAuthenticated: false,
        mfaPending: null,
        error: null,
      });
    }
  },

  // ---- Refresh user from API ----
  refreshUser: async () => {
    try {
      const user = await authApi.me();
      set({ user, isAuthenticated: true });
    } catch {
      tokenStorage.clear();
      set({ user: null, accessToken: null, isAuthenticated: false });
    }
  },

  // ---- Utility ----
  clearError: () => set({ error: null }),

  setTokens: (accessToken, refreshToken) => {
    if (!accessToken) {
      // Called by apiFetch on unrecoverable 401 — clear everything
      tokenStorage.clear();
      set({ accessToken: null, isAuthenticated: false, user: null, mfaPending: null });
      return;
    }
    tokenStorage.setAccess(accessToken);
    if (refreshToken) tokenStorage.setRefresh(refreshToken);
    set({ accessToken, isAuthenticated: true });
  },

  hydrateFromStorage: () => {
    const token = tokenStorage.getAccess();
    if (token) {
      set({ accessToken: token, isAuthenticated: true });
      get().refreshUser();
    }
  },
}));
