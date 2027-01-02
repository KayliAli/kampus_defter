<div align="center">
  <img src="assets/uygulama_logo.png" width="180" alt="Kampüs Defter logo">

  # Kampüs Defter

  **Üniversite hayatını tek bir yerden düzenle.**

  Dersler, görevler, takvim etkinlikleri, kampüs duyuruları, mailler ve tahta notları için modern mobil uygulama.

  [![Android](https://img.shields.io/badge/Platform-Android-3DDC84?logo=android&logoColor=white)](./release/kampus_defter.apk)
  [![Version](https://img.shields.io/badge/Version-1.0.0-193270)](./app.json)
  [![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)](https://expo.dev)
  [![Supabase](https://img.shields.io/badge/Supabase-Backend-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)
</div>

---
## Android Uygulamasını İndir

<div align="center">

[![APK İndir](https://img.shields.io/badge/⬇️%20APK%20İndir-94.5%20MB-193270?style=for-the-badge)](./release/kampus_defter.apk)

</div>

Uygulamayı yükledikten sonra yalnızca Android cihazlarda çalışır. Kurulum ve geliştirme detayları için [KURULUM.md](./KURULUM.md) dosyasına bakabilirsiniz.

## Öne Çıkanlar

| | |
|---|---|
| **Akıllı Ana Sayfa** | Günün dersleri, yaklaşan görevler ve son kampüs bilgileri tek ekranda |
| **Ders ve Görev Yönetimi** | Ders programı, derslik bilgisi, teslim tarihi ve hatırlatma desteği |
| **Tahta Notları** | Fotoğraf yükle, Gemini ile analiz ettir, düzenli PDF olarak paylaş |
| **Gmail Entegrasyonu** | Gmail hesaplarını bağla ve önemli mailleri görev veya takvime aktar |
| **Kampüs Etkinlikleri** | Güncel duyuruları görüntüle ve takvime ekle |
| **Kişisel Ayarlar** | Açık/koyu tema, bildirim izinleri ve kullanıcı profili |

## Ekranlar

- Ana Sayfa
- Ders Programı ve Görevler
- Gelen Kutusu
- Kampüs Etkinlikleri
- Tahta Notları
- Profil ve Ayarlar

## Teknoloji

<div align="center">

[![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=20232A)](https://reactnative.dev)
[![Expo Router](https://img.shields.io/badge/Expo-Router-4630EB?logo=expo&logoColor=white)](https://docs.expo.dev/router/introduction/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20·%20Database%20·%20Storage-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Gemini](https://img.shields.io/badge/Google-Gemini-4285F4?logo=google&logoColor=white)](https://ai.google.dev)

</div>

## Mimari

```text
app/                  Expo Router ekranları
src/components/       Ortak kullanıcı arayüzü bileşenleri
src/lib/              Tema, tarih, Supabase ve yardımcı araçlar
src/services/         Mail, bildirim, kampüs ve PDF servisleri
src/types/            Ortak veri modelleri
supabase/functions/   Gemini, mail ve kampüs Edge Function'ları
supabase/migrations/  Veritabanı şeması ve güncellemeleri
release/              Dağıtılabilir Android APK dosyası
```

## Lisans
Bu proje Mobil Cihazlar için Uygulama Geliştirme Dersi kapsamında geliştirilmiştir.
Bu proje geliştirme ve kullanım amaçlıdır.

<div align="center">
  <sub>Kampüs Defter · Üniversite hayatını düzenli yönet.</sub>
</div>
