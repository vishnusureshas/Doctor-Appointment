import { createSlice } from '@reduxjs/toolkit';

// Session state (plan §7.2): access token lives in MEMORY ONLY — never
// localStorage/sessionStorage (doc §111: XSS must not read tokens).
// status: 'booting' | 'guest' | 'authenticated'
// sessionEpoch increments whenever a session is established or cleared. Async
// requests capture it so a stale boot/refresh response cannot overwrite or
// clear a session created after the request started.
const initialState = { status: 'booting', accessToken: null, user: null, sessionEpoch: 0 };

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    // Store a rotated token without flipping status: used by the 401 retry
    // path while an authenticated session stays authenticated.
    setAccessToken: (state, { payload }) => {
      state.accessToken = payload;
    },
    // Boot token must not overwrite a session created by a manual login while
    // the boot refresh was still in flight.
    setBootAccessToken: (state, { payload }) => {
      if (state.status === 'booting') state.accessToken = payload;
    },
    setSession: (state, { payload }) => {
      state.accessToken = payload.accessToken;
      state.user = payload.user ?? null;
      state.status = 'authenticated';
      state.sessionEpoch += 1;
    },
    setUser: (state, { payload }) => {
      state.user = { ...(state.user ?? {}), ...payload };
    },
    // Logout / failed refresh must land on 'guest', not 'booting': there is no
    // second boot pass, so 'booting' would leave guards stuck on the loader.
    clearSession: (state) => {
      state.status = 'guest';
      state.accessToken = null;
      state.user = null;
      state.sessionEpoch += 1;
    },
    // Boot results may arrive after a manual login/logout. Only apply them if
    // the app is still booting, so a slow refresh cannot wipe a fresh session.
    bootSuccess: (state, { payload }) => {
      if (state.status !== 'booting') return;
      state.accessToken = payload.accessToken;
      state.user = payload.user ?? null;
      state.status = 'authenticated';
      state.sessionEpoch += 1;
    },
    bootFailed: (state) => {
      if (state.status !== 'booting') return;
      state.status = 'guest';
      state.accessToken = null;
      state.user = null;
      state.sessionEpoch += 1;
    },
  },
});

export const {
  setAccessToken,
  setBootAccessToken,
  setSession,
  setUser,
  clearSession,
  bootSuccess,
  bootFailed,
} = authSlice.actions;
export default authSlice.reducer;
