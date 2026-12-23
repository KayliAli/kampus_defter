# Kurulum (Expo SDK 58 + Supabase)

## 1. Expo projesini oluşturma ve paketler
1. `npx create-expo-app@latest kampus --template blank-typescript@sdk-58`
2. `cd kampus`, ardından gerekli tüm paketleri kurun:
   `npx expo install expo-router expo-linking expo-constants expo-status-bar react-native-safe-area-context react-native-screens expo-secure-store expo-notifications expo-image-picker expo-image-manipulator expo-print expo-sharing expo-crypto expo-auth-session expo-web-browser expo-dev-client @supabase/supabase-js`
3. `App.tsx` ve `index.ts` dosyalarını silin.
   - `package.json` içinde `"main": "expo-router/entry"` yapın.
   - `tsconfig.json` içine `"exclude": ["supabase/functions"]` ekleyin.
   - `app.json` içindeki `expo` altına `"scheme": "kampus"` (Gmail OAuth kullanılacaksa `"scheme": ["kampus", "com.googleusercontent.apps.<KIMLIGIN_ILK_KISMI>"]`) ekleyin.
4. Bu depodaki `app/`, `src/`, `supabase/` klasörlerini projeye kopyalayın.
5. `.env.example` dosyasını `.env` adıyla kopyalayıp doldurun.

## 2. Supabase veritabanı ve Storage
1. Yeni kurulumlarda Supabase SQL Editor'da `supabase/migrations/0001_init.sql` dosyasını bir kez çalıştırın.
   - Daha önce eski `0001_init.sql` çalıştırıldıysa, yeni sütunlar (`mail_items.is_read`, `note_archives.created_at`, `tasks.created_at`, `events.created_at`) ve kısıt/indeks güncellemeleri için `supabase/migrations/0002_schema_updates.sql` dosyasını çalıştırın.
2. Şifre sıfırlama için `Supabase > Authentication > Email Templates > Reset Password` şablonuna `{{ .Token }}` ekleyin.

## 3. Edge Functions (Yapay zekâ, mail, kampüs etkinlikleri)
1. `npx supabase login` ve `npx supabase link`
2. Sunucu sırlarını tanımlayın:
   - `npx supabase secrets set GEMINI_API_KEY=... GEMINI_MODEL=gemini-3.8-flash` (`GEMINI_MODEL` boş bırakılırsa varsayılan olarak `gemini-3.8-flash` kullanılır)
   - `npx supabase secrets set CAMPUS_FEED_URL=<RSS / Atom veya duyuru HTML adresi>`
   - Tahta analizi `401` verirse `GEMINI_API_KEY` değerini Google AI Studio'dan alınmış etkin bir anahtarla Supabase Edge Function sırlarında güncelleyin. İstemci `.env` dosyasındaki değişkenler Edge Function'a aktarılmaz. `403` için Generative Language API'nin etkin ve API anahtarının bu API'ye izin verecek şekilde kısıtlanmamış olduğunu doğrulayın.
   - Tahta analizi `404` verirse `GEMINI_MODEL` sırrını tam olarak `gemini-3.8-flash` yapın; `models/` öneki eklemeyin.
   - Tahta analizi geçici `503`/`5xx` hatalarında üstel beklemeyle bir kez daha dener; kapasite hatası sürerse `gemini-3.6-flash` yedek modelini bir kez çağırır. Harici servis kesintileri veya tükenen kota yine de daha sonra tekrar denemeyi gerektirebilir.
3. Fonksiyonları yayınlayın (oturum doğrulaması fonksiyon içinde yapılır):
   - `npx supabase functions deploy process-board-notes --no-verify-jwt`
   - `npx supabase functions deploy sync-mails --no-verify-jwt`
   - `npx supabase functions deploy fetch-campus-events --no-verify-jwt`

## 4. Gmail OAuth ve çalıştırma
1. Google Cloud'da Gmail API'yi açın, salt okunur (`gmail.readonly`) kapsamı için OAuth istemcisi oluşturun (iOS için iOS türü; Android için Android türü ve "custom URI scheme" açık). Test kullanıcılarına kendinizi ekleyin.
2. Platforma ait istemci kimliğini `.env` içindeki `EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID` alanına yazın.
3. Gmail OAuth için Expo Go yerine geliştirme derlemesi kullanın: `npx expo run:android` veya `npx expo run:ios`.
4. Sadece temel özellikler için `npx expo start` yeterlidir. Bildirimler varsayılan olarak kapalıdır; uygulamada **Ayarlar (İzin Merkezi)** ekranından açın.

Not: `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` anahtarlarını istemciye veya Git'e koymayın; Supabase bunları Edge Function ortamına otomatik sağlar.
