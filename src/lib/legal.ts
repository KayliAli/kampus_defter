export const LEGAL_UPDATED_AT = '23 Aralık 2026';
export const DATA_CONTROLLER = 'Kampüs Defter';
export const DATA_CONTROLLER_ADDRESS =
  'İnönü Üniversitesi Merkez Kampüsü, PK: 44280, Battalgazi / Malatya';

export const PRIVACY_SECTIONS = [
  {
    title: 'Toplanan ve kullanılan bilgiler',
    paragraphs: [
      'Hesap oluştururken ad-soyad ve e-posta adresi; uygulamada ise ders, ders programı, görev, takvim etkinliği, not, not fotoğrafı ve tercih bilgileri işlenebilir.',
      'Gmail bağlantısını siz başlatırsanız, Google’ın salt okunur erişimiyle e-postaların konu, gönderen, kısa önizleme ve tarih bilgileri alınır. E-posta gövdesinin tamamı uygulamaya aktarılmaz. Gmail erişim jetonu cihazın güvenli saklama alanında tutulur; bağlantıyı Ayarlar’dan kesebilir veya çıkış yapabilirsiniz.',
      'Tahta notu çözümleme özelliğini siz başlatırsanız seçtiğiniz fotoğraflar analiz için Google Gemini hizmetine gönderilir. Üretilen not ve fotoğraflar hesabınıza bağlı Supabase veritabanı/depolama alanında saklanır.',
    ],
  },
  {
    title: 'Amaçlar ve hizmet sağlayıcılar',
    paragraphs: [
      'Bilgiler hesap doğrulama, ders ve görev yönetimi, takvim ve yerel hatırlatmalar, Gmail iletilerini sınıflandırma, fotoğraflardan ders notu üretme ve hizmet güvenliğini sağlama amaçlarıyla kullanılır. Yerel bildirimler cihazınızda planlanır.',
      'Kimlik doğrulama, veritabanı, dosya depolama ve sunucu işlevleri Supabase altyapısını; Gmail bağlantısı ve yapay zekâ işlemleri Google hizmetlerini kullanır. Google ve Supabase, kendi hizmet koşulları ve gizlilik açıklamaları kapsamında verileri işleyebilir. Uygulama, bu sağlayıcıların saklama ve model-verisi politikalarını değiştiremez.',
    ],
  },
  {
    title: 'Saklama, güvenlik ve kontrol',
    paragraphs: [
      'Hesap ve kullanıcı kayıtları hesabınız kullanımda kaldığı sürece tutulur. Uygulama içinden silebildiğiniz kayıtlar silme işlemiyle kaldırılır. Hesabın veya hesabınıza bağlı tüm verilerin silinmesini istemek için veri sorumlusuna aşağıdaki posta adresinden başvurabilirsiniz; talep kimlik doğrulaması ve mevzuattaki süreler gözetilerek işleme alınır. Hizmet sağlayıcıların yedeklerindeki kayıtlar kendi saklama döngülerine tabi olabilir.',
      'Gmail bağlantısını kesmek cihazdaki OAuth jetonunu siler; uygulamadan çıkış da bu jetonu temizler. Uygulama, kullanıcı kayıtlarını hesap kimliğiyle sınırlandıran erişim politikaları ve cihazdaki jetonlar için işletim sisteminin güvenli saklama alanını kullanır. Bu önlemler internet üzerinden aktarım veya üçüncü taraf hizmet risklerini tamamen ortadan kaldırmaz.',
      'Kamera ve fotoğraf erişimi yalnızca ilgili özelliği siz kullandığınızda istenir. İzinleri cihaz ayarlarından değiştirebilir, Gmail bağlantısını Ayarlar’dan kapatabilir ve not/görev kayıtlarını uygulama içinden silebilirsiniz.',
    ],
  },
  {
    title: 'Yurt dışına aktarım',
    paragraphs: [
      'Google hizmetleri ve Supabase bulut altyapısı verileri Türkiye dışındaki sistemlerde işleyebilir. Supabase projesinin veri bölgesi uygulama yapılandırmasından doğrulanamadığından kesin sunucu ülkesi bu metinde garanti edilmemektedir. Veri sorumlusu, yayına almadan önce sağlayıcı bölgelerini, güncel sözleşmeleri ve KVKK kapsamındaki yurt dışına aktarım şartlarını ayrıca doğrulamalıdır.',
    ],
  },
  {
    title: 'İletişim',
    paragraphs: [
      `Gizlilik ve kişisel veri taleplerinizi veri sorumlusu ${DATA_CONTROLLER} adına şu posta adresine iletebilirsiniz: ${DATA_CONTROLLER_ADDRESS}. Başvurunuzda talebinizi ve kimliğinizi doğrulamaya yetecek bilgileri belirtin; gereksiz hassas veri göndermeyin.`,
    ],
  },
];

export const KVKK_SECTIONS = [
  {
    title: 'Veri sorumlusu',
    paragraphs: [
      `${DATA_CONTROLLER} uygulamasının veri sorumlusu olarak; kişisel verilerinizin hangi amaçlarla ve hangi hukuki sebeplere dayanılarak işlendiği, kimlere ve hangi amaçlarla aktarılabileceği ve haklarınız konusunda sizi bilgilendirir.`,
      `Başvuru adresi: ${DATA_CONTROLLER_ADDRESS}.`,
    ],
  },
  {
    title: 'İşlenen veri kategorileri ve kaynakları',
    paragraphs: [
      'Kimlik ve iletişim (ad-soyad, e-posta, hesap kimliği); kullanıcı içeriği (ders, ders programı, görev, etkinlik, not ve fotoğraf); Gmail bağlantısı kullanıldığında ileti konu/gönderen/kısa önizleme/tarih ve sınıflandırma bilgileri; tercih ve işlem bilgileri (bildirim tercihleri, okundu durumu ve yerel tema tercihi) işlenebilir.',
      'Veriler hesap oluşturma ve uygulamayı kullanma sırasında doğrudan sizden; Gmail özelliği etkinleştirildiğinde Google Gmail API’sinden; fotoğraf analizi sırasında sizin seçtiğiniz görsellerden elde edilir.',
    ],
  },
  {
    title: 'İşleme amaçları ve hukuki sebepler',
    paragraphs: [
      'Veriler; hesap ve uygulama işlevlerini sunma, talep ettiğiniz ders/görev/not kayıtlarını saklama, hatırlatma oluşturma, seçtiğiniz Gmail ve fotoğraf analizi özelliklerini yürütme, destek ve bilgi güvenliğini sağlama amaçlarıyla işlenir.',
      'İşleme, ilgili kullanım senaryosuna göre bir sözleşmenin kurulması veya ifası için gerekli olma, veri sorumlusunun hukuki yükümlülüklerini yerine getirme ve temel haklarınıza zarar vermemek kaydıyla meşru menfaat hukuki sebeplerine dayanabilir. İsteğe bağlı Gmail bağlantısı ve yapay zekâ analizini siz başlatırsınız; Google’ın OAuth izin ekranı ayrıca gösterilir. Bu aydınlatma metni tek başına açık rıza yerine geçmez.',
    ],
  },
  {
    title: 'Aktarım ve saklama',
    paragraphs: [
      'Hizmetin sunulması için gerekli veriler Supabase ve Google hizmet sağlayıcılarına aktarılabilir; Gmail verileri sınıflandırma amacıyla, seçtiğiniz tahta fotoğrafları ise analiz amacıyla Google hizmetlerine gönderilir. Sağlayıcı altyapılarının Türkiye dışında bulunması mümkün olup Supabase proje bölgesi uygulama yapılandırmasından doğrulanamamıştır. Yurt dışı aktarımının güncel KVKK şartlarına ve uygun güvencelere göre yapılandırılması veri sorumlusunun sorumluluğundadır.',
      'Hesap verileri hesap kullanımda olduğu sürece, ilgili kayıtlar ise siz silene veya silme talebiniz sonuçlandırılana kadar saklanır. Mevzuat gereği saklanması gereken veriler, zorunlu süre boyunca sınırlı olarak tutulabilir. Sağlayıcı yedeklerinin silinme takvimi sağlayıcı politikalarına tabidir.',
    ],
  },
  {
    title: 'KVKK kapsamındaki haklarınız',
    paragraphs: [
      '6698 sayılı Kanun’un 11. maddesi kapsamındaki haklarınız için veri sorumlusuna yazılı olarak yukarıdaki adresten başvurabilirsiniz. Başvurunuzda kimliğinizi doğrulamaya ve talebinizi değerlendirmeye yetecek bilgileri belirtin. Başvurularınız mevzuatta öngörülen süre içinde sonuçlandırılır.',
      'Uygulamadaki bazı verileri ilgili kayıt üzerindeki silme işlemiyle kaldırabilirsiniz. Hesapla ilişkilendirilmiş bütün verilerin silinmesi için ayrıca veri sorumlusuna başvurun.',
    ],
  },
];
