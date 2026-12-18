# Cebimdeki Kasa (v3.0.0)

Tamamen cihazınızda çalışan, mobil uyumlu ve çevrimdışı destekli (PWA) kişisel bütçe, çoklu hesap, kredi kartı ekstresi ve birikim takip uygulaması.

> Verileriniz hiçbir sunucuya gönderilmez. Tüm kayıtlar tarayıcınızın yerel **IndexedDB** veritabanında saklanır. Dış CDN bağımlılığı yoktur.

---

## v2'den v3'e Neler Değişti?

- Tek dosyalı yapıdan **Vite + React + TypeScript** modüler mimarisine geçildi; tüm finansal hesaplar saf fonksiyonlarla 138 birim ve 13 uçtan uca tarayıcı testiyle doğrulanıyor.
- **Veri modeli v3 (IndexedDB):** Bakiyeler ayrı tutulmak yerine işlemlerden türetilir; kart borç ödemeleri `transfer` olarak işlenir, analizde çift sayılmaz.
- **v1/v2 Otomatik Göç:** Eski sürümden gelen `localStorage` verisi ilk açılışta algılanır ve tek tıkla aktarılır. Eski JSON yedekleri Ayarlar'dan içe aktarılabilir; eski CVC alanları göçte otomatik temizlenir.
- **Yeni Özellikler:** Aylık genel/kategori bütçeleri, 5 saniyelik Geri Al (Undo) + 30 günlük Çöp Kutusu, parolalı şifreli yedek (`.enc.json`), CSV dışa/içe aktarım, gerçek mobil uyum ve çevrimdışı PWA desteği.

---

## Özellikler

- **Genel Bakış (Dashboard)**: Net varlık, aylık gelir/gider özeti, son 6 ay karşılaştırması, kategori dağılımı, yaklaşan 14 günlük kart ve düzenli ödemeler.
- **Birleşik İşlemler**: Tek akışta gelir, gider, hesaplar arası transfer ve taksitli harcama ekleme (`N` kısayolu), `/` ile anlık arama, filtreleme, 5 saniyelik geri alma (Undo) ve 30 günlük Çöp Kutusu.
- **Çoklu Hesap & Kredi Kartı Ekstresi**: Nakit, banka ve kredi kartı hesapları; hesap kesim günü, resmi tatil/hafta sonu duyarlı son ödeme tarihi, dönem borcu, kullanılabilir limit ve çift sayım yapmayan transfer tabanlı borç ödeme. Kart güvenlik kodu (CVC/CVV) hiçbir zaman sorulmaz veya saklanmaz.
- **Bütçeler**: Genel aylık bütçe ve kategori bazlı aylık limitler; `%80` dikkat ve `%100` aşım göstergeleri.
- **Düzenli Ödemeler & Gelirler**: Abonelik, fatura ve maaş planları; kısa aylarda son güne otomatik uyarlama, sabit veya yüzdelik cashback kampanyaları, manuel veya otomatik işleme.
- **Birikimler & Portföy**: Altın (gram), döviz (USD/EUR) ve kripto (BTC) alım/satım takibi, ortalama maliyet ve kâr/zarar hesabı, isteğe bağlı piyasa kuru güncelleme (çevrimdışı önbellek destekli).
- **Analiz & Takvim**: Harici grafik kütüphanesi gerektirmeyen yerli SVG grafikler, bu ay vs. geçen ay kategori karşılaştırması, günlük işlem detayı ve Türkiye resmî/dinî tatil rozetleri.
- **Yedekleme, Şifreleme & v1/v2 Göç**:
  - Düz JSON veya **WebCrypto AES-256-GCM + PBKDF2-SHA256** parolalı şifreli yedek (`.enc.json`).
  - Formül enjeksiyonuna karşı korumalı CSV dışa/içe aktarım.
  - Eski v1/v2 `localStorage` verilerinden ve yedeklerinden otomatik göç (eski CVC alanları temizlenir).
- **Gizlilik & Görünüm**: Açık/Koyu/Sistem teması, tek tıkla tutar bulanıklaştırma (Gizlilik Modu), mobil uyumlu düzen ve PWA (ana ekrana ekleme + offline çalışma).

---

## Mimari ve Teknolojiler

| Katman | Teknoloji |
|---|---|
| Derleme & PWA | Vite 6 + `vite-plugin-pwa` (Workbox precache) |
| Arayüz | React 19 + TypeScript (`strict: true`) + Lucide ikonlar |
| Yerel Veritabanı | Dexie 4 (IndexedDB) + `navigator.storage.persist()` |
| Doğrulama | Zod 4 (şema ve yedek doğrulama) |
| Şifreleme | Tarayıcı yerleşik WebCrypto API (PBKDF2-SHA256 + AES-256-GCM) |
| Test | Vitest + Testing Library + Playwright E2E |

```text
cebimdekikasa/
├── index.html              # SPA giriş noktası
├── public/icons/           # SVG uygulama ve maskable PWA ikonları
├── src/
│   ├── core/               # Kuruş tabanlı para, TR tarih/tatil, Zod şemaları
│   ├── domain/             # Defter/bakiye, kart ekstresi, bütçe, portföy, zamanlayıcı
│   ├── data/               # Dexie DB, repository'ler, v1/v2 göç, JSON/CSV ve AES-GCM yedek
│   ├── services/           # İsteğe bağlı piyasa kuru servisi (önbellekli)
│   ├── ui/                 # Tasarım sistemi, erişilebilir bileşenler ve SVG grafikler
│   ├── app/                # Hash router ve uygulama veri bağlamı
│   └── features/           # Sayfa modülleri (dashboard, transactions, accounts, ...)
└── tests/e2e-v3/           # Playwright uçtan uca testleri
```

---

## Kullanım (Son Kullanıcı & PWA)

1. [Releases](https://github.com/ismimberkay/cebimdekikasa/releases) sayfasından `cebimdekikasa-v3.0.0-dist.zip` dosyasını indirip bir klasöre çıkarın.
2. Klasör içinde yerel bir statik sunucu başlatın (modern ES modülleri ve PWA Service Worker güvenlik gereği `http://localhost` veya `https://` ister):
   ```bash
   npx serve .
   # veya Python ile:
   python -m http.server 8080
   ```
3. Tarayıcıdan açılan adrese gidin; adres çubuğundaki **Uygulamayı Yükle / Ana Ekrana Ekle** seçeneğiyle PWA olarak kurup internetsiz kullanabilirsiniz.

### Klavye Kısayolları

| Tuş | İşlev |
|---|---|
| `N` | Yeni işlem ekleme penceresini açar (metin kutusu dışındayken) |
| `/` | İşlemler sayfasında arama kutusuna odaklanır |
| `Esc` | Açık pencereyi kapatır |

---

## Kurulum ve Geliştirme

Node.js 20+ gerekir.

```bash
npm install
npm run dev
```

### Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` | Yerel geliştirme sunucusunu başlatır |
| `npm run typecheck` | TypeScript tip kontrolü (`tsc --noEmit`) |
| `npm run lint` | ESLint kod kalitesi denetimi |
| `npm test` | Tüm birim ve bileşen testlerini çalıştırır (`vitest run`) |
| `npm run test:coverage` | Test kapsam raporu üretir |
| `npm run build` | `dist/` içine üretim paketini, `manifest.webmanifest` ve `sw.js` dosyalarını üretir |

---

## Gizlilik ve Yerel Depolama

- Uygulama tamamen istemci tarafında çalışır; kişisel verileriniz sunucuya aktarılmaz.
- Yalnızca **Birikimler** sayfasında piyasa kurlarını güncellemek istediğinizde herkese açık kur servislerine okuma isteği atılır; internet yoksa son önbellekteki fiyatlar kullanılır.
- Tarayıcı site verilerini temizlemeden önce **Ayarlar → Yedekleme** bölümünden (isteğe bağlı parolayla şifrelenmiş) yedeğinizi indirmeniz önerilir.
