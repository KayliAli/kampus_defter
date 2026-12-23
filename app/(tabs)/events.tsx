import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DateTimePickerField } from '../../src/components/calendar';
import { TabSwipeView } from '../../src/components/tab-swipe-view';
import { formatLocalDateTime, formatTurkishDateTime, parseLocalDateTime } from '../../src/lib/date';
import { feedback } from '../../src/lib/feedback';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/lib/theme';
import { COLORS, ui } from '../../src/lib/ui';
import { CAMPUS_SOURCES, refreshCampusEvents } from '../../src/services/campus';
import { schedule } from '../../src/services/notifications';
import type { CampusEvent } from '../../src/types/models';

export default function CampusEventsScreen() {
  useTheme();
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [calendarSaving, setCalendarSaving] = useState(false);
  const [calendarTargetId, setCalendarTargetId] = useState<string | null>(null);
  const [calendarDate, setCalendarDate] = useState('');
  const [warning, setWarning] = useState('');
  const requestId = useRef(0);
  const insets = useSafeAreaInsets();
  const selectedSourceLabel = CAMPUS_SOURCES.find((source) => source.id === sourceId)?.label;

  const loadEvents = useCallback(async (selectedSourceId: string) => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setWarning('');
    try {
      const refreshResult = await refreshCampusEvents(selectedSourceId);
      const { data, error } = await supabase
        .from('campus_events')
        .select('*')
        .eq('source_id', selectedSourceId)
        .order('source_updated_at', { ascending: false, nullsFirst: false })
        .order('fetched_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      if (currentRequest !== requestId.current) return;
      setEvents((data ?? []) as CampusEvent[]);
      if (!refreshResult.ok) {
        setWarning(refreshResult.message ?? 'Güncel duyurular alınamadı; kayıtlı duyurular gösteriliyor.');
      }
    } catch (error) {
      if (currentRequest === requestId.current) {
        setWarning(error instanceof Error ? error.message : 'Etkinlikler yüklenemedi.');
      }
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (sourceId) void loadEvents(sourceId);
    }, [sourceId, loadEvents]),
  );

  const clearSelection = () => {
    requestId.current += 1;
    setSourceId(null);
    setEvents([]);
    setWarning('');
    setLoading(false);
    setPickerVisible(false);
    setCalendarTargetId(null);
    setCalendarDate('');
  };

  const addToCalendar = async (event: CampusEvent, startsAt: string) => {
    setCalendarSaving(true);
    try {
      const { data, error } = await supabase
        .from('events')
        .insert({
          title: event.title,
          location: event.location,
          starts_at: startsAt,
          source: 'campus',
        })
        .select()
        .single();
      if (error) throw error;
      const notificationId = await schedule(data.title, data.starts_at);
      if (notificationId) {
        const { error: notificationError } = await supabase
          .from('events')
          .update({ notification_id: notificationId })
          .eq('id', data.id);
        if (notificationError) throw notificationError;
      }
      feedback.show('Takvime eklendi', event.title, 'success');
      setCalendarTargetId(null);
      setCalendarDate('');
    } catch (error) {
      feedback.show(
        'Takvime eklenemedi',
        error instanceof Error ? error.message : 'Etkinlik kaydedilemedi.',
        'error',
      );
    } finally {
      setCalendarSaving(false);
    }
  };

  const saveCalendarEvent = (event: CampusEvent) => {
    const parsedDate = parseLocalDateTime(calendarDate);
    if (!parsedDate) {
      feedback.show('Tarih gerekli', 'Takvime eklemek için etkinlik tarihini ve saatini seçin.', 'warning');
      return;
    }
    void addToCalendar(event, parsedDate.toISOString());
  };

  const startCalendarEntry = (event: CampusEvent) => {
    setCalendarTargetId(event.id);
    setCalendarDate(event.starts_at ? formatLocalDateTime(event.starts_at) : '');
  };

  const openSource = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch (error) {
      feedback.show(
        'Duyuru açılamadı',
        error instanceof Error ? error.message : 'Bağlantı açılamadı.',
        'error',
      );
    }
  };

  return (
    <TabSwipeView>
      <ScrollView
        contentContainerStyle={[ui.scroll, { backgroundColor: COLORS.inboxSurface }]}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => {
              if (sourceId) void loadEvents(sourceId);
            }}
            tintColor={COLORS.inboxAccent}
          />
        }
      >
        <View style={[ui.card, { borderLeftWidth: 4, borderLeftColor: COLORS.inboxAccent }]}>
          <Text style={[ui.title, { color: COLORS.inboxAccent, fontSize: 22 }]}>Üniversite Etkinlikleri</Text>
          <Text style={ui.subtitle}>
            Seçtiğiniz üniversitenin duyuru ve etkinliklerini burada görüntüleyin.
          </Text>
        </View>

        <View style={[ui.card, { borderTopWidth: 3, borderTopColor: COLORS.inboxAccent }]}>
          <Text style={ui.sectionTitle}>Üniversite</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={sourceId ? `Seçili üniversite: ${selectedSourceLabel}` : 'Üniversite seç'}
            accessibilityState={{ expanded: pickerVisible }}
            onPress={() => setPickerVisible(true)}
            style={[
              ui.between,
              {
                minHeight: 52,
                borderWidth: 1,
                borderColor: COLORS.borderStrong,
                borderRadius: 12,
                paddingHorizontal: 14,
                backgroundColor: COLORS.surface,
              },
            ]}
          >
            <Text style={{ flex: 1, color: sourceId ? COLORS.text : COLORS.muted, fontWeight: '600' }}>
              {CAMPUS_SOURCES.find((source) => source.id === sourceId)?.label ?? 'Üniversite seçin'}
            </Text>
            <Ionicons name="chevron-down" color={COLORS.inboxAccent} size={19} />
          </Pressable>
          {sourceId && (
            <View style={ui.row}>
              <Pressable disabled={loading} onPress={() => void loadEvents(sourceId)}>
                <Text style={[ui.link, { color: COLORS.inboxAccent }]}>
                  {loading ? 'Güncelleniyor…' : 'Duyuruları yenile'}
                </Text>
              </Pressable>
              <Pressable disabled={loading} onPress={clearSelection}>
                <Text style={[ui.link, { color: COLORS.muted }]}>Seçimi kaldır</Text>
              </Pressable>
            </View>
          )}
        </View>

        {!sourceId ? (
          <View style={[ui.card, { alignItems: 'center', paddingVertical: 28 }]}>
            <Ionicons name="school-outline" color={COLORS.inboxAccent} size={34} />
            <Text style={[ui.sectionTitle, { textAlign: 'center' }]}>Henüz üniversite seçilmedi</Text>
            <Text style={[ui.subtitle, { textAlign: 'center', lineHeight: 20 }]}>
              Etkinlikleri görmek için yukarıdaki listeden Malatya, İnönü Üniversitesi’ni seçin.
              Seçim kaldırıldığında bu ekran temizlenir; duyuru verileri hesabınızdan silinmez.
            </Text>
          </View>
        ) : (
          <>
            <View style={ui.between}>
              <Text style={ui.sectionTitle}>Son duyurular</Text>
              {!!events.length && <Text style={ui.subtitle}>{events.length} kayıt</Text>}
            </View>
            {!!warning && (
              <View style={ui.warningBanner}>
                <Text accessibilityRole="alert" style={ui.warningText}>{warning}</Text>
              </View>
            )}
            {loading && !events.length ? (
              <View style={[ui.card, { alignItems: 'center', gap: 10, paddingVertical: 24 }]}>
                <ActivityIndicator color={COLORS.inboxAccent} />
                <Text style={ui.subtitle}>Üniversite duyuruları yükleniyor…</Text>
              </View>
            ) : events.length ? (
              events.map((event) => (
                <View key={event.id} style={[ui.card, { borderLeftWidth: 4, borderLeftColor: COLORS.inboxAccent }]}>
                  <Text style={{ color: COLORS.text, fontSize: 16, fontWeight: '700' }}>{event.title}</Text>
                  {!!event.source_updated_at && (
                    <Text style={ui.subtitle}>Son güncelleme: {formatTurkishDateTime(event.source_updated_at)}</Text>
                  )}
                  {!!event.starts_at && (
                    <Text style={ui.subtitle}>Etkinlik: {formatTurkishDateTime(event.starts_at)}</Text>
                  )}
                  {!!event.location && <Text style={ui.subtitle}>Yer: {event.location}</Text>}
                  {!!event.description && <Text style={{ color: COLORS.text, lineHeight: 20 }}>{event.description}</Text>}
                  <View style={ui.row}>
                    {!!event.external_url && (
                      <Pressable onPress={() => void openSource(event.external_url)}>
                        <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>Duyurunun kaynağı →</Text>
                      </Pressable>
                    )}
                    <Pressable onPress={() => startCalendarEntry(event)}>
                      <Text style={[ui.link, { color: COLORS.inboxAccent, textAlign: 'left' }]}>Takvimime ekle</Text>
                    </Pressable>
                  </View>
                  {calendarTargetId === event.id && (
                    <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 10 }}>
                      <Text style={ui.subtitle}>Takvime eklemek için tarih ve saat seçin.</Text>
                      <DateTimePickerField
                        value={calendarDate}
                        onChange={setCalendarDate}
                        placeholder="Etkinlik tarihi ve saati"
                        accentColor={COLORS.inboxAction}
                      />
                      <View style={ui.row}>
                        <Pressable
                          disabled={calendarSaving}
                          onPress={() => saveCalendarEvent(event)}
                          style={[
                            ui.button,
                            { flex: 1, backgroundColor: COLORS.inboxAction },
                            calendarSaving && ui.buttonDisabled,
                          ]}
                        >
                          <Text style={ui.buttonText}>{calendarSaving ? 'Ekleniyor…' : 'Takvime kaydet'}</Text>
                        </Pressable>
                        <Pressable
                          disabled={calendarSaving}
                          onPress={() => {
                            setCalendarTargetId(null);
                            setCalendarDate('');
                          }}
                          style={[ui.outlineButton, { flex: 1 }]}
                        >
                          <Text style={ui.outlineButtonText}>Vazgeç</Text>
                        </Pressable>
                      </View>
                    </View>
                  )}
                </View>
              ))
            ) : (
              <View style={ui.card}>
                <Text style={ui.subtitle}>
                  Bu üniversite için şu anda gösterilecek duyuru bulunmuyor. Aşağı çekerek veya “Duyuruları yenile” ile tekrar deneyin.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <Modal
        visible={pickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Seçimi kapat"
            onPress={() => setPickerVisible(false)}
            style={{ flex: 1 }}
          />
          <View style={{ padding: 20, paddingBottom: Math.max(insets.bottom, 20), gap: 12, borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: COLORS.surface }}>
            <Text style={ui.sectionTitle}>Üniversite seçin</Text>
            {CAMPUS_SOURCES.map((source) => (
              <Pressable
                key={source.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: sourceId === source.id }}
                onPress={() => {
                  setPickerVisible(false);
                  setEvents([]);
                  setWarning('');
                  setCalendarTargetId(null);
                  setCalendarDate('');
                  if (sourceId === source.id) {
                    void loadEvents(source.id);
                  } else {
                    setSourceId(source.id);
                  }
                }}
                style={[
                  ui.between,
                  { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
                  sourceId === source.id && { borderColor: COLORS.inboxAccent, backgroundColor: COLORS.primaryLight },
                ]}
              >
                <Text style={{ flex: 1, color: COLORS.text, fontWeight: '600' }}>{source.label}</Text>
                <Text style={{ color: COLORS.inboxAccent, fontWeight: '700' }}>
                  {sourceId === source.id ? 'Seçili' : 'Seç'}
                </Text>
              </Pressable>
            ))}
            {sourceId && (
              <Pressable
                accessibilityRole="button"
                onPress={clearSelection}
                style={[ui.outlineButton, { borderColor: COLORS.borderStrong }]}
              >
                <Text style={[ui.outlineButtonText, { color: COLORS.muted }]}>Üniversite seçimini kaldır</Text>
              </Pressable>
            )}
            <Pressable style={ui.button} onPress={() => setPickerVisible(false)}>
              <Text style={ui.buttonText}>Kapat</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </TabSwipeView>
  );
}
