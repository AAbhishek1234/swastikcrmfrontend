import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { DEVICE_BLOCKED_KEY, LAPTOP_ONLY_CODE } from '../../device';
import Cookies from 'js-cookie';

import type { UserState } from '../../api';
export type { UserState };

export interface AuthState {
  user: UserState | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
}

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5000';

const getInitialToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  return Cookies.get('token') || null;
};

// ── Thunks ────────────────────────────────────────────────────────────────

export const verifySession = createAsyncThunk<UserState, void, { rejectValue: string }>(
  'auth/verifySession',
  async (_, { rejectWithValue }) => {
    const token = Cookies.get('token');
    const res = await fetch(`${BACKEND_URL}/api/auth/me`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        ...(token && { 'Authorization': `Bearer ${token}` }),
      },
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      // Outside the office network: the CRM layout sends the user to /login, which explains why
      if (err?.error?.details?.code === 'OFFICE_NETWORK_ONLY') sessionStorage.setItem('crm-network-blocked', '1');
      // An agent on a phone or tablet: the login page explains that agents use a laptop
      if (err?.error?.details?.code === LAPTOP_ONLY_CODE) sessionStorage.setItem(DEVICE_BLOCKED_KEY, '1');
      return rejectWithValue(err?.error?.message || 'Session invalid');
    }

    const data = await res.json();
    return data.data.user as UserState;
  }
);

export const loginUser = createAsyncThunk<
  { user: UserState; token: string },
  { username: string; password: string },
  { rejectValue: string }
>(
  'auth/loginUser',
  async ({ username, password }, { rejectWithValue }) => {
    const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username, password }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return rejectWithValue(err?.error?.message || 'Login failed');
    }

    const data = await res.json();
    return data.data as { user: UserState; token: string };
  }
);

// ── Slice ─────────────────────────────────────────────────────────────────

const initialState: AuthState = {
  user: null,
  token: getInitialToken(),
  isAuthenticated: false,
  loading: true,
  error: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout: (state) => {
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
      state.loading = false;
      state.error = null;
      Cookies.remove('token');
    },
    clearError: (state) => {
      state.error = null;
    },
    setUser: (state, action: PayloadAction<UserState>) => {
      state.user = action.payload;
    },
  },
  extraReducers: (builder) => {
    // verifySession
    builder
      .addCase(verifySession.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(verifySession.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.user = action.payload;
      })
      .addCase(verifySession.rejected, (state) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.user = null;
        state.token = null;
        Cookies.remove('token');
      });

    // loginUser
    builder
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.error = null;
        Cookies.set('token', action.payload.token, { expires: 1, sameSite: 'lax' });
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.isAuthenticated = false;
        state.user = null;
        state.token = null;
        state.error = action.payload ?? 'Login failed';
      });
  },
});

export const { logout, clearError, setUser } = authSlice.actions;
export default authSlice.reducer;
