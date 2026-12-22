import * as Auth from 'expo-auth-session';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../lib/supabase';
import type { ApiResponse, MailConnectionStatus, MailItem } from '../types/models';

WebBrowser.maybeCompleteAuthSession();

const google = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
};
const KEY = 'gmail';

type StoredToken = {
  access: string;
  refresh?: string;
  expires_at: number;
};

export type MailSyncResult = {
  warning: string;
  mock: MailItem[];
  errorCode?: string;
};

const getClientId = (): string => {
  const id = process.env.EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID?.trim();
  if (!id) {
    throw new Error('Google OAuth istemci kimliği (.env) tanımlı değil.');
  }
  return id;
};

const saveToken = (t: Auth.TokenResponse, previousRefresh?: string) => {
  const issuedAt = t.issuedAt ?? Math.floor(Date.now() / 1000);
  const payload: StoredToken = {
    access: t.accessToken,
    refresh: t.refreshToken ?? previousRefresh,
    expires_at: (issuedAt + (t.expiresIn ?? 3600)) * 1000,
  };
  return SecureStore.setItemAsync(KEY, JSON.stringify(payload));
};

async function readStoredToken(): Promise<StoredToken | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredToken>;
    if (!parsed?.access || typeof parsed.expires_at !== 'number') {
      await forget();
      return null;
    }
    return {
      access: parsed.access,
      refresh: parsed.refresh,
      expires_at: parsed.expires_at,
    };
  } catch {
    await forget();
    return null;
  }
}

export async function forget(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Silme hatası oturum çıkışını engellemez.
  }
}

export async function getMailConnectionStatus(): Promise<MailConnectionStatus> {
  const t = await readStoredToken();
  if (!t) {
    return { connected: false, expired: false, expiresAt: null, hasRefreshToken: false };
  }
  const expired = Date.now() >= t.expires_at - 60000;
  return {
    connected: true,
    expired,
    expiresAt: t.expires_at,
    hasRefreshToken: Boolean(t.refresh),
  };
}

export async function connect(): Promise<boolean> {
  const clientId = getClientId();
  const redirectUri = `com.googleusercontent.apps.${clientId.replace('.apps.googleusercontent.com', '')}:/oauthredirect`;
  const request = new Auth.AuthRequest({
    clientId,
    redirectUri,
    scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
    extraParams: { access_type: 'offline', prompt: 'consent' },
  });
  const r = await request.promptAsync(google);
  if (r.type !== 'success') return false;
  if (!r.params?.code || !request.codeVerifier) {
    throw new Error('OAuth yetkilendirme kodu alınamadı.');
  }
  const exchanged = await Auth.exchangeCodeAsync(
    {
      clientId,
      redirectUri,
      code: r.params.code,
      extraParams: { code_verifier: request.codeVerifier },
    },
    google,
  );
  await saveToken(exchanged);
  return true;
}

async function getValidToken(): Promise<string | null> {
  const t = await readStoredToken();
  if (!t) return null;
  if (Date.now() < t.expires_at - 60000) return t.access;
  if (!t.refresh) {
    throw new Error('Mail oturumu sona erdi. Ayarlar’dan tekrar bağlayın.');
  }
  try {
    const clientId = getClientId();
    const refreshed = await Auth.refreshAsync({ clientId, refreshToken: t.refresh }, google);
    await saveToken(refreshed, t.refresh);
    return refreshed.accessToken;
  } catch {
    throw new Error('Mail oturumu yenilenemedi. Ayarlar’dan tekrar bağlayın.');
  }
}

export async function sync(): Promise<MailSyncResult> {
  try {
    const p = await supabase.from('profiles').select('mail_sync_enabled').single();
    if (p.error) {
      return { warning: 'Mail ayarları okunamadı.', mock: [], errorCode: 'profile' };
    }
    if (!p.data?.mail_sync_enabled) {
      return { warning: '', mock: [] };
    }
    const access_token = await getValidToken();
    if (!access_token) {
      return {
        warning: 'Mail bağlı değil. Ayarlar’dan bağlayın.',
        mock: [],
        errorCode: 'token_missing',
      };
    }
    const { data, error } = await supabase.functions.invoke<ApiResponse<MailItem[]>>('sync-mails', {
      body: { access_token },
    });
    if (error) throw error;
    if (!data) {
      return { warning: 'Mail servisinden yanıt alınamadı.', mock: [], errorCode: 'empty' };
    }
    return {
      warning: data.message ?? '',
      mock: !data.ok && Array.isArray(data.data) ? data.data : [],
      errorCode: data.error_code,
    };
  } catch (e) {
    return { warning: (e as Error).message, mock: [], errorCode: 'sync' };
  }
}
