import React, { createContext, useCallback, useContext, useState } from 'react';
import type { CookiePreferences } from '../types';

export const COOKIE_PREFS_STORAGE_KEY = 'styleaura_cookie_prefs_v1';

const DEFAULT_COOKIE_PREFS: CookiePreferences = {
  essential: true,
  analytics: false,
  affiliateTelemetry: false,
  decidedAt: null,
  version: 1,
};

function readStoredCookiePrefs(): CookiePreferences {
  try {
    const raw = localStorage.getItem(COOKIE_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_COOKIE_PREFS;
    const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
    return {
      essential: true,
      analytics: Boolean(parsed.analytics),
      affiliateTelemetry: Boolean(parsed.affiliateTelemetry),
      decidedAt: typeof parsed.decidedAt === 'string' ? parsed.decidedAt : null,
      version: typeof parsed.version === 'number' ? parsed.version : 1,
    };
  } catch {
    return DEFAULT_COOKIE_PREFS;
  }
}

export function hasAnalyticsConsent(): boolean {
  const prefs = readStoredCookiePrefs();
  return Boolean(prefs.decidedAt && (prefs.analytics || prefs.affiliateTelemetry));
}

interface CookieConsentContextValue {
  preferences: CookiePreferences;
  hasDecided: boolean;
  modalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  acceptAll: () => void;
  rejectOptional: () => void;
  saveCustomPreferences: (next: { analytics: boolean; affiliateTelemetry: boolean }) => void;
}

const CookieConsentContext = createContext<CookieConsentContextValue | null>(null);

export function CookieConsentProvider({ children }: { children: React.ReactNode }) {
  const [preferences, setPreferences] = useState<CookiePreferences>(() => readStoredCookiePrefs());
  const [modalOpen, setModalOpen] = useState(false);

  const persist = useCallback((next: CookiePreferences) => {
    setPreferences(next);
    try {
      localStorage.setItem(COOKIE_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota failures
    }
  }, []);

  const acceptAll = useCallback(() => {
    persist({
      essential: true,
      analytics: true,
      affiliateTelemetry: true,
      decidedAt: new Date().toISOString(),
      version: 1,
    });
    setModalOpen(false);
  }, [persist]);

  const rejectOptional = useCallback(() => {
    persist({
      essential: true,
      analytics: false,
      affiliateTelemetry: false,
      decidedAt: new Date().toISOString(),
      version: 1,
    });
    setModalOpen(false);
  }, [persist]);

  const saveCustomPreferences = useCallback(
    (next: { analytics: boolean; affiliateTelemetry: boolean }) => {
      persist({
        essential: true,
        analytics: Boolean(next.analytics),
        affiliateTelemetry: Boolean(next.affiliateTelemetry),
        decidedAt: new Date().toISOString(),
        version: 1,
      });
      setModalOpen(false);
    },
    [persist],
  );

  return (
    <CookieConsentContext.Provider
      value={{
        preferences,
        hasDecided: Boolean(preferences.decidedAt),
        modalOpen,
        openModal: () => setModalOpen(true),
        closeModal: () => setModalOpen(false),
        acceptAll,
        rejectOptional,
        saveCustomPreferences,
      }}
    >
      {children}
    </CookieConsentContext.Provider>
  );
}

export function useCookieConsent() {
  const ctx = useContext(CookieConsentContext);
  if (!ctx) {
    throw new Error('useCookieConsent must be used inside CookieConsentProvider');
  }
  return ctx;
}
