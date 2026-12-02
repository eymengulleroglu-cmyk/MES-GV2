# MES-G — Üretim Yürütme Sistemi (MES)

Küçük ve orta ölçekli imalat işletmeleri için üretim yürütme sistemi (MES) prototipi. Render üzerinde yayımlanır.

## En kolay kurulum: tek tıkla ortak canlı veri

İki bilgisayarın **aynı veriyi anında** görmesi için tek servis yeterli. Uygulama, API ve PostgreSQL birlikte kurulur; ayrıca statik site veya `VITE_API_URL` ayarı gerekmez.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/eymengulleroglu-cmyk/MES-GV2)

1. Düğmeye basın, Render hesabıyla giriş yapın (ücretsiz).
2. **Apply / Create** deyin. Render; PostgreSQL'i, uygulamayı ve API'yi birlikte kurar. Veritabanı tablosu (`prisma migrate deploy`) otomatik hazırlanır.
3. Deploy bitince Render'ın verdiği adresi (ör. `https://mes-g-live.onrender.com`) **her iki bilgisayarda** açın.
4. Ayarlar → **Ortak Canlı Veri** kartında durum **Canlı** olmalıdır. Bir bilgisayarda yaptığınız değişiklik yaklaşık 3 saniyede diğerinde görünür.

> Ücretsiz Render servisi 15 dakika hareketsizlikten sonra uykuya geçebilir; ilk açılış 30-60 saniye sürebilir. Sonrasında normal hızda çalışır. Kalıcı kullanım için ücretli plan önerilir.

## Nasıl çalışır?
- **Tek servis modu:** Arayüz ve `/api/shared` aynı adresten yayınlanır. Giriş, token veya hesap gerekmez.
- Veriler tarayıcıda hemen gösterilir, arka planda sunucuya yazılır; diğer bilgisayarlar aynı veriyi okur.
- Çakışmada en yeni değişiklik korunur.
- Tema, rol ve pano düzeni gibi kişisel tercihler eşitlenmez; her bilgisayarda yerel kalır.
- Sunucu tanımlı değilse uygulama yerel demo modunda çalışır ve veriler yalnızca o tarayıcıda saklanır.

## Teknoloji
- Frontend: React + TypeScript + Vite + Tailwind CSS (açık/koyu tema)
- React Router, React Query, Recharts
- Backend: Node.js + Express + Prisma + PostgreSQL (`server/`)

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

## Yapay Zeka, RAG ve n8n (isteğe bağlı)

Yeni **Yapay Zeka → AI Asistan** sayfası, demo verilerinizde arama yapıp
**kaynak göstererek** yanıt verir (RAG). Üç katman birbirinden bağımsızdır:

| Katman | Gerekli mi? | Ne yapar? |
| --- | --- | --- |
| Yerel RAG | Her zaman açık | Duruş, fire, OEE, stok, kalite, geciken iş emri, bakım, SPC, izlenebilirlik ve alarm sorularını demo verisinde arar; kaynak listeler. |
| LLM | İsteğe bağlı | Sunucuda `AI_API_KEY` varsa bulunan kayıtları ve son konuşma turlarını doğal Türkçe yanıta çevirir. Yoksa yerel moda düşer. |
| n8n | İsteğe bağlı | Sunucuda `N8N_WEBHOOK_URL` varsa alarm/gecikme/rapor olaylarını otomasyona gönderir. |

Kurulum gerekmez: anahtar tanımlamazsanız AI Asistan **Yerel RAG** olarak
çalışır. Anahtarlar yalnızca sunucu ortam değişkenlerinde tutulur, tarayıcıya
ve depoya konmaz.

AI Asistan sayfasında canlı özet kartları (aktif/gecikmiş iş emri, duruş, fire,
ortalama OEE, açık alarm, bilgi tabanı), kategori filtreli örnek sorular, yanıt
altında takip soruları, ilgili modüle giden kaynak bağlantıları, yanıtı kopyalama
ve sohbeti temizleme bulunur. Bilgi tabanı 34 Türkçe belgeden oluşur; eş anlamlı
genişletme sayesinde "arıza" yazınca "duruş", "hurda" yazınca "fire" kayıtları da
bulunur.

```env
# Sunucu (opsiyonel)
AI_API_KEY=sk-...                        # LLM'i etkinleştirir
AI_BASE_URL=https://api.openai.com/v1    # OpenAI uyumlu servis (OpenRouter, Groq, Ollama…)
AI_MODEL=gpt-4o-mini
N8N_WEBHOOK_URL=https://n8n.example.com/webhook/mes-g
N8N_WEBHOOK_SECRET=paylasilan-anahtar
```

Kavramların ayrıntılı açıklaması, mimari ve sunum soruları:
[`docs/rag-llm-n8n.md`](docs/rag-llm-n8n.md).

## Modüller
- Yapay Zeka: AI Asistan (RAG, isteğe bağlı LLM ve n8n)
- Üretim: Planlama, Siparişler, Ürünler, Müşteriler, İş Emirleri, Üretim Girişi, Üretim Takibi, Vardiya Planı, Üretim Simülasyonu (Demo), Andon Panosu, Olay & Alarm Merkezi
- Makine: İş Merkezleri, Makine Listesi, Arıza Nedenleri, Bakım Planları, OEE, Duruş & Fire
- Kalite: Kontrol Parametreleri, Kalite Ölçüm Kayıtları, Hata Türleri, SPC
- Stok: Hammadde, Stok Hareketleri, Yarı Mamul, Mamul
- İzlenebilirlik: Lot Takibi, Seri No Takibi, İzlenebilirlik Sorgu
- Raporlar: Üretim, Verimlilik, Arıza, Kalite, Kayıp Analizi
- Yönetim: Kullanıcılar, Müşteriler, Denetim Kaydı, Yetkiler, Alarm Kuralları, Sistem Ayarları, Kullanım Talimatı

## Demo verisi ve girişsiz paylaşım
Tüm veriler sentetik demodur. Simülasyon kayıtları "DEMO SİMÜLASYONU" olarak etiketlenir. Ayarlar ekranından sıfırlanabilir (onaylı). Gerçek müşteri/tedarikçi verisi kullanılmaz.

Simülasyonda üretim adetleri rastgele sıçramaz; her parça ürünün **çevrim süresi** (Flanş 75, Çelik Mil 90, Motor Braketi 45, Alüminyum Gövde 120, Rulman Yatağı 60 sn/parça) dolunca tek tek tamamlanır. Çevrim süreleri gerçek üretim süreleridir; demo izlenebilir kalsın diye zaman 20× hızlandırılmıştır (1x hızda 1 gerçek saniye ≈ 20 üretim saniyesi). Canlı İş Emirleri kartında çevrim süresi, kalan adet ve tahmini bitiş süresi görünür.

Uygulama GitHub hesabı, token veya şifre istemez. İlk açılışta tüm modüllerin ortak demo verileri tarayıcıya yüklenir; adresi açan herkes pano ve modülleri dolu görür. Ayarlar → **Girişsiz Paylaşım** ile oluşturulan bağlantı, güncel tarayıcı verilerini başka bir kişiye hesap açmadan taşır. Bağlantı veriyi kendi içinde taşır; sunucuya kaydedilmez.

Paylaşım bağlantısı her zaman sitenin kök adresine (`https://adres/#paylasim=...`) işaret eder. Böylece `/ayarlar` gibi derin bir yolun sunucuda ayrıca karşılanması gerekmez ve statik barındırmalarda "NOT FOUND" oluşmaz. Bağlantı bir mesaj uygulamasında bölünür veya tarayıcıda açılmazsa, **Ayarlar → Girişsiz Paylaşım → “Bağlantıyı Yapıştır ve Yükle”** alanına tamamını yapıştırarak veriler doğrudan içe aktarılabilir. `localhost`/özel ağ adresinden oluşturulan bağlantılar yalnızca o bilgisayarda açılır; başka cihaz için yayınlanmış adres kullanılmalıdır.

Statik barındırma (GitHub Pages gibi) için derleme sonunda `dist/404.html` üretilir; sunucu tarafı yönlendirmesi olmayan ortamlarda derin bağlantılar da uygulamayı açar.

## Ortak canlı veri

### Tek servis (önerilen)
`render.yaml` tek bir web servisi (`mes-g-live`) ve PostgreSQL (`mes-g-db`) tanımlar. Uygulama derlenmiş arayüzü kendisi sunar; tarayıcı `/api/shared` adresine aynı kökten erişir. `VITE_SHARED_MODE=true` bu modu etkinleştirir.

### Ayrı API (eski kurulum)
Arayüz ayrı bir statik sitede kalacaksa `VITE_API_URL=https://mes-g-api.onrender.com` tanımlanır. Bu durumda `CORS_ORIGIN` de statik sitenin adresi olmalıdır.

### Yerel demo
İkisi de tanımlı değilse uygulama yerel demo modunda çalışır; veriler yalnızca o tarayıcıda saklanır.

Not: Ortak çalışma alanı herkese açık demo verisidir; gerçek müşteri/üretim verisi veya gizli anahtar konmamalıdır.

## Render
- Tek servis: build `npm ci --include=dev && npm run build && cd server && npm ci --include=dev && npx prisma generate && npm run build && npx prisma migrate deploy`, start `node server/dist/index.js`.
- Sağlık kontrolü: `/health`.
- Gizli anahtarlar (`DATABASE_URL`, `JWT_SECRET`, `SETUP_TOKEN`, `AI_API_KEY`, `N8N_WEBHOOK_URL`) Render env vars'ta tutulur; depoya konmaz.
- Frontend'e yalnızca gizli olmayan `VITE_SHARED_MODE` veya `VITE_API_URL` gömülür.
- AI ve otomasyon rotaları hız sınırlıdır: `/api/ai` dakikada 30, `/api/automation` dakikada 20 istek.
- LLM anahtarı yoksa `/api/ai/chat` 501, n8n adresi yoksa `/api/automation/notify` 503 döner; arayüz yerel moda düşer.
