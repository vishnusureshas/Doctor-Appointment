import { useEffect } from 'react';
import { useDispatch, useStore } from 'react-redux';
import { authApi } from '../api/authApi';
import { usersApi } from '../api/usersApi';
import { bootFailed, bootSuccess, setBootAccessToken } from '../features/auth/authSlice';
import { clearSessionHint } from '../utils/sessionHint';

// Boot refresh (plan A7.1): POST /auth/refresh (httpOnly cookie) ->
// GET /users/me to restore the user -> authenticated, else guest.
//
// Single-flight: React 18 StrictMode runs effects twice in development. Both
// runs must share ONE refresh call (the backend rotates refresh tokens, so a
// duplicate request can revoke the session the other run is restoring).
let bootPromise = null;

function loadSession(dispatch) {
  if (!bootPromise) {
    bootPromise = (async () => {
      const refreshed = await dispatch(authApi.endpoints.refreshSession.initiate()).unwrap();
      const accessToken = refreshed?.data?.accessToken;
      if (!accessToken) throw new Error('No access token in refresh response');

      // /users/me needs the bearer token, but status must stay 'booting' until
      // the user is loaded; otherwise guards see authenticated + user=null and
      // bounce to /403 during the boot window.
      dispatch(setBootAccessToken(accessToken));

      const me = await dispatch(usersApi.endpoints.getMe.initiate()).unwrap();
      const user = me?.data ?? null;
      if (!user) throw new Error('No user in /users/me response');

      return { accessToken, user };
    })().finally(() => {
      bootPromise = null;
    });
  }
  return bootPromise;
}

export default function AuthBootstrapper() {
  const dispatch = useDispatch();
  const store = useStore();

  useEffect(() => {
    let cancelled = false;

    // Always attempt the boot refresh. A hint/cookie heuristic here caused
    // valid sessions to be logged out on reload whenever the hint was missing,
    // so the httpOnly refresh cookie is the single source of truth. The
    // backend answers "no session" with 200 + accessToken:null for guests.
    loadSession(dispatch)
      .then(({ accessToken, user }) => {
        if (!cancelled) dispatch(bootSuccess({ accessToken, user }));
      })
      .catch((error) => {
        if (cancelled) return;
        // A login may have completed while the boot refresh was in flight; do
        // not clear its hint or overwrite the authenticated status.
        if (store.getState().auth.status !== 'booting') return;
        if (error?.status === 401) clearSessionHint();
        dispatch(bootFailed());
      });

    return () => {
      cancelled = true;
    };
  }, [dispatch, store]);

  return null;
}
