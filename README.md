# KVKK Kontrol — Kişisel Veri Tarama ve Maskeleme

<img src="docs/kvkk-kontrol-logo.png" alt="KVKK Kontrol logosu" width="340" />

**KVKK Kontrol**, paylaşmadan önce Türkçe metinlerdeki **6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK)** kapsamındaki kişisel verileri (**Madde 5**) ve özel nitelikli verileri (**Madde 6**) tespit eden, risk düzeyini özetleyen ve tek tıkla maskeleyen bir ön kontrol web uygulamasıdır.

Uygulama; 24 kategorili nicemlenmiş **INT8 ONNX** çıkarım servisi (`api/`, sunucu tarafı `/api/*` proxy arkasında) ile kullanıcı metni odaklı, sade Türkçe React/TypeScript arayüzünden (`kvkk-kontrol`) oluşur.

---

## Canlı Bağlantılar

| Bileşen | Bağlantı / Erişim | Adres |
| --- | --- | --- |
| **Web Uygulaması** | Vercel (`kvkk-kontrol`) | https://kvkk-kontrol.vercel.app |
| **Aynı Kaynak API Proxy** | Sunucu tarafı korumalı (`/api/*`) | `https://kvkk-kontrol.vercel.app/api/health` |
| **GitHub Deposu** | `N4YuC4/kvkk-kontrol` | https://github.com/N4YuC4/kvkk-kontrol |

---

## Ekran Görüntüleri

### Aydınlık Mod
![KVKK Kontrol Aydınlık Mod](docs/screenshot.png)

### Karanlık Mod
![KVKK Kontrol Karanlık Mod](docs/screenshot-dark.png)

---

## Sistem Mimarisi (Korumalı API + Same-Origin `/api/*` Proxy)

Python çıkarım bağımlılıkları ile React/Vite ön yüzünü birbirinden izole etmek için iki ayrı servis kullanılır; çıkarım API'si doğrudan anonim erişime kapalıdır ve yalnızca sunucu tarafı `API_INTERNAL_KEY` gizli anahtarıyla kimlik doğrulaması yapan same-origin `/api/*` proxy (`web/api/index.ts`) üzerinden erişilir:

```text
03-web-gelistirme-yapay-zeka/
├── api/                          # Özel Çıkarım API Servisi (Python 3.12 + Fluid Compute + X-Internal-Key)
│   ├── app/
│   │   ├── main.py               # FastAPI giriş noktası, X-Internal-Key koruması & sıkılaştırılmış CORS
│   │   ├── inference.py          # ONNX Runtime INT8 çıkarım ve belge risk puanlama motoru
│   │   ├── labels.py             # 24 KVKK kategorisi, Madde 5/6 düzeyi & hassasiyet profilleri
│   │   ├── segmenter.py          # Genel Türkçe fonotaktik & yapısal cümle bölümleyici
│   │   └── schemas.py            # Pydantic istek/yanıt modelleri
│   ├── model/                    # kvkk_distilbert_int8.onnx (65.41 MiB), tokenizer.json, thresholds.json
│   ├── tests/                    # pytest birim, güvenlik ve API testleri
│   ├── pyproject.toml            # Hafif bağımlılıklar (fastapi, onnxruntime, tokenizers, numpy, pydantic)
│   └── vercel.json               # Fluid Compute & 60s maxDuration yapılandırması
│
├── web/                          # Vercel Projesi: kvkk-kontrol (Vite + React + TypeScript + /api/* Proxy)
│   ├── api/
│   │   └── index.ts              # Same-origin sunucu tarafı proxy (API_BASE_URL + API_INTERNAL_KEY + allowlist)
│   ├── src/
│   │   ├── types/kvkk.ts         # API & arayüz ortak TypeScript sözleşmeleri
│   │   ├── lib/
│   │   │   ├── segmenter.ts      # İstemci tarafı genel Türkçe fonotaktik & yapısal cümle bölümleyici
│   │   │   ├── redactor.ts       # İki modlu KVKK maskeleyici (smart / sentence)
│   │   │   ├── storage.ts        # LocalStorage Tarama Geçmişi, ayarlar ve JSON/MD dışa aktarım
│   │   │   └── __tests__/        # Vitest + jsdom birim ve proxy testleri
│   │   ├── services/kvkkApi.ts   # Same-origin `/api` istemcisi (zaman aşımı, yeniden deneme, >50K parçalama)
│   │   ├── data/presets.ts       # 5 örnek Türkçe senaryo ("Örnek dene" menüsü)
│   │   ├── hooks/                # useKvkkWorkspace.ts, useTheme.ts
│   │   └── components/           # TopBar, DocumentPane, RiskInspectorPane, AuditVaultDrawer, ThresholdDrawer, ModelInfoModal
│   ├── .env.example              # Ortam değişkeni şablonu (VITE_API_BASE_URL=/api)
│   ├── .env.production           # Production API yolu (VITE_API_BASE_URL=/api)
│   └── vercel.json               # /api/* sunucu fonksiyonu ve SPA yönlendirme kuralları
│
└── docs/
    ├── screenshot.png            # Aydınlık mod canlı tarama ekran görüntüsü
    └── screenshot-dark.png       # Karanlık mod canlı tarama ekran görüntüsü
```

---

## Öne Çıkan Özellikler

- **Kullanıcı Metni Odaklı Sade Çalışma Alanı:** Açılışta boş metin editörü ve `.txt` sürükle-bırak/yükleme alanı ön plandadır; hazır örnekler ikincil **Örnek dene** menüsünde yer alır. Belge adı yüklenen `.txt` dosya adından veya seçilen örnekten alınır; metin doğrudan yapıştırıldığında ilk satırdan otomatik türetilir.
- **Sıcak Editoryal Aydınlık & Karanlık Mod:** `kvkk_theme` (`LocalStorage`) ve `prefers-color-scheme` desteği ile FOUC (beyaz parlama) olmadan sınıf tabanlı (`html.dark`) tema geçişi sunar.
- **Genel Türkçe Fonotaktik & Yapısal Cümle Bölümleyici:** Sabit kısaltma sözlüğü kullanmadan; sesli harf içermeyen tokenlar (`Dr.`, `Ltd.`, `Şti.`, `Bşk.`), geçersiz Türkçe son ünsüz kümeleri (`Uzm.`, `Ecz.`, `Ünv.`, `Alb.`), baş ünsüz kümeleri (`Prof.`), kısa unvan/etiket yapıları (`Av. Ayşe`, `Huk. Fak.`, `No. 12`), çok noktalı ifadeler (`T.C.`, `K.V.K.K.`), tarih/saat/sayı/URL/e-posta örüntüleri ve genel sıra sayısı/yıl ayrımı (`12. İş Mahkemesi` vs `1987. Yeni...`) üzerinden doğru cümle sınırları çıkarır.
- **24 KVKK Kategorisi (Madde 5 & Madde 6):** 10 Özel Nitelikli kategori (`saglik`, `biyometrik`, `genetik`, `ceza_mahkumiyeti`, `cinsel_hayat`, `dernek_vakif_sendika`, `din_felsefi_inanc`, `irk_etnik`, `kilik_kiyafet`, `siyasi_dusunce`) ve 14 Genel Nitelikli kategori (`kimlik`, `iletisim`, `finans`, `ozluk`, `mesleki_deneyim`, `musteri_islem`, `hukuki_islem`, `islem_guvenligi`, `lokasyon`, `arac`, `fiziksel_mekan_guvenligi`, `gorsel_isitsel`, `pazarlama`, `risk_yonetimi`).
- **İki Modlu KVKK Maskeleme (`redactor.ts`):**
  - **Sadece verileri gizle (`smart`):** İşaretli cümlelerde TCKN, IBAN, kredi kartı, telefon, e-posta, IPv4 ve plaka örüntülerini maskeler; yapılandırılmış örüntü içermeyen Madde 6 cümlelerini `[KVKK:SAĞLIK]` gibi etiketlerle gizler.
  - **Riskli cümleleri gizle (`sentence`):** İşaretlenen cümlenin tamamını `[GİZLENDİ — <Kategori1, Kategori2>]` biçiminde değiştirir.
- **Eski Sonuç Koruması (Stale-Tab Guard):** Metin düzenlendiğinde veya yeni dosya/örnek yüklendiğinde önceki tarama sonuçlarıyla **İşaretli Metin** / **Maskelenmiş** sekmelerine geçilmesi engellenir ve kullanıcıya yeniden tarama uyarısı gösterilir.
- **Tarama Ayarları & Gelişmiş Skorlar:** `Dengeli` (`optimized`), `Hassas` (`strict`) ve `Esnek` (`lenient`) profilleri ile kategori bazlı hassasiyet kaydırıcıları **Ayarlar** çekmecesinde, detaylı olasılık çubukları ise seçili cümle kartında katlanabilir **Gelişmiş skorlar** altında yer alır.
- **Tarama Geçmişi (`LocalStorage`):** Son 50 tarama `kvkk_xray_vault_v1` anahtarı altında tarayıcıda saklanır; arama, risk düzeyine göre filtreleme, çalışma alanına geri yükleme ve `.md` / `.json` rapor dışa aktarma desteklenir.

---

## Kullanılan Teknolojiler

| Katman | Teknolojiler |
| --- | --- |
| **Frontend** | React 19, TypeScript 5.8, Vite 8, Tailwind CSS v4, Lucide React |
| **Frontend Test** | Vitest 5, jsdom |
| **Backend API** | Python 3.12, FastAPI, Pydantic v2 |
| **Çıkarım Motoru** | ONNX Runtime (`kvkk_distilbert_int8.onnx` — 65.41 MiB), Hugging Face `tokenizers`, NumPy |
| **Backend Test** | pytest |
| **Veri Saklama** | Tarayıcı `LocalStorage` (`kvkk_xray_vault_v1`, `kvkk_xray_settings_v1`, `kvkk_theme`) |
| **Dağıtım** | Vercel (`kvkk-kontrol` web + `/api/*` sunucu proxy & korumalı çıkarım servisi) |

---

## Kurulum ve Çalıştırma Adımları

### 1. Ön Gereksinimler

- Node.js 24.15.0 veya daha yeni bir 24.x sürümü ve npm. Kilit dosyasındaki tarayıcı test bağımlılıkları bu tabanı gerektirir.
- Python 3.12+ (yerel API çalıştırmak için)

### 2. Frontend (`web/`) Kurulumu, Test ve Derleme

```bash
cd web
npm ci
cp .env.example .env.local
npm run dev
```

Test ve production derlemesi:

```bash
npm run test
npm run build
```

### 3. Backend API (`api/`) Kurulumu ve Test

Proje kök dizininden (`03-web-gelistirme-yapay-zeka/`):

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e ./api uvicorn pytest httpx
cd api
uvicorn app.main:app --reload --port 8000
```

*(Alternatif olarak `cd api && pip install -e . uvicorn pytest httpx` komutu `api/pyproject.toml` bağımlılıklarını editable olarak kurar; `uvicorn` yerel geliştirme sunucusu, `pytest` ve `httpx` ise test paketi içindir.)*

Backend testleri (proje kök dizininden `03-web-gelistirme-yapay-zeka/`):

```bash
cd api && ../.venv/bin/python -m pytest
```

Yerel geliştirmede `web/.env.local` dosyasında `API_BASE_URL=http://127.0.0.1:8000` (ve gerekiyorsa `API_INTERNAL_KEY`) tanımlandığında Vite geliştirme sunucusu `/api/*` isteklerini yerel FastAPI servisine yönlendirir. Production ortamında `API_BASE_URL` ve `API_INTERNAL_KEY` yalnızca sunucu ortam değişkeni olarak saklanır; tarayıcı paketine gömülmez.

---

## AI Kullanım Aşamaları

Bu projenin geliştirme sürecinde AI kodlama asistanlarından aşağıdaki aşamalarda yararlanılmıştır:

1. **Planlama ve Sözleşme Tasarımı:** KVKK Madde 5/Madde 6 ayrımı, 24 kategorilik REST API kontratı (`/health`, `/metadata`, `/predict`, `/predict/batch`, `/analyze-document`) ve iki ayrı Vercel projesi mimarisi planlandı.
2. **Genel Türkçe Fonotaktik Bölümleyici ve Maskeleyici:** Sabit kısaltma listesi gerektirmeyen fonotaktik/yapısal cümle bölümleyici (`segmenter.ts` & `segmenter.py`) ile iki modlu maskeleme (`redactor.ts`) geliştirildi.
3. **Kullanıcı Odaklı Arayüz ve Karanlık Mod:** Sade Türkçe metinler, editoryal aydınlık/karanlık tema paleti, FOUC önleme betiği, kademeli detay açılımı ve eski sonuç koruma akışları üretildi.
4. **TDD Testleri ve Hata Ayıklama:** Vitest ve pytest test paketleri ile cümle bölümleme, PII örüntü çakışmaları, `LocalStorage` hata toleransı, API yeniden deneme/parçalama ve tarayıcı görsel kontrolleri doğrulandı.
5. **Dağıtım ve Dokümantasyon:** Vercel production dağıtımları, canlı uç nokta doğrulamaları, ekran görüntüleri ve proje dokümantasyonu tamamlandı.

---

## Yasal Uyarı

KVKK Kontrol yalnızca ön kontrol ve metin maskeleme amacıyla geliştirilmiş yardımcı bir araçtır; üretilen sonuçlar **resmî hukuki danışmanlık yerine geçmez**.
