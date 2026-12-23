import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from './theme';
import { COLORS } from './ui';

type Variant = 'info' | 'success' | 'warning' | 'error';
type Confirmation = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive: boolean;
  resolve: (value: boolean) => void;
};
type FeedbackEvent =
  | { type: 'toast'; title: string; message: string; variant: Variant }
  | { type: 'confirm'; confirmation: Confirmation };
type Listener = (event: FeedbackEvent) => void;

const listeners = new Set<Listener>();

export const feedback = {
  show(title: string, message: string, variant: Variant = 'info') {
    listeners.forEach((listener) => listener({ type: 'toast', title, message, variant }));
  },
  confirm(
    title: string,
    message: string,
    options: { confirmLabel?: string; cancelLabel?: string; destructive?: boolean } = {},
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (!listeners.size) {
        resolve(false);
        return;
      }
      const confirmation: Confirmation = {
        title,
        message,
        confirmLabel: options.confirmLabel ?? 'Onayla',
        cancelLabel: options.cancelLabel ?? 'Vazgeç',
        destructive: options.destructive ?? false,
        resolve,
      };
      listeners.forEach((listener) => listener({ type: 'confirm', confirmation }));
    });
  },
};

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  useTheme();
  const [toast, setToast] = useState<Extract<FeedbackEvent, { type: 'toast' }> | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const listener: Listener = (event) => {
      if (event.type === 'toast') setToast(event);
      else {
        setConfirmation((current) => {
          current?.resolve(false);
          return event.confirmation;
        });
      }
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timeout);
  }, [toast]);

  const closeConfirmation = (confirmed: boolean) => {
    confirmation?.resolve(confirmed);
    setConfirmation(null);
  };
  const palette = toast
    ? {
        info: { backgroundColor: COLORS.primaryAction, accentColor: '#A8D9D3' },
        success: { backgroundColor: '#075E45', accentColor: '#A7F3D0' },
        warning: { backgroundColor: '#754B00', accentColor: '#FDE68A' },
        error: { backgroundColor: '#7F1D1D', accentColor: '#FECACA' },
      }[toast.variant]
    : null;

  return (
    <>
      {children}
      {toast && palette && (
        <View pointerEvents="box-none" style={[styles.toastWrap, { top: insets.top + 8 }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Bildirimi kapat"
            onPress={() => setToast(null)}
            style={[styles.toast, { backgroundColor: palette.backgroundColor }]}
          >
            <View style={[styles.toastAccent, { backgroundColor: palette.accentColor }]} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.toastTitle}>{toast.title}</Text>
              <Text style={styles.toastMessage}>{toast.message}</Text>
            </View>
          </Pressable>
        </View>
      )}
      <Modal
        visible={Boolean(confirmation)}
        transparent
        animationType="fade"
        onRequestClose={() => closeConfirmation(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.dialog, { backgroundColor: COLORS.surface }]}>
            <Text style={[styles.dialogTitle, { color: COLORS.text }]}>{confirmation?.title}</Text>
            <Text style={[styles.dialogMessage, { color: COLORS.muted }]}>{confirmation?.message}</Text>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => closeConfirmation(false)}
                style={[styles.cancelButton, { backgroundColor: COLORS.bg }]}
              >
                <Text style={[styles.cancelText, { color: COLORS.text }]}>{confirmation?.cancelLabel}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => closeConfirmation(true)}
                style={[
                  styles.confirmButton,
                  { backgroundColor: confirmation?.destructive ? COLORS.danger : COLORS.primaryAction },
                ]}
              >
                <Text style={styles.confirmText}>{confirmation?.confirmLabel}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  toastWrap: { position: 'absolute', left: 16, right: 16, zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    gap: 11,
    padding: 14,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  toastAccent: { width: 4, borderRadius: 4 },
  toastTitle: { color: '#fff', fontSize: 14, fontWeight: '700' },
  toastMessage: { color: '#F4F6FC', fontSize: 13, lineHeight: 18 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    padding: 20,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  dialogTitle: { fontSize: 18, fontWeight: '700' },
  dialogMessage: { fontSize: 14, lineHeight: 21 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  cancelButton: {
    minHeight: 44,
    paddingHorizontal: 15,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontWeight: '600' },
  confirmButton: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: { color: '#fff', fontWeight: '700' },
});
