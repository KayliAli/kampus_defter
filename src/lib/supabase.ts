import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
if (!url || !key) throw new Error('.env içinde Supabase adresi veya anahtarı eksik');

// SecureStore değerleri küçük tutulmalı; oturum parçalara bölünür.
const SIZE = 1800;
const storage = {
  async getItem(k: string) {
    const n = Number(await SecureStore.getItemAsync(`${k}.n`));
    if (!n || !Number.isFinite(n) || n < 0) return null;
    const parts = await Promise.all(
      Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`)),
    );
    return parts.some((p) => p === null) ? null : parts.join('');
  },
  async setItem(k: string, v: string) {
    const prevCount = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    const n = Math.ceil(v.length / SIZE);
    for (let i = 0; i < n; i++) {
      await SecureStore.setItemAsync(`${k}.${i}`, v.slice(i * SIZE, (i + 1) * SIZE));
    }
    await SecureStore.setItemAsync(`${k}.n`, String(n));
    for (let i = n; i < prevCount; i++) {
      await SecureStore.deleteItemAsync(`${k}.${i}`);
    }
  },
  async removeItem(k: string) {
    const n = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    await SecureStore.deleteItemAsync(`${k}.n`);
    for (let i = 0; i < n; i++) {
      await SecureStore.deleteItemAsync(`${k}.${i}`);
    }
  },
};

export const supabase = createClient(url, key, {
  auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
