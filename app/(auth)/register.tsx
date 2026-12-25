import { Link } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { feedback } from '../../src/lib/feedback';
import { useTheme } from '../../src/lib/theme';
import { supabase } from '../../src/lib/supabase';
import { COLORS, ui } from '../../src/lib/ui';

export default function Register() {
  useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [noticeRead, setNoticeRead] = useState(false);
  const [busy, setBusy] = useState(false);

  async function signUp() {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    if (!cleanName) {
      feedback.show('Eksik bilgi', 'Ad soyad alanını doldurun.', 'warning');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      feedback.show('Geçersiz e-posta', 'Geçerli bir e-posta adresi girin.', 'warning');
      return;
    }
    if (password.length < 6) {
      feedback.show('Zayıf şifre', 'Şifre en az 6 karakter olmalıdır.', 'warning');
      return;
    }
    if (!noticeRead) {
      feedback.show('Bilgilendirme gerekli', 'Kayıt olmadan önce KVKK aydınlatma metnini görüntüleyip okuduğunuzu belirtin.', 'warning');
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
        feedback.show('E-postanı doğrula', 'Doğrulama bağlantısına tıkladıktan sonra giriş yap.', 'info');
      }
    } catch (e) {
      feedback.show('Kayıt tamamlanamadı', (e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.surface }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[ui.page, { flexGrow: 1, flex: undefined }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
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
        <View style={[ui.row, { alignItems: 'center' }]}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: noticeRead }}
            onPress={() => setNoticeRead((read) => !read)}
            style={[ui.row, { flex: 1, flexWrap: 'nowrap' }]}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: noticeRead ? COLORS.primaryAccent : COLORS.borderStrong,
                backgroundColor: noticeRead ? COLORS.primaryAction : COLORS.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {noticeRead && <Text style={{ color: '#fff', fontWeight: '700' }}>✓</Text>}
            </View>
            <Text style={[ui.subtitle, { flex: 1 }]}>KVKK aydınlatma metnini okudum.</Text>
          </Pressable>
          <Link href="/privacy" style={[ui.link, { padding: 4 }]}>Metin</Link>
        </View>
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
