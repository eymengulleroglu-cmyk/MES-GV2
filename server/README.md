# MES-G Backend (Faz 3) — Kurulum

Bu klasör Node.js + PostgreSQL API'sidir. İki çalışma biçimi vardır:

- **Tek servis (önerilen):** API, derlenmiş arayüzü de sunar. Arayüz `/api/shared` adresine aynı kökten erişir; ayrı statik site ve `VITE_API_URL` gerekmez.
- **Ayrı servis:** Arayüz statik sitede, API ayrı web servisinde çalışır.

## Tek tıkla Render (önerilen)

Repo kökündeki `render.yaml` şunları birlikte kurar:
- `mes-g-live` web servisi (arayüz + API)
- `mes-g-db` PostgreSQL

Deploy sonrası tek adres iki bilgisayarda açılır; veriler ~3 saniyede eşitlenir. `VITE_SHARED_MODE=true` arayüzde aynı kök API'yi etkinleştirir.

## Yerel geliştirme

```bash
cd server
cp ../.env.example .env   # DATABASE_URL ve JWT_SECRET doldurun
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run dev
```

API: http://localhost:4000/health

## Ayrı servis kurulumu (eski yöntem)

1. Render Dashboard → **New → PostgreSQL** → name `mes-g-db`, plan Free. `DATABASE_URL`'i kopyalayın.
2. Render Dashboard → **New → Web Service** → repo seçin, **Root Directory: `server`**, Build: `npm ci --include=dev && npx prisma generate && npm run build && npx prisma migrate deploy`, Start: `npm start`.
3. Env vars: `DATABASE_URL` (DB'den), `JWT_SECRET` (Generate), `CORS_ORIGIN` (frontend URL), `NODE_ENV=production`.
4. Frontend static site env var: `VITE_API_URL` = API URL (ör. https://mes-g-api.onrender.com). Render → Static Site → Environment → Add.
5. Redeploy frontend.
6. Ayarlar → **Ortak Canlı Veri** kartında durum **Canlı** olmalıdır.

## Ortak canlı veri (girişsiz)

- `GET /api/shared?since=ISO` değişen belgeleri, `PUT /api/shared` toplu yazmayı sağlar.
- Giriş/token gerekmez; yalnızca `mesg-*` anahtarları ve sentetik demo verisi saklanır (`SharedDocument` tablosu).
- CORS bu rota için tüm kaynaklara açıktır; gizli veri konmamalıdır.
- `prisma migrate deploy` yeni `20261130000000_shared_documents` migration'ını uygular. Elle SQL çalıştırmanız gerekmez.

## Yapay zeka ve otomasyon (isteğe bağlı)

İki rota grubu eklendi; ikisi de **anahtarsız çalışmaya devam eder**.

### LLM köprüsü — `/api/ai`
- `GET /api/ai/status` → `{ llm, model, automation }` (anahtar döndürmez).
- `POST /api/ai/chat` → `{ question, context[] }` alır, OpenAI uyumlu modele iletir.
- `AI_API_KEY` yoksa **501** döner; arayüz yerel RAG moduna düşer.
- Anahtar ve model yalnızca sunucuda: `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`.
- Sağlayıcı hata verirse **502** döner; tarayıcı yine yerel moda düşer.
- Dakikada 30 istek, 30 saniye zaman aşımı, en fazla 12 bağlam kaydı.

### n8n köprüsü — `/api/automation`
- `GET /api/automation/status` → `{ automation }`.
- `POST /api/automation/notify` → `{ event, payload }` olayını webhook'a iletir.
- `N8N_WEBHOOK_URL` yoksa **503** döner; uygulama normal çalışır.
- `N8N_WEBHOOK_SECRET` varsa `X-MESG-Secret` başlığıyla gönderilir.
- İzinli olaylar: `test`, `alarm`, `kritik-durus`, `fire-limiti`, `stok-kritik`,
  `is-emri-gecikme`, `gunluk-rapor`, `vardiya-devir`.
- Dakikada 20 istek, 10 saniye zaman aşımı.

Örnek ortam değişkenleri:

```env
AI_API_KEY=sk-...
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
N8N_WEBHOOK_URL=https://n8n.example.com/webhook/mes-g
N8N_WEBHOOK_SECRET=paylasilan-anahtar
```

Ayrıntılı açıklama: [`../docs/rag-llm-n8n.md`](../docs/rag-llm-n8n.md).

## Güvenlik notları
- Gizli anahtarlar (JWT_SECRET, DATABASE_URL, AI_API_KEY, N8N_WEBHOOK_URL) yalnızca Render env vars'ta; depoya konmaz.
- Frontend'de yalnızca gizli olmayan `VITE_API_URL` veya `VITE_SHARED_MODE` bulunur.
- Her tablo `tenantId` ile izole; JWT tenantId taşır.
- Tüm yazma işlemleri AuditLog'a kaydedilir.
- Ortak çalışma alanı herkese açıktır; gerçek müşteri/üretim verisi ve kişisel bilgi yazılmamalıdır.

## Geçiş (localStorage → DB)
- İlk açılışta tarayıcıdaki ortak demo verileri sunucu boşsa otomatik yüklenir.
- Kimlik doğrulamalı iş emirleri için `/api/auth/register` ile tenant + admin oluşturabilirsiniz; girişsiz ortak veri bunu gerektirmez.

## Yayın biçimleri
- **Tek servis (önerilen):** `render.yaml` arayüz + API + PostgreSQL'i birlikte kurar; tek URL kullanılır.
- **Ayrı servis:** Statik site + API ayrı kalır; statik sitede `VITE_API_URL`, API'de `CORS_ORIGIN` tanımlanır.
- `VITE_SHARED_MODE=true` ise arayüz aynı kökteki `/api/shared` adresini kullanır.
- Hiçbiri tanımlı değilse uygulama demo (localStorage) modunda çalışır.
