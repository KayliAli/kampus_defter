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

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function signUp() {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName) {
      Alert.alert('Eksik bilgi', 'Ad soyad alanını doldurun.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      Alert.alert('Geçersiz e-posta', 'Geçerli bir e-posta adresi girin.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Zayıf şifre', 'Şifre en az 6 karakter olmalıdır.');
      return;
    }

    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { full_name: cleanName } },
      });
      if (error) throw error;
      if (!data.session) {
        Alert.alert('E-postanı doğrula', 'Doğrulama bağlantısına tıkladıktan sonra giriş yap.');
      }
    } catch (e) {
      Alert.alert('Kayıt tamamlanamadı', (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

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
          <Text style={ui.title}>Hesap oluştur</Text>
          <Text style={ui.subtitle}>Üniversite hayatını düzenli takip etmek için kayıt ol.</Text>
        </View>
        <TextInput
          style={ui.input}
          placeholder="Ad soyad"
          placeholderTextColor={COLORS.muted}
          value={name}
          onChangeText={setName}
        />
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
        <TextInput
          style={ui.input}
          placeholder="Şifre (en az 6 karakter)"
          placeholderTextColor={COLORS.muted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        <Pressable style={[ui.button, busy && ui.buttonDisabled]} disabled={busy} onPress={signUp}>
          <Text style={ui.buttonText}>{busy ? 'Bekleyin…' : 'Kayıt ol'}</Text>
        </Pressable>
        <Link href="/login" style={ui.link}>
          Zaten hesabım var
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
