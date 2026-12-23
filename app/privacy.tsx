import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../src/lib/theme';
import { COLORS, ui } from '../src/lib/ui';
import {
  DATA_CONTROLLER,
  LEGAL_UPDATED_AT,
  KVKK_SECTIONS,
  PRIVACY_SECTIONS,
} from '../src/lib/legal';

type LegalTab = 'privacy' | 'kvkk';

export default function Privacy() {
  useTheme();
  const [tab, setTab] = useState<LegalTab>('kvkk');
  const sections = tab === 'kvkk' ? KVKK_SECTIONS : PRIVACY_SECTIONS;

  return (
    <ScrollView contentContainerStyle={[ui.scroll, { backgroundColor: COLORS.settingsSurface }]}>
      <View style={ui.between}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[ui.title, { color: COLORS.settingsAccent }]}>Gizlilik ve KVKK</Text>
          <Text style={ui.subtitle}>{DATA_CONTROLLER} · Güncelleme: {LEGAL_UPDATED_AT}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri dön"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          style={ui.iconButton}
        >
          <Ionicons name="chevron-back" color={COLORS.settingsAccent} size={20} />
        </Pressable>
      </View>

      <View style={[ui.row, { flexWrap: 'nowrap' }]}>
        {([
          { key: 'kvkk', label: 'KVKK aydınlatma' },
          { key: 'privacy', label: 'Gizlilik politikası' },
        ] as const).map((option) => {
          const selected = tab === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(option.key)}
              style={[
                ui.chip,
                { flex: 1, alignItems: 'center', paddingHorizontal: 8, paddingVertical: 10 },
                selected && { backgroundColor: COLORS.settingsAction, borderColor: COLORS.settingsAction },
              ]}
            >
              <Text style={[ui.chipText, selected && ui.chipTextActive]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={ui.warningBanner}>
        <Text style={ui.warningText}>
          Bu metin uygulamanın mevcut teknik işleyişine göre hazırlanmıştır. Veri sorumlusu, sağlayıcıların güncel sözleşmelerini ve özellikle yurt dışına aktarım koşullarını yayımdan önce doğrulamalıdır.
        </Text>
      </View>

      {sections.map((section) => (
        <View key={section.title} style={[ui.card, { borderLeftWidth: 3, borderLeftColor: COLORS.settingsAccent }]}>
          <Text style={[ui.sectionTitle, { color: COLORS.settingsAccent }]}>{section.title}</Text>
          {section.paragraphs.map((paragraph, index) => (
            <Text key={`${section.title}-${index}`} style={{ color: COLORS.text, lineHeight: 22 }}>
              {paragraph}
            </Text>
          ))}
        </View>
      ))}
    </ScrollView>
  );
}
