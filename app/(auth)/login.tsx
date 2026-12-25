import { Link } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { feedback } from '../../src/lib/feedback';
import { useTheme } from '../../src/lib/theme';
import { supabase } from '../../src/lib/supabase';
import { COLORS, ui } from '../../src/lib/ui';

export default function Login() {
  useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [reset, setReset] = useState(false);
  const [busy, setBusy] = useState(false);

  async function run(job: () => Promise<void>) {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      feedback.show('İşlem tamamlanamadı', (e as Error).message, 'error');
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
      feedback.show('Kod gönderildi', 'E-postandaki kodu ve yeni şifreni gir.', 'success');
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
      feedback.show('Başarılı', 'Şifren güncellendi.', 'success');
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
        <View style={{ alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Image
            source={require('../../assets/uygulama_logo.png')}
            style={{ width: 180, height: 170 }}
            resizeMode="contain"
            accessibilityLabel="Kampüs Defter logosu"
          />
          <Text style={[ui.subtitle, { textAlign: 'center' }]}>
            {reset
              ? 'E-postana gelen kod ile şifreni sıfırla.'
              : 'Ders programın, görevlerin ve notların tek yerde.'}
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
        <View style={ui.passwordInput}>
          <TextInput
            style={ui.passwordTextInput}
            placeholder={reset ? 'Yeni şifre (en az 6 karakter)' : 'Şifre'}
            placeholderTextColor={COLORS.muted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
            accessibilityState={{ selected: showPassword }}
            hitSlop={8}
            onPress={() => setShowPassword((visible) => !visible)}
            style={ui.passwordVisibilityButton}
          >
            <Ionicons
              name={showPassword ? 'eye-outline' : 'eye-off-outline'}
              size={21}
              color={COLORS.muted}
            />
          </Pressable>
        </View>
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
        <Link href="/privacy" style={[ui.link, { paddingTop: 0 }]}>
          Gizlilik ve KVKK
        </Link>
        <Text style={[ui.subtitle, { fontWeight: '300', textAlign: 'center', marginTop: 12 }]}>
          Kampüs Defter,{' '}
          <Text style={{ fontWeight: '300' }}>Kampüs Defter Yazılım ve Danışmanlık Ltd. Şti.</Text>{' '}
          tarafından geliştirilmiştir.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
