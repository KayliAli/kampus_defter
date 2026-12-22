export const DAY_NAMES: Record<number, string> = {
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
  6: 'Cumartesi',
  7: 'Pazar',
};

export const SHORT_DAY_NAMES: Record<number, string> = {
  1: 'Pzt',
  2: 'Sal',
  3: 'Çar',
  4: 'Per',
  5: 'Cum',
  6: 'Cmt',
  7: 'Paz',
};

/** 1 = Pazartesi ... 7 = Pazar */
export const getCurrentDayOfWeek = (now = new Date()): number =>
  ((now.getDay() + 6) % 7) + 1;

/** "YYYY-MM-DD HH:mm" (yerel saat) -> Date | null. Geçersiz tarihleri (örn. 2026-02-31) reddeder. */
export function parseLocalDateTime(input: string): Date | null {
  const s = input.trim();
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(s);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = m[4] !== undefined ? Number(m[4]) : 9;
  const minute = m[5] !== undefined ? Number(m[5]) : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  const d = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day ||
    d.getHours() !== hour ||
    d.getMinutes() !== minute
  ) {
    return null;
  }
  return d;
}

/** ISO string -> "YYYY-MM-DD HH:mm" (yerel saat) */
export function formatLocalDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatTurkishDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('tr-TR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const isValidTime = (input: string): boolean => {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(input.trim());
  if (!m) return false;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = m[3] !== undefined ? Number(m[3]) : 0;
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59;
};

export const normalizeTime = (input: string): string => input.trim().slice(0, 5);

export const timeToMinutes = (input: string): number => {
  const [hh, mm] = normalizeTime(input).split(':').map(Number);
  return hh * 60 + mm;
};

export const isValidHexColor = (input: string): boolean =>
  /^#[0-9a-fA-F]{6}$/.test(input.trim());

/** Şu an devam eden veya 15 dk içinde başlayacak ders mi? */
export function isCurrentLesson(startTime: string, endTime: string, now = new Date()): boolean {
  if (!isValidTime(startTime) || !isValidTime(endTime)) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  return current >= start - 15 && current <= end;
}
