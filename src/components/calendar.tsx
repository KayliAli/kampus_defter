import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { formatLocalDateTime, parseLocalDateTime } from '../lib/date';
import { COLORS, ui } from '../lib/ui';

const WEEKDAYS = ['P', 'S', 'Ç', 'P', 'C', 'C', 'P'];
const MONTHS = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

export const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function MonthCalendar({
  selectedDate,
  onSelect,
  markedDates = [],
  accentColor = COLORS.primary,
}: {
  selectedDate: Date;
  onSelect: (date: Date) => void;
  markedDates?: string[];
  accentColor?: string;
}) {
  const [month, setMonth] = useState(() => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  const offset = (month.getDay() + 6) % 7;
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const marks = new Set(markedDates);

  useEffect(() => {
    setMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  }, [selectedDate.getFullYear(), selectedDate.getMonth()]);

  const moveMonth = (delta: number) =>
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));

  return (
    <View style={{ gap: 8 }}>
      <View style={ui.between}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Önceki ay"
          hitSlop={8}
          onPress={() => moveMonth(-1)}
          style={ui.iconButton}
        >
          <Ionicons name="chevron-back" size={18} color={accentColor} />
        </Pressable>
        <Text style={{ color: COLORS.text, fontSize: 16, fontWeight: '700' }}>
          {MONTHS[month.getMonth()]} {month.getFullYear()}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sonraki ay"
          hitSlop={8}
          onPress={() => moveMonth(1)}
          style={ui.iconButton}
        >
          <Ionicons name="chevron-forward" size={18} color={accentColor} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row' }}>
        {WEEKDAYS.map((day, index) => (
          <Text key={`${day}-${index}`} style={{ width: '14.2857%', textAlign: 'center', color: COLORS.muted, fontSize: 12, fontWeight: '600', paddingVertical: 5 }}>
            {day}
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: offset }, (_, i) => <View key={`blank-${i}`} style={{ width: '14.2857%', aspectRatio: 1 }} />)}
        {Array.from({ length: count }, (_, i) => {
          const date = new Date(month.getFullYear(), month.getMonth(), i + 1);
          const selected = localDateKey(date) === localDateKey(selectedDate);
          const today = localDateKey(date) === localDateKey(new Date());
          const marked = marks.has(localDateKey(date));
          return (
            <Pressable
              key={date.toISOString()}
              accessibilityRole="button"
              accessibilityLabel={date.toLocaleDateString('tr-TR')}
              accessibilityState={{ selected }}
              onPress={() => onSelect(date)}
              style={{ width: '14.2857%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' }}
            >
              <View style={{
                width: 36,
                height: 36,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 18,
                backgroundColor: selected ? accentColor : 'transparent',
                borderWidth: today && !selected ? 1 : 0,
                borderColor: accentColor,
              }}>
                <Text style={{ color: selected ? '#fff' : COLORS.text, fontWeight: selected || today ? '700' : '500', fontSize: 13 }}>
                  {i + 1}
                </Text>
                {marked && (
                  <View style={{
                    position: 'absolute',
                    bottom: 3,
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: selected ? '#fff' : accentColor,
                  }} />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function DateTimePickerField({
  value,
  onChange,
  placeholder = 'Tarih ve saat seçin',
  accentColor = COLORS.primary,
  allowClear = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  accentColor?: string;
  allowClear?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [hour, setHour] = useState(9);
  const [minute, setMinute] = useState(0);

  const open = () => {
    const parsed = parseLocalDateTime(value);
    const date = parsed ?? new Date();
    setSelectedDate(new Date(date.getFullYear(), date.getMonth(), date.getDate()));
    setHour(parsed?.getHours() ?? 9);
    setMinute(parsed?.getMinutes() ?? 0);
    setVisible(true);
  };
  const adjustTime = (delta: number) => {
    const base = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), hour, minute + delta);
    setSelectedDate(new Date(base.getFullYear(), base.getMonth(), base.getDate()));
    setHour(base.getHours());
    setMinute(base.getMinutes());
  };
  const display = value ? parseLocalDateTime(value) : null;

  return (
    <>
      <View style={ui.row}>
        <Pressable
          accessibilityRole="button"
          onPress={open}
          style={[ui.input, { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderColor: accentColor }]}
        >
          <Text style={{ color: display ? COLORS.text : COLORS.muted, fontSize: 14 }}>
            {display
              ? display.toLocaleString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
              : placeholder}
          </Text>
          <Ionicons name="calendar-outline" size={19} color={accentColor} />
        </Pressable>
        {allowClear && value !== '' && (
          <Pressable accessibilityRole="button" accessibilityLabel="Tarihi temizle" onPress={() => onChange('')} style={ui.iconButton}>
            <Ionicons name="close" size={18} color={COLORS.muted} />
          </Pressable>
        )}
      </View>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(17, 24, 39, 0.48)', justifyContent: 'center', padding: 20 }}>
          <View style={{ alignSelf: 'center', width: '100%', maxWidth: 440, maxHeight: '90%', backgroundColor: COLORS.surface, borderRadius: 20, padding: 18, gap: 12 }}>
            <View style={ui.between}>
              <View style={{ gap: 3 }}>
                <Text style={ui.sectionTitle}>Tarih ve saat seçin</Text>
                <Text style={ui.subtitle}>{selectedDate.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={() => setVisible(false)} style={ui.iconButton}>
                <Ionicons name="close" size={20} color={COLORS.muted} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <MonthCalendar selectedDate={selectedDate} onSelect={setSelectedDate} accentColor={accentColor} />
              <View style={[ui.divider, { marginVertical: 10 }]} />
              <View style={ui.between}>
                <View style={{ gap: 3 }}>
                  <Text style={{ color: COLORS.text, fontWeight: '600' }}>Saat</Text>
                  <Text style={ui.subtitle}>İstediğiniz saati seçin</Text>
                </View>
                <View style={ui.row}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Bir saat geri" onPress={() => adjustTime(-60)} style={ui.iconButton}>
                    <Ionicons name="remove" size={19} color={accentColor} />
                  </Pressable>
                  <Text style={{ minWidth: 58, textAlign: 'center', color: COLORS.text, fontSize: 20, fontWeight: '700' }}>
                    {String(hour).padStart(2, '0')}:{String(minute).padStart(2, '0')}
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Bir saat ileri" onPress={() => adjustTime(60)} style={ui.iconButton}>
                    <Ionicons name="add" size={19} color={accentColor} />
                  </Pressable>
                </View>
              </View>
              <View style={{ gap: 8 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {Array.from({ length: 24 }, (_, value) => (
                    <Pressable
                      key={`hour-${value}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${value} saat`}
                      accessibilityState={{ selected: hour === value }}
                      onPress={() => setHour(value)}
                      style={[
                        ui.chip,
                        { width: 48, alignItems: 'center', paddingHorizontal: 8 },
                        hour === value && { backgroundColor: accentColor, borderColor: accentColor },
                      ]}
                    >
                      <Text style={[ui.chipText, hour === value && ui.chipTextActive]}>{String(value).padStart(2, '0')}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {Array.from({ length: 60 }, (_, value) => (
                    <Pressable
                      key={`minute-${value}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${value} dakika`}
                      accessibilityState={{ selected: minute === value }}
                      onPress={() => setMinute(value)}
                      style={[
                        ui.chip,
                        { width: 48, alignItems: 'center', paddingHorizontal: 8 },
                        minute === value && { backgroundColor: accentColor, borderColor: accentColor },
                      ]}
                    >
                      <Text style={[ui.chipText, minute === value && ui.chipTextActive]}>{String(value).padStart(2, '0')}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </ScrollView>
            <View style={ui.row}>
              <Pressable style={[ui.outlineButton, { flex: 1 }]} onPress={() => setVisible(false)}>
                <Text style={ui.outlineButtonText}>Vazgeç</Text>
              </Pressable>
              <Pressable
                style={[ui.button, { flex: 1, backgroundColor: accentColor }]}
                onPress={() => {
                  const dateValue = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), hour, minute);
                  onChange(formatLocalDateTime(dateValue.toISOString()));
                  setVisible(false);
                }}
              >
                <Text style={ui.buttonText}>Seç</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

export { MonthCalendar };
