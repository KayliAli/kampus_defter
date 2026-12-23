import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import * as Picker from 'expo-image-picker';
import { Linking } from 'react-native';
import { feedback } from './feedback';
import { supabase } from './supabase';

async function promptOpenSettings(label: string) {
  const confirmed = await feedback.confirm(
    `${label} izni gerekli`,
    `Bu özelliği kullanmak için cihaz ayarlarından ${label.toLocaleLowerCase('tr-TR')} iznini açmalısınız.`,
    { confirmLabel: 'Ayarları aç' },
  );
  if (confirmed) await Linking.openSettings();
}

export async function pick(camera: boolean, multiple = false): Promise<string[]> {
  if (camera) {
    const perm = await Picker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      await promptOpenSettings('Kamera');
      return [];
    }
  } else {
    const perm = await Picker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      await promptOpenSettings('Galeri');
      return [];
    }
  }

  const r = camera
    ? await Picker.launchCameraAsync({ mediaTypes: ['images'] })
    : await Picker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: multiple,
        selectionLimit: multiple ? 8 : 1,
      });
  if (r.canceled) return [];

  return Promise.all(
    r.assets.map(async (a) => {
      const c = ImageManipulator.manipulate(a.uri);
      if (a.width && a.width > 1600) c.resize({ width: 1600 });
      const rendered = await c.renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
      return saved.uri;
    }),
  );
}

export async function upload(bucket: string, path: string, uri: string, type = 'image/jpeg') {
  const body = await new File(uri).arrayBuffer();
  if (!body.byteLength) throw new Error('Dosya boş veya okunamadı.');
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, body, { contentType: type, upsert: true });
  if (error) throw error;
}

export async function userId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.user?.id) {
    throw new Error('Oturum bulunamadı. Lütfen tekrar giriş yapın.');
  }
  return data.session.user.id;
}
