# Kurulum (Expo SDK 58 + Supabase)

## 1. Expo projesini oluşturma ve paketler
1. `npx create-expo-app@latest kampus --template blank-typescript@sdk-58`
2. `cd kampus`, ardından gerekli tüm paketleri kurun:
   `npx expo install expo-router expo-linking expo-constants expo-status-bar react-native-safe-area-context react-native-screens expo-secure-store expo-notifications expo-image-picker expo-image-manipulator expo-print expo-sharing expo-crypto expo-dev-client @react-native-google-signin/google-signin @supabase/supabase-js`
3. `App.tsx` ve `index.ts` dosyalarını silin.
   - `package.json` içinde `"main": "expo-router/entry"` yapın.
   - `tsconfig.json` içine `"exclude": ["supabase/functions"]` ekleyin.
   - Android uygulama kimliği `com.kampusdefter.app` olarak sabittir. Yerel Google Sign-In nedeniyle gerçek Gmail bağlantısı Expo Go'da kullanılamaz.
4. Bu depodaki `app/`, `src/`, `supabase/` klasörlerini projeye kopyalayın.
5. `.env.example` dosyasını `.env` adıyla kopyalayıp doldurun.

## 2. Supabase veritabanı ve Storage
1. Yeni kurulumlarda Supabase SQL Editor'da `supabase/migrations/0001_init.sql` dosyasını bir kez çalıştırın.
   - Daha önce eski `0001_init.sql` çalıştırıldıysa, yeni sütunlar (`mail_items.is_read`, `note_archives.created_at`, `tasks.created_at`, `events.created_at`) ve kısıt/indeks güncellemeleri için `supabase/migrations/0002_schema_updates.sql` dosyasını çalıştırın.
   - Tahta notlarının HTML sürümünü saklamak için `supabase/migrations/0006_note_archive_html.sql` dosyasını bir kez çalıştırın.
   - Çoklu mail hesabı tabloları ve hesap bazlı mükerrer önleme için `supabase/migrations/0007_multi_mail_accounts.sql` dosyasını çalıştırın.
2. Şifre sıfırlama için `Supabase > Authentication > Email Templates > Reset Password` şablonuna `{{ .Token }}` ekleyin.

## 3. Edge Functions (Yapay zekâ, mail, kampüs etkinlikleri)
1. `npx supabase login` ve `npx supabase link`
2. Sunucu sırlarını tanımlayın:
   - `npx supabase secrets set GEMINI_API_KEY=... GEMINI_MODEL=gemini-3.8-flash` (`GEMINI_MODEL` boş bırakılırsa varsayılan olarak `gemini-3.8-flash` kullanılır)
   - `npx supabase secrets set CAMPUS_FEED_URL=<RSS / Atom veya duyuru HTML adresi>`
   - Tahta analizi `401` verirse `GEMINI_API_KEY` değerini Google AI Studio'dan alınmış etkin bir anahtarla Supabase Edge Function sırlarında güncelleyin. İstemci `.env` dosyasındaki değişkenler Edge Function'a aktarılmaz. `403` için Generative Language API'nin etkin ve API anahtarının bu API'ye izin verecek şekilde kısıtlanmamış olduğunu doğrulayın.
   - Tahta analizi `404` verirse `GEMINI_MODEL` sırrını tam olarak `gemini-3.8-flash` yapın; `models/` öneki eklemeyin.
   - Tahta analizi Gemini yanıtı için 60 saniye bekler; istek zaman aşımına uğrarsa yedek `gemini-3.6-flash` modelini dener. Geçici `503`/`5xx` hatalarında üstel beklemeyle bir kez daha dener ve kapasite hatası sürerse yedek modeli çağırır. Harici servis kesintileri veya tükenen kota yine de daha sonra tekrar denemeyi gerektirebilir.
3. Fonksiyonları yayınlayın (oturum doğrulaması fonksiyon içinde yapılır):
   - `npx supabase functions deploy process-board-notes --no-verify-jwt`
   - `npx supabase functions deploy sync-mails --no-verify-jwt`
   - `npx supabase functions deploy fetch-campus-events --no-verify-jwt`

## 4. Gmail OAuth ve mail kullanımı
1. Mock hesaplar yalnızca test içindir. Gerçek posta sağlayıcısı olarak bu sürümde Gmail desteklenir.
2. Google Cloud projesinde Gmail API'yi etkinleştirin ve OAuth izin ekranını yapılandırın. Uygulama test aşamasındaysa Gmail test hesabınızı test kullanıcıları listesine ekleyin.
3. Google Cloud Console > APIs & Services > Credentials bölümünde **Android** türünde OAuth istemcisi oluşturun. Paket adı `com.kampusdefter.app` olmalıdır. İmza SHA-1 parmak izini Windows geliştirme makinesinde şu komutla alın:
   `keytool -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android -keypass android`
   Google Cloud'a SHA-1 değerini girin. Play Store dağıtımı için ayrıca Play App Signing SHA-1 parmak izini de ayrı bir Android OAuth istemcisine ekleyin. Bu akışta istemci kimliği `.env` dosyasına yazılmaz.
4. Gerçek OAuth akışı için Expo Go değil Android geliştirme derlemesi gerekir. USB hata ayıklama açık cihaz bağlıyken `npx expo run:android` komutunu çalıştırın. Sonraki geliştirme sunucusu başlangıcında `npm run start:dev-client` kullanın. Paket adı veya imza anahtarı değiştiğinde Google OAuth istemcisini ve geliştirme derlemesini yeniden oluşturun.
   Google kapsamı `gmail.readonly` ile sınırlıdır; uygulama ileti gönderemez, düzenleyemez veya silemez. Jetonlar cihazdaki SecureStore'da saklanır; süreleri dolduğunda yerel Google oturumu üzerinden yenilenir. Bu oturum kullanılamıyorsa hesap için yeniden bağlantı gerekir.
5. Gelen Kutusu kartındaki **Gmail’de aç** bağlantısı özgün iletiyi Gmail uygulamasında açmayı dener; Gmail uygulaması uygun değilse işletim sistemi bağlantıyı tarayıcıda açabilir. Bu, e-postayı yönlendirmez. Gerçek e-posta yönlendirmek için gönderme izni gerekir ve bu uygulama salt okunur kalır.
6. Mail eşitleme arka planda sürekli çalışmaz; uygulama açıldığında/ön plana geldiğinde veya Gelen Kutusu'nda **Yenile** tetiklendiğinde yapılır. OAuth jetonları `expo-secure-store` içinde cihazda tutulur. Bildirimler varsayılan olarak kapalıdır; uygulamada **Ayarlar (İzin Merkezi)** ekranından açın.

Not: `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` anahtarlarını istemciye veya Git'e koymayın; Supabase bunları Edge Function ortamına otomatik sağlar.
