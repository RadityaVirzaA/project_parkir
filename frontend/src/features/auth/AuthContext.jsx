import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { createSessionController } from './session.js';

const AuthContext = createContext(null);
const maxTimeout = 2_147_483_647;

function getSessionStorage() {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function AuthProvider({ children }) {
  const [controller] = useState(() => createSessionController({ storage: getSessionStorage() }));
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);

  useEffect(() => {
    void controller.retrySession();
  }, [controller]);

  useEffect(() => {
    if (!state.expiresAt) return undefined;
    let timeout;

    function schedule() {
      window.clearTimeout(timeout);
      const remaining = state.expiresAt - Date.now();
      if (remaining <= 0) controller.expire();
      else timeout = window.setTimeout(schedule, Math.min(remaining, maxTimeout));
    }

    schedule();
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('pageshow', schedule);
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', schedule);
      window.removeEventListener('pageshow', schedule);
    };
  }, [controller, state.expiresAt]);

  const { api, signIn, signOut, retrySession } = controller;
  return (
    <AuthContext.Provider value={{ ...state, api, signIn, signOut, retrySession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
