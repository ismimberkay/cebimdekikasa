import type { RouteId } from '../../app/router';

export type TourPhase = 1 | 2;

export type TourIconKey =
  | 'dashboard'
  | 'quickAdd'
  | 'transactions'
  | 'privacy'
  | 'accounts'
  | 'budgets'
  | 'savings'
  | 'backup';

export interface TourStep {
  id: string;
  phase: TourPhase;
  phaseLabel: string;
  title: string;
  summary: string;
  highlights: readonly string[];
  tip: string;
  route: RouteId;
  targetRoute: RouteId;
  targetSelector: string;
  routeLabel: string;
  icon: TourIconKey;
}

export const TOUR_PHASE_1_LAST_INDEX = 3;
export const TOUR_PHASE_2_START_INDEX = 4;

export const TOUR_STEPS: ReadonlyArray<TourStep> = [
  {
    id: 'overview',
    phase: 1,
    phaseLabel: 'Bölüm 1 · Temel',
    title: 'Genel Bakış & Net Varlık',
    summary:
      'Özet sayfası tüm finansal durumunuzu tek ekranda toplar: aktif hesaplarınız, bu ayın gelir-gider dengesi ve önümüzdeki 14 günün yaklaşan ödemeleri.',
    highlights: [
      'Net Varlık kartı nakit, banka, birikim ve kart borçlarınızı anlık hesaplar.',
      'Son 6 ay çubuk grafiği ve kategori pasta grafiğiyle harcama eğiliminizi hemen görün.',
      'Yaklaşan kart son ödeme günleri ve düzenli ödemeler tek listede özetlenir.',
    ],
    tip: 'Son İşlemler listesindeki herhangi bir satıra tıklayarak kaydı doğrudan düzenleyebilirsiniz.',
    route: 'dashboard',
    targetRoute: 'dashboard',
    targetSelector: '[data-tour="dashboard-stats"]',
    routeLabel: 'Genel Bakış',
    icon: 'dashboard',
  },
  {
    id: 'quick-add',
    phase: 1,
    phaseLabel: 'Bölüm 1 · Temel',
    title: 'Hızlı İşlem Ekleme',
    summary:
      'Özet ekranındaki Hızlı Harcama Ekle kartıyla veya klavyeden N tuşuna basarak herhangi bir sayfadan saniyeler içinde yeni kayıt oluşturabilirsiniz.',
    highlights: [
      'Gider, Gelir ve Transfer işlemleri tek penceredeki sekmelerden yönetilir.',
      'Türk lirası biçimi desteklenir: 1.500 veya 1.500,75 yazdığınızda kuruş hassasiyetiyle işlenir.',
      'Kredi kartı giderlerinde 2–24 ay arası taksit seçerek gelecek aylara otomatik bölebilirsiniz.',
    ],
    tip: 'Masaüstünde hangi sayfada olursanız olun N tuşu Hızlı İşlem Ekle penceresini açar.',
    route: 'dashboard',
    targetRoute: 'dashboard',
    targetSelector: '[data-tour="quick-expense"]',
    routeLabel: 'Genel Bakış',
    icon: 'quickAdd',
  },
  {
    id: 'transactions',
    phase: 1,
    phaseLabel: 'Bölüm 1 · Temel',
    title: 'İşlemler, Arama & Geri Al',
    summary:
      'Tüm harcama, gelir ve transfer geçmişinizi anlık arama ve çoklu filtrelerle tarayın; yanlışlıkla silinen kayıtları güvenle geri alın.',
    highlights: [
      '/ kısayolu sizi doğrudan İşlemler sayfasındaki arama kutusuna odaklar.',
      'Hesap, kategori, işlem türü ve tarih aralığına göre anında filtreleme yapabilirsiniz.',
      'Silinen kayıtlarda 5 saniyelik Geri Al bildirimi ve 30 günlük Çöp Kutusu koruması bulunur.',
    ],
    tip: 'Arama kutusu açıklama, yer/kişi, kategori ve hesap adlarında Türkçe harf duyarlı arar.',
    route: 'transactions',
    targetRoute: 'transactions',
    targetSelector: '[data-tour="nav-transactions"]',
    routeLabel: 'İşlemler',
    icon: 'transactions',
  },
  {
    id: 'theme-privacy',
    phase: 1,
    phaseLabel: 'Bölüm 1 · Temel',
    title: 'Tema & Gizlilik Modu',
    summary:
      'Göz yormayan Açık/Koyu tema arasında tek tıkla geçiş yapın ve kalabalık ortamlarda Gizlilik Modu ile tüm tutarları anında bulanıklaştırın.',
    highlights: [
      'Ay/Güneş simgesiyle Açık ve Koyu tema arasında anlık geçiş yapılır.',
      'Göz simgesi tüm parasal değerleri bulanıklaştırır; tema değişse bile gizlilik korunur.',
      'Sistem varsayılanı dahil tüm görünüm tercihleri Ayarlar sayfasında da yönetilir.',
    ],
    tip: 'Ekran paylaşırken veya yanınızda biri varken üst/sol menüdeki göz simgesine tıklamanız yeterlidir.',
    route: 'settings',
    targetRoute: 'settings',
    targetSelector: '[data-tour="privacy-theme"]',
    routeLabel: 'Ayarlar',
    icon: 'privacy',
  },
  {
    id: 'accounts-cards',
    phase: 2,
    phaseLabel: 'Bölüm 2 · Detaylar',
    title: 'Çoklu Hesap & Kredi Kartı Ekstresi',
    summary:
      'Nakit, Banka, Kredi Kartı ve Yatırım hesaplarınızı ayrı ayrı takip edin; kredi kartı ekstreleri ve tatil duyarlı son ödeme günleri otomatik hesaplansın.',
    highlights: [
      'Hesap kesim günü ve son ödeme gününe göre dönem içi borç ve kullanılabilir limit izlenir.',
      'Resmi veya dini tatillere denk gelen son ödeme günleri bir sonraki iş gününe kaydırılır.',
      '"Borç Öde" işlemi gider değil Transfer olarak kaydedilir; aylık analiziniz çift sayımla şişmez.',
      'Kart güvenlik kodu (CVC/CVV) ve tam kart numarası hiçbir zaman istenmez ve saklanmaz.',
    ],
    tip: 'Hesaplar sayfasında kartınızın "Borç Öde" düğmesiyle tek tıkla nakit veya banka hesabından ödeme yapabilirsiniz.',
    route: 'accounts',
    targetRoute: 'accounts',
    targetSelector: '[data-tour="nav-accounts"]',
    routeLabel: 'Hesaplar',
    icon: 'accounts',
  },
  {
    id: 'budgets-recurring',
    phase: 2,
    phaseLabel: 'Bölüm 2 · Detaylar',
    title: 'Aylık Bütçeler & Düzenli Ödemeler',
    summary:
      'Harcama hedeflerinizi aylık limitlerle kontrol altında tutun; kira, abonelik ve maaş gibi tekrarlayan kalemleri tek yerden yönetin.',
    highlights: [
      'Genel ve kategori bazlı bütçelerde %80 kullanımda Dikkat, %100 üzerinde Aşıldı uyarısı görünür.',
      'Abonelik ve faturalara yüzde veya sabit tutarlı cashback kampanyası ve bitiş tarihi eklenebilir.',
      'Otomatik işleme kapalı planlar için vakti gelince tek tıkla "Ödendi Olarak İşaretle" kullanabilirsiniz.',
    ],
    tip: 'Bir düzenli planı duraklattığınızda daha önce işlenmiş geçmiş işlemleriniz silinmez, aynen korunur.',
    route: 'budgets',
    targetRoute: 'budgets',
    targetSelector: '[data-tour="nav-budgets"]',
    routeLabel: 'Bütçeler',
    icon: 'budgets',
  },
  {
    id: 'savings-analysis-calendar',
    phase: 2,
    phaseLabel: 'Bölüm 2 · Detaylar',
    title: 'Birikimler, Analiz & Takvim',
    summary:
      'Altın, döviz ve kripto portföyünüzün kâr/zarar durumunu izleyin; aylık karşılaştırmalar ve Türkiye tatil takvimiyle nakit akışınızı planlayın.',
    highlights: [
      'Birikimler sayfası Gram Altın, USD, EUR ve BTC için ağırlıklı ortalama maliyetle K/Z hesaplar.',
      'Analiz sayfası Bu Ay vs Geçen Ay kategori değişimlerini ve 6/12 aylık trendleri sunar.',
      'Takvim sayfası 2025–2030 Türkiye resmi/dini tatilleri, kart son ödeme ve düzenli günleri birleştirir.',
    ],
    tip: 'İnternet yokken piyasa fiyatları "Bilinmiyor" görünür ancak portföy maliyet ve adet bilginiz her zaman hazırdır.',
    route: 'savings',
    targetRoute: 'savings',
    targetSelector: '[data-tour="nav-savings"]',
    routeLabel: 'Birikimler',
    icon: 'savings',
  },
  {
    id: 'backup-pwa',
    phase: 2,
    phaseLabel: 'Bölüm 2 · Detaylar',
    title: 'Yedekleme, Şifreleme & Çevrimdışı Kullanım',
    summary:
      'Tüm veriler yalnızca cihazınızda saklanır. Parolalı şifreli yedeklerle verilerinizi güvenceye alın ve uygulamayı çevrimdışı PWA olarak kullanın.',
    highlights: [
      'Ayarlar sayfasından düz JSON ya da WebCrypto AES-256-GCM parolalı .enc.json yedek alabilirsiniz.',
      'CSV dışa ve içe aktarma ile banka ekstrelerini veya tablo kayıtlarını kolayca taşıyabilirsiniz.',
      'PWA desteği sayesinde tarayıcınızdan ana ekrana kurup internet olmadan da kesintisiz çalışabilirsiniz.',
    ],
    tip: 'Sol menüdeki "Rehber & SSS" sayfasından bu tura dilediğiniz zaman yeniden ulaşabilirsiniz.',
    route: 'settings',
    targetRoute: 'settings',
    targetSelector: '[data-tour="nav-settings"]',
    routeLabel: 'Ayarlar',
    icon: 'backup',
  },
];
