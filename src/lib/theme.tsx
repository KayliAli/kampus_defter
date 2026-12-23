import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { applyThemeMode, type ThemeMode } from './ui';

type ThemeContextValue = {
  mode: ThemeMode;
  ready: boolean;
  storageError: string | null;
  setMode: (mode: ThemeMode) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_STORAGE_KEY = 'app-theme-mode';

async function readSavedMode() {
  if (Platform.OS === 'web') {
    return typeof globalThis.localStorage === 'undefined'
      ? null
      : globalThis.localStorage.getItem(THEME_STORAGE_KEY);
  }
  return SecureStore.getItemAsync(THEME_STORAGE_KEY);
}

async function persistMode(mode: ThemeMode) {
  if (Platform.OS === 'web') {
    if (typeof globalThis.localStorage === 'undefined') {
      throw new Error('Tarayıcı yerel depolaması kullanılamıyor.');
    }
    globalThis.localStorage.setItem(THEME_STORAGE_KEY, mode);
    return;
  }
  await SecureStore.setItemAsync(THEME_STORAGE_KEY, mode);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadMode = async () => {
      try {
        const savedMode = await readSavedMode();
        if (active && (savedMode === 'light' || savedMode === 'dark')) {
          applyThemeMode(savedMode);
          setModeState(savedMode);
        }
      } catch (error) {
        if (active) {
          setStorageError(
            error instanceof Error ? error.message : 'Tema tercihi cihazdan okunamadı.',
          );
        }
      } finally {
        if (active) setReady(true);
      }
    };
    void loadMode();
    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback(
    async (nextMode: ThemeMode) => {
      const previousMode = mode;
      applyThemeMode(nextMode);
      setModeState(nextMode);
      setStorageError(null);
      try {
        await persistMode(nextMode);
      } catch (error) {
        applyThemeMode(previousMode);
        setModeState(previousMode);
        const message =
          error instanceof Error ? error.message : 'Tema tercihi cihaza kaydedilemedi.';
        setStorageError(message);
        throw new Error(`Tema tercihi kaydedilemedi: ${message}`);
      }
    },
    [mode],
  );

  return (
    <ThemeContext.Provider value={{ mode, ready, storageError, setMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme, ThemeProvider içinde kullanılmalıdır.');
  return value;
}
