# MES-G — Üretim Yürütme Sistemi (MES)

Küçük ve orta ölçekli imalat işletmeleri için üretim yürütme sistemi (MES) prototipi. Render üzerinde yayımlanır.

## Teknoloji
- Frontend: React + TypeScript + Vite + Tailwind CSS (açık/koyu tema)
- React Router, React Query, Recharts
- Backend (Faz 3 iskeleti): Node.js + Express + Prisma + PostgreSQL (`server/`)

## Çalıştırma (frontend)
```bash
npm install
npm run dev
```
Üretim derlemesi:
```bash
npm run build
```

## Backend (isteğe bağlı)
```bash
cd server
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```
Detaylar: `server/README.md`. Render kurulumu için `render.yaml` ve `.env.example` dosyalarına bakın.

## Modüller
- Üretim: Planlama, Siparişler, Ürünler, Müşteriler, İş Emirleri, Üretim Girişi, Üretim Takibi, Vardiya Planı, Üretim Simülasyonu (Demo), Andon Panosu, Olay & Alarm Merkezi
- Makine: İş Merkezleri, Makine Listesi, Arıza Nedenleri, Bakım Planları, OEE, Duruş & Fire
- Kalite: Kontrol Parametreleri, Kalite Ölçüm Kayıtları, Hata Türleri, SPC
- Stok: Hammadde, Stok Hareketleri, Yarı Mamul, Mamul
- İzlenebilirlik: Lot Takibi, Seri No Takibi, İzlenebilirlik Sorgu
- Raporlar: Üretim, Verimlilik, Arıza, Kalite, Kayıp Analizi
- Yönetim: Kullanıcılar, Müşteriler, Denetim Kaydı, Yetkiler, Alarm Kuralları, Sistem Ayarları, Kullanım Talimatı

## Demo verisi ve girişsiz paylaşım
Tüm veriler sentetik demodur. Simülasyon kayıtları "DEMO SİMÜLASYONU" olarak etiketlenir. Ayarlar ekranından sıfırlanabilir (onaylı). Gerçek müşteri/tedarikçi verisi kullanılmaz.

Uygulama GitHub hesabı, token veya şifre istemez. İlk açılışta tüm modüllerin ortak demo verileri tarayıcıya yüklenir; adresi açan herkes pano ve modülleri dolu görür. Ayarlar → **Girişsiz Paylaşım** ile oluşturulan bağlantı, güncel tarayıcı verilerini başka bir kişiye hesap açmadan taşır. Bağlantı veriyi kendi içinde taşır; sunucuya kaydedilmez.

## Ortak canlı veri (isteğe bağlı)

`VITE_API_URL` tanımlıysa uygulama tarayıcı verilerini sunucudaki ortak çalışma alanıyla eşitler. Böylece herkes aynı demo verisini görür ve düzenleyebilir (yaklaşık 3 saniyede eşitlenir, giriş gerekmez). Sunucu adresi tanımlı değilse uygulama yerel demo modunda çalışmaya devam eder.

Kurulum:
1. Render → PostgreSQL (`mes-g-db`) ve Web Service (`server/`, `render.yaml`) oluşturun.
2. İlk deploy'da `npx prisma migrate deploy` çalışır; ortak veri tablosu otomatik kurulur.
3. Statik siteye `VITE_API_URL=https://mes-g-api.onrender.com` ortam değişkenini ekleyip yeniden deploy edin.
4. Ayarlar → **Ortak Canlı Veri** kartında durum **Canlı** olmalıdır.

Not: Bu çalışma alanı herkese açık demo verisidir; gerçek müşteri/üretim verisi veya gizli anahtar konmamalıdır.

## Render
- Statik frontend: `npm install && npm run build`, yayın klasörü `./dist`, SPA rewrite `/* → /index.html`.
- API (Faz 3): ayrı web servisi (`server/`), PostgreSQL veritabanı. Gizli anahtarlar Render env vars'ta (`.env.example`).
- Gizli anahtarlar frontend koduna konmaz.