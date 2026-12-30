'use client';

import { useEffect, useRef } from 'react';
import { authClient } from '@/lib/auth-client';

const INACTIVITY_MS = 25 * 60 * 1000;
const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'pointerdown'] as const;

export default function AuthInactivityGuard() {
  const timeoutRef = useRef<number | null>(null);
  const lastHeartbeatRef = useRef(0);

  useEffect(() => {
    let active = true;
    let signedIn = false;

    const logoutBecauseInactive = async () => {
      if (!active || !signedIn) return;
      await authClient.auth.signOut();
      window.location.assign('/');
    };

    const resetTimer = () => {
      if (!signedIn) return;
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => {
        void logoutBecauseInactive();
      }, INACTIVITY_MS);

      const now = Date.now();
      if (now - lastHeartbeatRef.current >= 60 * 1000) {
        lastHeartbeatRef.current = now;
        void authClient.auth.getSession().then(({ data }) => {
          if (active && data.session === null && signedIn) {
            signedIn = false;
            window.location.assign('/');
          }
        });
      }
    };

    const syncSession = async () => {
      const { data } = await authClient.auth.getSession();
      if (!active) return;
      signedIn = Boolean(data.session);
      if (signedIn) resetTimer();
    };

    void syncSession();
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, resetTimer, { passive: true });
    }

    const onAuthChange = () => {
      void syncSession();
    };
    window.addEventListener('auth-state-changed', onAuthChange);

    return () => {
      active = false;
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, resetTimer);
      }
      window.removeEventListener('auth-state-changed', onAuthChange);
    };
  }, []);

  return null;
}
