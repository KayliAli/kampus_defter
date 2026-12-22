import { Link } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { supabase } from '../../src/lib/supabase';
import { COLORS, ui } from '../../src/lib/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(job: () => Promise<void>) {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      Alert.alert('İşlem tamamlanamadı', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const signIn = () =>
    run(async () => {
      const cleanEmail = email.trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Geçerli bir e-posta adresi girin.');
      }
      if (!password) {
        throw new Error('Şifrenizi girin.');
      }
      const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error) throw error;
    });

  const sendCode = () =>
    run(async () => {
      const cleanEmail = email.trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Önce geçerli e-posta adresinizi girin.');
      }
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
      if (error) throw error;
      setReset(true);
      setPassword('');
      setCode('');
      Alert.alert('Kod gönderildi', 'E-postandaki kodu ve yeni şifreni gir.');
    });

  const changePassword = () =>
    run(async () => {
      const cleanEmail = email.trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('Geçerli bir e-posta adresi girin.');
      }
      if (!code.trim()) {
        throw new Error('E-postana gönderilen doğrulama kodunu gir.');
      }
      if (password.length < 6) {
        throw new Error('Şifre en az 6 karakter olmalı.');
      }
      const v = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: code.trim(),
        type: 'recovery',
      });
      if (v.error) throw v.error;
      const u = await supabase.auth.updateUser({ password });
      if (u.error) throw u.error;
      setReset(false);
      setCode('');
      setPassword('');
      Alert.alert('Başarılı', 'Şifren güncellendi.');
    });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.surface }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[ui.page, { flexGrow: 1, flex: undefined }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 4, marginBottom: 8 }}>
          <Text style={ui.title}>Kampüs</Text>
          <Text style={ui.subtitle}>
            {reset ? 'E-postana gelen kod ile şifreni sıfırla.' : 'Ders programı, görev, not ve mail takibin tek yerde.'}
          </Text>
        </View>
        <TextInput
          style={ui.input}
          placeholder="E-posta"
          placeholderTextColor={COLORS.muted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />
        {reset && (
          <TextInput
            style={ui.input}
            placeholder="E-postadaki doğrulama kodu"
            placeholderTextColor={COLORS.muted}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
          />
        )}
        <TextInput
          style={ui.input}
          placeholder={reset ? 'Yeni şifre (en az 6 karakter)' : 'Şifre'}
          placeholderTextColor={COLORS.muted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        <Pressable
          style={[ui.button, busy && ui.buttonDisabled]}
          disabled={busy}
          onPress={reset ? changePassword : signIn}
        >
          <Text style={ui.buttonText}>
            {busy ? 'Bekleyin…' : reset ? 'Şifreyi değiştir' : 'Giriş yap'}
          </Text>
        </Pressable>
        <Pressable
          disabled={busy}
          onPress={
            reset
              ? () => {
                  setReset(false);
                  setCode('');
                  setPassword('');
                }
              : sendCode
          }
        >
          <Text style={ui.link}>{reset ? 'Girişe dön' : 'Şifremi unuttum'}</Text>
        </Pressable>
        <Link href="/register" style={ui.link}>
          Hesap oluştur
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
