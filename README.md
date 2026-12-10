# 💰 Cebimdeki Kasa

Kurulum gerektirmeyen, tamamen tarayıcıda çalışan kişisel bütçe takip uygulaması.
Harcamalarını, kredi kartlarını, düzenli ödemelerini, gelirlerini ve birikimlerini tek ekrandan takip et.

> Verilerin hiçbir sunucuya gönderilmez. Her şey kendi tarayıcının hafızasında (LocalStorage) durur.

---

## ✨ Özellikler

| Sayfa | Ne işe yarar? |
|---|---|
| **Dashboard** (`index.html`) | Bu ayki toplam gider, cüzdan/varlık bakiyesi, hızlı harcama ekleme |
| **Harcamalar** (`expenses.html`) | Tüm harcamaları listeleme, filtreleme, düzenleme, silme, CSV / Google Sheets dışa aktarma |
| **Kredi Kartları** (`credit.html`) | Kart ekleme, limit takibi, ekstre görünümü, borç ödeme |
| **Düzenli İşlemler** (`recurring.html`) | Abonelik ve faturalar, otomatik ödeme, cashback kampanyaları, düzenli gelir (maaş vb.) |
| **Birikimler** (`savings.html`) | Altın, döviz, kripto gibi varlıkların alım/satımı ve portföy değeri |
| **Analiz** (`analysis.html`) | Kategori ve aylara göre grafikler |
| **Takvim** (`calendar.html`) | Günlük harcamalar, yaklaşan ödemeler ve resmî tatiller |
| **Ayarlar** (`settings.html`) | Tema, gizlilik modu, yedek alma ve geri yükleme |
| **Rehber** (`guide.html`) | Uygulamanın kullanım kılavuzu |
| **Geri Bildirim** (`feedback.html`) | Öneri ve hata bildirimi |

---

## 🚀 Nasıl Çalıştırılır?

Kurulum yok, sunucu yok.

1. Sağ üstteki yeşil **Code** düğmesine tıkla, ardından **Download ZIP** seç.
2. İndirilen ZIP dosyasına sağ tıkla ve **Tümünü Ayıkla / Klasöre Çıkart** de. (ZIP içinden açarsan düzgün çalışmaz.)
3. Klasördeki `index.html` dosyasına çift tıkla.
4. Uygulama Chrome, Edge veya Firefox'ta açılır. Hepsi bu kadar.

> İnternet bağlantısı gerekir: ikonlar, takvim seçici, grafikler ve piyasa fiyatları internetten yüklenir.

---

## ⚠️ Kullanmadan Önce Bilmen Gerekenler

**Bilgisayar için tasarlandı.**
Uygulama geniş ekranlı bir "kokpit" düzenine sahip. En az **1366×768** çözünürlük önerilir. Telefonda veya küçük ekranda düzen bozulabilir.

**Verilerin tarayıcında saklanır.**
Tarayıcı geçmişini "çerezler ve site verileriyle birlikte" temizlersen verilerin silinir.
Bunu önlemek için düzenli olarak **Ayarlar → Yedek İndir** ile yedeğini bilgisayarına al.

**Başka bilgisayara taşımak için:**
Eski bilgisayarda **Yedek İndir** → yeni bilgisayarda **Ayarlar → Yedek Yükle**.

---

## 🆕 Güncelleme Notları

### v2.0 — Aralık 2026 (Büyük Hata Düzeltme ve Güvenlik Güncellemesi)

Bu sürüm yeni özellik eklemiyor; mevcut uygulamadaki ciddi hesaplama hatalarını ve güvenlik açıklarını kapatıyor. **Güncellemeden önce mutlaka yedek al.**

#### 💸 Para hesaplama hataları düzeltildi
- Varlık **"Tümünü Sat"** işleminde tutar 100 kat yanlış kaydediliyordu. Düzeltildi.
- Varlık düzenleme ekranında fiyat kuruş olarak görünüyordu; kaydedince tutar ikinci kez 100 ile çarpılıyordu. Artık TL olarak gösteriliyor.
- Çok küçük varlık miktarları (ör. 0,0005 BTC) sıfıra yuvarlanıyordu. Artık 8 ondalığa kadar korunuyor.
- Düzenli giderlerde **sabit tutarlı cashback** yanlış birimde tutuluyordu (50 TL iade, 50 kuruş olarak düşüyordu). Düzeltildi.
- Düzenli gider düzenleme ekranında 100 TL'lik tutar `10000` olarak görünüyordu. Düzeltildi.
- Kredi kartı borç ödeme penceresindeki hızlı tutar düğmeleri yanlış değer yazıyordu. Düzeltildi.
- Takvimdeki "yüksek harcama" uyarısı 2.000 TL yerine 20 TL'de yanıyordu. Düzeltildi.

#### 🔁 Otomatik ödeme hataları düzeltildi
- Aynı plan için aynı ay içinde **mükerrer harcama** oluşabiliyordu. Artık engelleniyor.
- Kart limiti yetersizken bile **"ödendi"** bildirimi çıkıyordu. Kaldırıldı.
- Limit yetersiz olduğunda uygulama her açılışta aynı ödemeyi tekrar deniyordu. Düzeltildi.
- Nakit otomatik ödemeler artık cüzdan hareketine bağlı; harcama silinince ilgili kayıt bulunabiliyor.

#### 📅 Tarih hataları düzeltildi
- Ayın 29'u, 30'u veya 31'inde olan düzenli gelir ve giderler kısa aylarda (ör. Şubat) **hiç işlenmiyordu**. Artık ayın son gününe kayıyor.
- `31 Şubat` gibi geçersiz tarihler oluşabiliyordu. Düzeltildi.
- Ayın son günü biten kampanyalar o gün geçersiz sayılıyordu. Düzeltildi.
- Yeni cüzdan kayıtları tek ve tutarlı bir tarih biçiminde saklanıyor.

#### 💳 Kredi kartı eşleştirme
- Kart adında boşluk veya büyük/küçük harf farkı varsa borç sıfır görünüyor ve limit kontrolü atlanıyordu. Artık kart adları esnek eşleşiyor.
- Düzenli gider düzenlenirken yanlış "limit yetersiz" uyarısı çıkıyordu. Düzeltildi.

#### 📤 Dışa aktarma (CSV / Google Sheets)
- Tutarlar 100 kat büyük yazılıyordu. Artık TL ve Türkçe ondalık virgülle yazılıyor.
- Türkçe karakterler Excel'de bozuk görünüyordu. Düzeltildi.
- `=`, `+`, `-`, `@` ile başlayan açıklamalar Excel'de formül olarak çalışabiliyordu (**formül enjeksiyonu**). Engellendi.

#### 🔒 Güvenlik
- Harcama yeri, açıklama, kategori, kart adı ve plan adı gibi alanlara yazılan kodlar sayfada çalışabiliyordu (**XSS**). Tüm kullanıcı girdileri artık güvenli biçimde gösteriliyor.
- Yedek geri yüklemede dosya artık doğrulanıyor; bozuk veya değiştirilmiş yedek uygulamayı bozamıyor.
- Dış kütüphaneler (Font Awesome, Flatpickr, Chart.js) sabit sürüme kilitlendi ve **bütünlük doğrulaması (SRI)** eklendi.

#### 🛠️ Kararlılık
- Tarayıcı hafızası dolduğunda veriler sessizce kayboluyordu. Artık "önce yedek al" uyarısı çıkıyor.
- Bozuk kayıtlar artık listeleri tamamen çökertmiyor.
- Aynı anda eklenen kayıtların kimlikleri çakışabiliyordu. Düzeltildi.
- Cüzdanda toplu silme "0 kayıt" siliyordu. Düzeltildi.
- Sayfalar arasında farklı stil/kod sürümü yüklenmesi (önbellek sorunu) giderildi.
- İndirme işlemlerindeki bellek sızıntısı kapatıldı.

#### ⚠️ Güncelleme uyarısı
Uygulamayı **çok eski bir sürümden** (hiç güncellenmemiş, ilk sürüm verisi) bu sürüme geçiriyorsan, açılışta tutarlar tek seferlik olarak yeni formata çevrilir.
Güncellemeden önce eski sürümde **Ayarlar → Yedek İndir** yapmanı öneririm. Bir sorun olursa yedeği geri yükleyebilirsin.

Teknik değişiklik listesi için: [`FIX-NOTES.md`](FIX-NOTES.md)

---

## 🐞 Bilinen Sorunlar

- Kart limiti yetersiz olduğu için atlanan otomatik ödeme, limit sonradan artırılsa bile o ay için tekrar tahsil edilmez.
- Bir kart silindiğinde, o kartla ilgili eski cüzdan düzeltme kayıtları otomatik temizlenmez.
- Eski `GG.AA.YYYY` biçimli cüzdan tarihleri yalnızca ekranda dönüştürülür, kalıcı olarak güncellenmez.
- Mobil ve küçük ekran düzeni desteklenmez.

Bir hata bulursan GitHub'daki **Issues** sekmesinden bildirebilirsin.

---

## 🧰 Kullanılan Teknolojiler

- Saf HTML, CSS ve JavaScript (derleme adımı yok)
- [Chart.js](https://www.chartjs.org/) 4.x — grafikler
- [Flatpickr](https://flatpickr.js.org/) 4.6.13 — tarih seçici
- [Font Awesome](https://fontawesome.com/) 6.4.0 — ikonlar
- Tarayıcı LocalStorage — veri saklama

---

## 📁 Dosya Yapısı

```
cebimdekikasa/
├── index.html        # Dashboard
├── expenses.html     # Harcamalar
├── credit.html       # Kredi kartları
├── recurring.html    # Düzenli işlemler
├── savings.html      # Birikimler / varlıklar
├── analysis.html     # Analiz grafikleri
├── calendar.html     # Takvim
├── settings.html     # Ayarlar ve yedekleme
├── guide.html        # Kullanım rehberi
├── feedback.html     # Geri bildirim
├── main.js           # Tüm uygulama mantığı
├── design.css        # Tüm stiller
├── FIX-NOTES.md      # Teknik düzeltme notları
└── README.md
```

---

## 📝 Not

Bu proje, yapay zekâ modelleri kullanılarak **"vibe coding"** yaklaşımıyla geliştirilmiştir.
Geliştiricinin yazılım konusunda teknik geçmişi yoktur. Kod gözden geçirilip hataları düzeltilmiş olsa da mimarisi, en iyi uygulamalara uygunluğu veya güvenliği garanti edilmez. Kişisel kullanım içindir; finansal kararlar için tek kaynak olarak kullanma.
