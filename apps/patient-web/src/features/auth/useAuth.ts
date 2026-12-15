"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getPatientProfile } from "@/features/profiles/services/patientProfileService";
import { getCurrentUser } from "./services/authService";
import {
  AUTH_SESSION_EVENT,
  AUTH_SESSION_KEY,
  clearStoredSession,
  saveStoredSession,
} from "./sessionStore";

export type SessionUser = {
  fullName: string;
  pid?: string;
};

const LOADING = "__loading__";
let hydrationPromise: Promise<void> | null = null;
let sessionMutationVersion = 0;

function readStoredSession(): SessionUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(AUTH_SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export function saveSession(user: SessionUser) {
  sessionMutationVersion += 1;
  const version = sessionMutationVersion;
  const existing = readStoredSession();
  const nextUser: SessionUser = {
    fullName: user.fullName,
    pid: user.pid ?? (existing?.fullName === user.fullName ? existing.pid : undefined),
  };
  saveStoredSession(nextUser);
  if (!nextUser.pid) {
    hydratePatientPid(nextUser.fullName, version);
  }
}

export function clearSession() {
  sessionMutationVersion += 1;
  clearStoredSession();
}

function hydratePatientPid(fullName: string, version: number) {
  void getPatientProfile()
    .then((profile) => {
      if (sessionMutationVersion !== version) return;
      saveStoredSession({
        fullName: profile.fullName || fullName,
        pid: profile.patientCode,
      });
    })
    .catch(() => undefined);
}

function subscribe(cb: () => void) {
  window.addEventListener(AUTH_SESSION_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(AUTH_SESSION_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useAuth() {
  const [isHydrated, setIsHydrated] = useState(false);
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(AUTH_SESSION_KEY),
    () => LOADING,
  );

  useEffect(() => {
    if (!hydrationPromise) {
      const startVersion = sessionMutationVersion;
      hydrationPromise = getCurrentUser()
        .then((user) => {
          if (sessionMutationVersion !== startVersion) return;
          if (user.role === "PATIENT") {
            const existing = readStoredSession();
            const cachedPid =
              existing?.fullName === user.name ? existing.pid : undefined;
            if (!existing || existing.fullName !== user.name) {
              saveStoredSession({
                fullName: user.name,
                pid: cachedPid,
              });
            }
            if (!cachedPid) {
              hydratePatientPid(user.name, startVersion);
            }
          } else {
            clearStoredSession();
          }
        })
        .catch(() => {
          if (sessionMutationVersion !== startVersion) return;
          clearStoredSession();
        });
    }

    void hydrationPromise.finally(() => setIsHydrated(true));
  }, []);

  const ready = raw !== LOADING && isHydrated;
  const user = useMemo<SessionUser | null>(() => {
    if (!ready || !raw) return null;
    try {
      return JSON.parse(raw) as SessionUser;
    } catch {
      return null;
    }
  }, [raw, ready]);

  return { user, ready };
}
