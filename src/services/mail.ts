import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import type { MailAccount, MailItem } from '../types/models';

const gmailReadScope = 'https://www.googleapis.com/auth/gmail.readonly';

type StoredToken = {
  access: string;
  expires_at: number;
};

export type AccountSyncResult = {
  ok: boolean;
  account_id: string;
  synced_count: number;
  new_last_sync_at: string | null;
  error_code?: string;
  message: string;
  has_more?: boolean;
};

export type MailSyncResult = {
  warning: string;
  mock: MailItem[];
  errorCode?: string;
  results: AccountSyncResult[];
};

const secureKey = (accountId: string) => `mail-token-${accountId}`;
const tokenIndexKey = 'mail-token-account-ids';

async function configureGoogleSignIn(accountName?: string) {
  if (Platform.OS !== 'android') {
    throw new Error('Gerçek Gmail bağlantısı şu anda yalnızca Android uygulamasında kullanılabilir.');
  }
  let googleSignIn;
  try {
    googleSignIn = await import('@react-native-google-signin/google-signin');
  } catch (error) {
    throw new Error(
      `Google Sign-In yerel modülü yüklenemedi. Gmail için Expo Go yerine Android geliştirme derlemesi kullanın. ${(error as Error).message}`,
    );
  }
  googleSignIn.GoogleSignin.configure({
    scopes: [gmailReadScope],
    ...(accountName ? { accountName } : {}),
  });
  return googleSignIn;
}

async function updateTokenIndex(accountId: string, add: boolean) {
  const raw = await SecureStore.getItemAsync(tokenIndexKey);
  const ids = raw ? (JSON.parse(raw) as string[]) : [];
  const next = add
    ? [...new Set([...ids, accountId])]
    : ids.filter((id) => id !== accountId);
  if (next.length) await SecureStore.setItemAsync(tokenIndexKey, JSON.stringify(next));
  else await SecureStore.deleteItemAsync(tokenIndexKey);
}

async function saveToken(accountId: string, accessToken: string) {
  const payload: StoredToken = { access: accessToken, expires_at: Date.now() + 55 * 60 * 1000 };
  await SecureStore.setItemAsync(secureKey(accountId), JSON.stringify(payload));
  await updateTokenIndex(accountId, true);
}

async function readStoredToken(accountId: string): Promise<StoredToken | null> {
  const raw = await SecureStore.getItemAsync(secureKey(accountId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredToken>;
    if (!parsed.access || typeof parsed.expires_at !== 'number') throw new Error('Invalid mail token.');
    return {
      access: parsed.access,
      expires_at: parsed.expires_at,
    };
  } catch {
    await forget(accountId);
    return null;
  }
}

export async function forget(accountId?: string): Promise<void> {
  if (accountId) {
    await SecureStore.deleteItemAsync(secureKey(accountId));
    await updateTokenIndex(accountId, false);
    return;
  }
  const raw = await SecureStore.getItemAsync(tokenIndexKey);
  const ids = raw ? (JSON.parse(raw) as string[]) : [];
  await Promise.all(ids.map((id) => SecureStore.deleteItemAsync(secureKey(id))));
  await SecureStore.deleteItemAsync(tokenIndexKey);
}

export async function listMailAccounts(): Promise<MailAccount[]> {
  const { data, error } = await supabase
    .from('mail_accounts')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as MailAccount[];
}

export async function addMockAccount(email: string, label: string): Promise<MailAccount> {
  const cleanEmail = email.trim();
  const cleanLabel = label.trim();
  if (!cleanEmail || !cleanLabel) throw new Error('Hesap e-postası ve etiketi gereklidir.');
  const { data, error } = await supabase
    .from('mail_accounts')
    .insert({
      email: cleanEmail,
      label: cleanLabel,
      provider: 'mock',
      sync_enabled: true,
      status: 'active',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as MailAccount;
}

export async function connectGmailAccount(
  label: string,
  existingAccount?: MailAccount,
): Promise<MailAccount | null> {
  const cleanLabel = label.trim();
  if (!cleanLabel) throw new Error('Hesap etiketi gereklidir.');
  const { GoogleSignin, isSuccessResponse } = await configureGoogleSignIn(existingAccount?.email);
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return null;
  if (!response.data.scopes.includes(gmailReadScope)) {
    throw new Error('Gmail salt okunur izni verilmedi.');
  }
  const accountEmail = response.data.user.email.trim();
  if (!accountEmail) throw new Error('OAuth hesabından e-posta adresi alınamadı.');
  if (existingAccount && existingAccount.email.toLowerCase() !== accountEmail.toLowerCase()) {
    throw new Error('Yeniden bağlanan Gmail hesabı kayıtlı hesapla eşleşmiyor.');
  }
  const existingAccounts = await listMailAccounts();
  const duplicate = existingAccounts.find((account) =>
    account.provider === 'gmail' &&
    account.email.toLowerCase() === accountEmail.toLowerCase() &&
    account.id !== existingAccount?.id,
  );
  if (duplicate) {
    throw new Error('Bu Gmail hesabı zaten bağlı. Mevcut hesap kartından yeniden bağlayın.');
  }

  let account = existingAccount;
  if (account) {
    const { data, error } = await supabase
      .from('mail_accounts')
      .update({ email: accountEmail, label: cleanLabel, provider: 'gmail', status: 'active', sync_enabled: true })
      .eq('id', account.id)
      .select('*')
      .single();
    if (error) throw error;
    account = data as MailAccount;
  } else {
    const { data, error } = await supabase
      .from('mail_accounts')
      .insert({
        email: accountEmail,
        label: cleanLabel,
        provider: 'gmail',
        sync_enabled: true,
        status: 'active',
      })
      .select('*')
      .single();
    if (error) throw error;
    account = data as MailAccount;
  }
  try {
    const { accessToken } = await GoogleSignin.getTokens();
    if (!accessToken) throw new Error('Google tarafından erişim jetonu alınamadı.');
    await saveToken(account.id, accessToken);
  } catch (error) {
    let cleanupMessage = '';
    try {
      await forget(account.id);
    } catch (cleanupError) {
      cleanupMessage = ` Jeton temizlenemedi: ${(cleanupError as Error).message}`;
    }
    if (!existingAccount) {
      const { error: deleteError } = await supabase.from('mail_accounts').delete().eq('id', account.id);
      if (deleteError) cleanupMessage += ` Hesap kaydı temizlenemedi: ${deleteError.message}`;
    } else {
      const { error: statusError } = await supabase
        .from('mail_accounts')
        .update({ status: 'needs_reauth' })
        .eq('id', account.id);
      if (statusError) cleanupMessage += ` Hesap durumu güncellenemedi: ${statusError.message}`;
    }
    if (cleanupMessage) throw new Error(`${(error as Error).message}${cleanupMessage}`);
    throw error;
  }
  return account;
}

export async function getMailTokenStatus(accountId: string) {
  const token = await readStoredToken(accountId);
  return {
    connected: Boolean(token),
    expired: Boolean(token && Date.now() >= token.expires_at - 60000),
    expiresAt: token?.expires_at ?? null,
  };
}

function reauthError(message: string, code = 'token_expired') {
  return Object.assign(new Error(message), { code });
}

async function refreshGmailToken(account: MailAccount, previousAccess: string): Promise<string> {
  const { GoogleSignin } = await configureGoogleSignIn(account.email);
  let response;
  try {
    response = await GoogleSignin.signInSilently();
  } catch (error) {
    throw reauthError(`Google oturumu sessizce yenilenemedi: ${(error as Error).message}`, 'token_refresh_failed');
  }
  if (response.type !== 'success') {
    throw reauthError('Google oturumu sona erdi. Gmail hesabını yeniden bağlayın.', 'token_refresh_failed');
  }
  if (!response.data.scopes.includes(gmailReadScope)) {
    throw reauthError('Gmail salt okunur izni yenilenemedi. Hesabı yeniden bağlayın.', 'token_refresh_failed');
  }
  if (response.data.user.email.toLowerCase() !== account.email.toLowerCase()) {
    throw reauthError('Cihazda farklı bir Google hesabı açık. Gmail hesabını yeniden bağlayın.', 'token_account_mismatch');
  }
  try {
    await GoogleSignin.clearCachedAccessToken(previousAccess);
    const { accessToken } = await GoogleSignin.getTokens();
    if (!accessToken) throw new Error('Google tarafından erişim jetonu alınamadı.');
    await saveToken(account.id, accessToken);
    return accessToken;
  } catch (error) {
    throw reauthError(`Google erişim jetonu yenilenemedi: ${(error as Error).message}`, 'token_refresh_failed');
  }
}

async function getValidToken(account: MailAccount): Promise<string> {
  if (account.provider !== 'gmail') {
    throw Object.assign(new Error('Bu posta sağlayıcısı uygulamada etkin değil.'), { code: 'unsupported_provider' });
  }
  const token = await readStoredToken(account.id);
  if (!token) throw Object.assign(new Error('Mail bağlantısı yok. Yeniden bağlayın.'), { code: 'token_missing' });
  if (Date.now() < token.expires_at - 60000) return token.access;
  return refreshGmailToken(account, token.access);
}

async function syncAccount(account: MailAccount): Promise<AccountSyncResult> {
  try {
    const invoke = (accessToken: string | null) =>
      supabase.functions.invoke<AccountSyncResult & { ok: boolean }>('sync-mails', {
        body: {
          account_id: account.id,
          provider: account.provider,
          access_token: accessToken,
          since: account.last_mail_sync_at,
        },
      });
    let accessToken = account.provider === 'mock' ? null : await getValidToken(account);
    let { data, error } = await invoke(accessToken);
    if (error) throw error;
    if (!data) throw new Error('Mail servisinden yanıt alınamadı.');
    if (!data.ok && data.error_code === 'token_expired' && account.provider === 'gmail') {
      if (!accessToken) throw reauthError('Gmail erişim jetonu bulunamadı.', 'token_missing');
      accessToken = await refreshGmailToken(account, accessToken);
      ({ data, error } = await invoke(accessToken));
      if (error) throw error;
      if (!data) throw new Error('Mail servisinden yanıt alınamadı.');
    }
    let total = data.synced_count ?? 0;
    for (let round = 1; data.ok && data.has_more && round < 5; round++) {
      ({ data, error } = await invoke(accessToken));
      if (error) throw error;
      if (!data) throw new Error('Mail servisinden yanıt alınamadı.');
      total += data.synced_count ?? 0;
    }
    const status = data.ok
      ? 'active'
      : data.error_code === 'token_expired' || data.error_code === 'token_missing'
        ? 'needs_reauth'
        : 'error';
    const update = await supabase.from('mail_accounts').update({ status }).eq('id', account.id);
    if (update.error) throw update.error;
    return {
      ok: data.ok,
      account_id: account.id,
      synced_count: total,
      new_last_sync_at: data.new_last_sync_at ?? null,
      error_code: data.error_code,
      message: data.message ?? '',
    };
  } catch (error) {
    const code = (error as { code?: string }).code ?? 'sync';
    const status = ['token_expired', 'token_missing', 'token_refresh_failed', 'token_account_mismatch'].includes(code)
      ? 'needs_reauth'
      : 'error';
    const update = await supabase.from('mail_accounts').update({ status }).eq('id', account.id);
    const message = (error as Error).message;
    return {
      ok: false,
      account_id: account.id,
      synced_count: 0,
      new_last_sync_at: null,
      error_code: update.error ? 'status_update' : code,
      message: update.error ? `${message} (${update.error.message})` : message,
    };
  }
}

let activeSync: Promise<AccountSyncResult[]> | null = null;

export async function syncEnabledAccounts(): Promise<AccountSyncResult[]> {
  if (activeSync) return activeSync;
  activeSync = (async () => {
    const accounts = await listMailAccounts();
    const results: AccountSyncResult[] = [];
    for (const account of accounts) {
      if (!account.sync_enabled || (account.status === 'needs_reauth' && account.provider !== 'mock')) continue;
      results.push(await syncAccount(account));
    }
    return results;
  })();
  try {
    return await activeSync;
  } finally {
    activeSync = null;
  }
}

export async function sync(): Promise<MailSyncResult> {
  try {
    const results = await syncEnabledAccounts();
    const failed = results.filter((result) => !result.ok);
    return {
      warning: failed.map(({ message }) => message).filter(Boolean).join('\n'),
      mock: [],
      errorCode: failed[0]?.error_code,
      results,
    };
  } catch (error) {
    return {
      warning: (error as Error).message,
      mock: [],
      errorCode: 'accounts',
      results: [],
    };
  }
}
