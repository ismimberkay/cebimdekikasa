import { useId, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Compass,
  CreditCard,
  ExternalLink,
  Keyboard,
  Mail,
  PlusCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
} from 'lucide-react';
import type { RouteId } from '../../app/router';
import { Badge, Button, Card, EmptyState, Input } from '../../ui';
import { TOUR_PHASE_2_START_INDEX } from '../tour/tourSteps';

export interface GuidePageProps {
  onNavigate: (route: RouteId) => void;
  onQuickAdd: () => void;
  onStartTour?: (startStep?: number) => void;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  keywords: string;
}

const FAQ_ITEMS: ReadonlyArray<FaqItem> = [
  {
    id: 'data-security',
    question: 'Verilerim nerede saklanıyor ve güvende mi?',
    answer:
      'Tüm hesaplarınız, işlemleriniz, bütçeleriniz ve birikim kayıtlarınız yalnızca kendi cihazınızdaki tarayıcı veritabanında (IndexedDB) saklanır. Sunucuya hiçbir kişisel finansal veri gönderilmez ve hesap açmanız gerekmez. Tarayıcı önbelleğini temizlemeden önce Ayarlar sayfasından düzenli yedek almanız önerilir.',
    keywords: 'güvenlik gizlilik yerel veritabanı indexeddb sunucu bulut',
  },
  {
    id: 'legacy-migration',
    question: 'Eski v1 / v2 verilerimi yeni sürüme nasıl aktarırım?',
    answer:
      'Aynı tarayıcıda eski sürüm kayıtlarınız varsa ilk açılışta Hızlı Kurulum penceresi bunları otomatik algılar ve "Eski Verilerini Aktar" düğmesiyle tek tıkla yeni veritabanına taşır. Başka bir cihazdaki eski JSON yedeğiniz varsa Ayarlar > Yedekleme ve Veri Aktarımı bölümündeki "JSON Yedek Yükle" düğmesini kullanabilirsiniz. Tutar birimi (kuruş veya TL) otomatik algılanamazsa size seçim sunulur.',
    keywords: 'eski sürüm göç migration v1 v2 localstorage json aktarım kuruş tl',
  },
  {
    id: 'card-double-count',
    question: 'Kredi kartı borç ödemesi neden analizde iki kez sayılmıyor?',
    answer:
      'Kartınızla harcama yaptığınız anda tutar zaten ilgili gider kategorisine yazılır. Ekstre günü "Borç Öde" dediğinizde kayıt bir gider değil, nakit/banka hesabınızdan kredi kartı hesabınıza yapılan bir Transfer olarak işlenir. Böylece hem kart borcunuz düşer hem de aylık harcama ve kategori analiziniz çift sayımla şişmez.',
    keywords: 'kredi kartı borç ödeme transfer analiz çift sayım ekstre',
  },
  {
    id: 'card-cvc',
    question: 'Kart güvenlik kodum (CVC / CVV) isteniyor mu?',
    answer:
      'Hayır. Cebimdeki Kasa hiçbir zaman tam kart numarası veya CVC/CVV güvenlik kodu istemez ve saklamaz. Kredi kartlarınızı ayırt etmek için yalnızca kart adını ve isteğe bağlı olarak son 4 haneyi veya son kullanma tarihini (AA/YY) yerel olarak girebilirsiniz. Eski sürümden aktarılan kayıtlarda varsa CVC/CVV güvenlik kodları otomatik olarak temizlenir.',
    keywords: 'cvc cvv güvenlik kodu kart numarası son kullanma gizlilik',
  },
  {
    id: 'encrypted-backup',
    question: 'Şifreli yedek (.enc.json) nasıl çalışır ve parolamı unutursam ne olur?',
    answer:
      'Ayarlar sayfasında yedek indirirken isteğe bağlı bir parola belirlerseniz verileriniz tarayıcınızın yerleşik WebCrypto API motoruyla PBKDF2-SHA256 anahtar türetme ve AES-256-GCM şifreleme kullanılarak .enc.json dosyasına dönüştürülür. Parolanız hiçbir sunucuda tutulmadığı için unutmanız halinde dosyayı kurtarmanın bir yolu yoktur; bu nedenle parolanızı güvenli bir parola yöneticisinde saklamanız önerilir.',
    keywords: 'şifreli yedek enc json aes gcm parola şifre unutma kurtarma',
  },
  {
    id: 'undo-trash',
    question: 'Yanlışlıkla sildiğim işlemi geri alabilir miyim?',
    answer:
      'Evet. Bir işlemi sildiğinizde ekranın altındaki bildirimde 5 saniye boyunca "Geri Al" düğmesi görünür. Süreyi kaçırsanız bile silinen işlemler hemen yok olmaz; İşlemler sayfasındaki "Çöp Kutusu" sekmesinde 30 gün boyunca saklanır ve tek tıkla geri yüklenebilir.',
    keywords: 'silme geri al undo çöp kutusu kurtarma 30 gün',
  },
  {
    id: 'pwa-offline',
    question: 'İnternetsiz (PWA) olarak nasıl kullanırım?',
    answer:
      'Cebimdeki Kasa bir Progressive Web App (PWA) olarak tasarlanmıştır. İlk ziyaretten sonra uygulama dosyaları cihazınızda önbelleğe alınır ve internet bağlantınız olmadan da tüm işlemleri yapabilirsiniz. Mobil veya masaüstü tarayıcınızın adres çubuğundaki "Uygulamayı Yükle" / "Ana Ekrana Ekle" seçeneğiyle ana ekranınıza kısayol olarak kurabilirsiniz.',
    keywords: 'çevrimdışı offline pwa kurulum yükle ana ekran internetsiz',
  },
  {
    id: 'csv-import',
    question: 'Banka ekstresi CSV dosyasını nasıl içe aktarırım?',
    answer:
      'Ayarlar > Yedekleme ve Veri Aktarımı bölümündeki "CSV İçe Aktar" düğmesine tıklayıp dosyanızı seçin. İçe aktarma öncesinde kaç satırın aktarılacağını ve hangi hedef hesaba yazılacağını önizleme ekranında görürsünüz. Bilinen kategori adları mevcut kategorilerinizle otomatik eşleştirilir; transfer satırları ise çift kayıt riskine karşı atlanır.',
    keywords: 'csv banka ekstresi içe aktar dışa aktar excel tablo',
  },
  {
    id: 'market-prices-unknown',
    question: 'Piyasa fiyatları neden bazen "Bilinmiyor" görünüyor?',
    answer:
      'Birikimler sayfasındaki döviz (USD, EUR), gram altın ve Bitcoin fiyatları cihazınızdan doğrudan herkese açık piyasa servislerine sorgu atılarak alınır ve 15 dakika boyunca önbellekte tutulur. İnternet bağlantınız kapalıysa, ağ geçici olarak yanıt vermiyorsa veya servis hız sınırına takıldıysa sistem yanlış değer göstermek yerine "Bilinmiyor" yazar; portföy maliyetiniz her zaman korunur.',
    keywords: 'piyasa fiyatı bilinmiyor döviz altın btc kur internet api',
  },
  {
    id: 'privacy-mode',
    question: 'Gizlilik modu nasıl çalışır?',
    answer:
      'Üst çubuktaki veya sol menü altındaki göz simgesine tıklayarak (ya da Ayarlar > Görünüm ve Gizlilik bölümünden) Gizlilik Modunu anında açıp kapatabilirsiniz. Açıkken ekrandaki tüm parasal tutarlar bulanıklaştırılır; böylece kalabalık ortamlarda veya ekran paylaşırken bakiyeleriniz görünmez. Tema değişikliği gizlilik tercihinizi etkilemez.',
    keywords: 'gizlilik modu bulanıklaştır tutar gizle göz simgesi',
  },
  {
    id: 'installments-recurring',
    question: 'Taksitli alışverişler ve düzenli ödemeler nasıl takip edilir?',
    answer:
      'Kredi kartı gideri eklerken 2 ile 24 arasında taksit sayısı girdiğinizde tutar kuruş hassasiyetiyle sonraki aylara otomatik bölünür. Düzenli Ödemeler sayfasında ise abonelik, kira veya maaş planları oluşturabilir; isterseniz yüzde/sabit tutarlı cashback kampanya bitiş tarihi tanımlayıp otomatik işlenmesini ya da tek tıkla "Ödendi Olarak İşaretle" ile onaylamayı seçebilirsiniz.',
    keywords: 'taksit düzenli ödeme abonelik maaş cashback iade',
  },
];

const KEYBOARD_SHORTCUTS = [
  {
    key: 'N',
    title: 'Hızlı İşlem Ekle',
    description: 'Herhangi bir sayfada Gider / Gelir / Transfer ekleme penceresini açar.',
  },
  {
    key: '/',
    title: 'İşlemlerde Anlık Ara',
    description: 'İşlemler sayfasına geçer ve doğrudan arama kutusuna odaklanır.',
  },
  {
    key: 'Esc',
    title: 'Pencereyi veya Menüyü Kapat',
    description: 'Açık modal pencereleri, ürün turunu ve mobil Daha Fazla çekmecesini kapatır.',
  },
] as const;

export function GuidePage({ onNavigate, onQuickAdd, onStartTour }: GuidePageProps) {
  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => new Set());
  const faqBaseId = useId();

  const normalizedQuery = query.trim().toLocaleLowerCase('tr-TR');

  const filteredFaqs = useMemo(() => {
    if (normalizedQuery.length === 0) {
      return FAQ_ITEMS;
    }
    return FAQ_ITEMS.filter((item) => {
      const haystack = `${item.question} ${item.answer} ${item.keywords}`.toLocaleLowerCase('tr-TR');
      return haystack.includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  const toggleFaq = (id: string) => {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div className="ck-stack">
      <div className="ck-page-header">
        <div>
          <h1 className="ck-page-title">Rehber &amp; SSS</h1>
          <p className="ck-page-subtitle">
            Hızlı başlangıç adımları, klavye kısayolları ve sıkça sorulan sorular
          </p>
        </div>
        {onStartTour && (
          <div className="ck-guide-actions">
            <Button variant="primary" size="sm" onClick={() => onStartTour(0)}>
              <Compass size={15} aria-hidden="true" />
              <span>Uygulama Turunu Başlat</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onStartTour(TOUR_PHASE_2_START_INDEX)}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>Detaylı Tura Atla</span>
            </Button>
          </div>
        )}
      </div>

      <Card title="Hızlı Başlangıç">
        <div className="ck-guide-grid">
          <div className="ck-guide-card">
            <div className="ck-guide-card__top">
              <span className="ck-guide-card__icon" aria-hidden="true">
                <CreditCard size={18} />
              </span>
              <Badge tone="brand">1. Adım</Badge>
            </div>
            <h3 className="ck-guide-card__title">Hesap &amp; Bakiye</h3>
            <p className="ck-guide-card__desc">
              Nakit, banka, kredi kartı ve yatırım hesaplarınızı ekleyip açılış bakiyelerinizi
              girin.
            </p>
            <div className="ck-guide-card__footer">
              <Button variant="secondary" size="sm" onClick={() => onNavigate('accounts')}>
                <span>Hesaplara Git</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="ck-guide-card">
            <div className="ck-guide-card__top">
              <span className="ck-guide-card__icon" aria-hidden="true">
                <PlusCircle size={18} />
              </span>
              <Badge tone="brand">2. Adım</Badge>
            </div>
            <h3 className="ck-guide-card__title">İlk İşlem</h3>
            <p className="ck-guide-card__desc">
              Tek pencereden gider, gelir veya transfer ekleyin. Türk lirası formatı ve taksit
              desteklenir.
            </p>
            <div className="ck-guide-card__footer">
              <Button variant="secondary" size="sm" onClick={onQuickAdd}>
                <span>İşlem Ekle</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="ck-guide-card">
            <div className="ck-guide-card__top">
              <span className="ck-guide-card__icon" aria-hidden="true">
                <Target size={18} />
              </span>
              <Badge tone="brand">3. Adım</Badge>
            </div>
            <h3 className="ck-guide-card__title">Bütçe &amp; Kart</h3>
            <p className="ck-guide-card__desc">
              Aylık limitler belirleyip %80 dikkat ve %100 aşım uyarıları alın, kart ekstrelerini
              izleyin.
            </p>
            <div className="ck-guide-card__footer">
              <Button variant="secondary" size="sm" onClick={() => onNavigate('budgets')}>
                <span>Bütçelere Git</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="ck-guide-card">
            <div className="ck-guide-card__top">
              <span className="ck-guide-card__icon" aria-hidden="true">
                <ShieldCheck size={18} />
              </span>
              <Badge tone="brand">4. Adım</Badge>
            </div>
            <h3 className="ck-guide-card__title">Yedekleme</h3>
            <p className="ck-guide-card__desc">
              Verilerinizi düz JSON ya da AES-256-GCM parolalı .enc.json dosyası olarak güvenceye
              alın.
            </p>
            <div className="ck-guide-card__footer">
              <Button variant="secondary" size="sm" onClick={() => onNavigate('settings')}>
                <span>Ayarlara Git</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card
        title="Klavye Kısayolları"
        action={
          <Badge tone="neutral">
            <Keyboard size={12} aria-hidden="true" />
            <span>Masaüstü</span>
          </Badge>
        }
      >
        <div className="ck-table-wrap">
          <table className="ck-table ck-table--wrap">
            <thead>
              <tr>
                <th>Tuş</th>
                <th>İşlev</th>
                <th>Açıklama</th>
              </tr>
            </thead>
            <tbody>
              {KEYBOARD_SHORTCUTS.map((shortcut) => (
                <tr key={shortcut.key}>
                  <td>
                    <kbd className="ck-kbd">{shortcut.key}</kbd>
                  </td>
                  <td>{shortcut.title}</td>
                  <td>{shortcut.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Sıkça Sorulan Sorular (SSS)"
        action={
          <Badge tone="neutral">
            {filteredFaqs.length} / {FAQ_ITEMS.length}
          </Badge>
        }
      >
        <div className="ck-stack">
          <Input
            label="SSS içinde ara"
            placeholder="Örn. yedek, CVC, taksit, gizlilik, CSV..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          {filteredFaqs.length > 0 ? (
            <div className="ck-faq-list">
              {filteredFaqs.map((item) => {
                const isOpen = openIds.has(item.id);
                const buttonId = `${faqBaseId}-btn-${item.id}`;
                const panelId = `${faqBaseId}-panel-${item.id}`;
                return (
                  <div
                    key={item.id}
                    className={`ck-faq-item${isOpen ? ' ck-faq-item--open' : ''}`}
                  >
                    <button
                      id={buttonId}
                      type="button"
                      className="ck-faq-trigger"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleFaq(item.id)}
                    >
                      <span className="ck-faq-question">{item.question}</span>
                      <ChevronDown
                        size={18}
                        aria-hidden="true"
                        className="ck-faq-chevron"
                      />
                    </button>
                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      className="ck-faq-panel"
                      hidden={!isOpen}
                    >
                      <p className="ck-faq-answer">{item.answer}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <EmptyState
              icon={<Search size={22} />}
              title="Eşleşen soru bulunamadı"
              description={`"${query.trim()}" için sonuç bulunamadı. Farklı bir anahtar kelime deneyebilir veya aramayı temizleyebilirsiniz.`}
              action={{ label: 'Aramayı Temizle', onClick: () => setQuery('') }}
            />
          )}
        </div>
      </Card>

      <Card title="Destek & İletişim">
        <div className="ck-stack">
          <p className="ck-muted">
            Aradığınız yanıtı bulamadıysanız, bir hata fark ettiyseniz veya yeni özellik öneriniz
            varsa doğrudan e-posta gönderebilir ya da GitHub üzerinden kayıt açabilirsiniz.
          </p>
          <div className="ck-row">
            <a
              href="mailto:berkaymanci@gmail.com?subject=Cebimdeki%20Kasa%20Destek"
              className="ck-btn ck-btn--primary ck-btn--sm"
            >
              <Mail size={15} aria-hidden="true" />
              <span>berkaymanci@gmail.com</span>
            </a>
            <a
              href="https://github.com/ismimberkay/cebimdekikasa/issues"
              target="_blank"
              rel="noreferrer"
              className="ck-btn ck-btn--secondary ck-btn--sm"
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>GitHub Issues</span>
            </a>
          </div>
        </div>
      </Card>
    </div>
  );
}
