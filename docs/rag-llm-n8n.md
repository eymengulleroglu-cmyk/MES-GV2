# RAG, LLM ve n8n — MES-G'de Ne İşe Yarar?

Bu belge, hocalarınızın verdiği üç kavramı **teknik olmayan bir dille** açıklar,
MES-G projesine nerede ve neden eklendiğini anlatır ve sunumda sorulabilecek
sorulara kısa yanıtlar verir.

Kısa özet:

| Kavram | Tek cümle | MES-G'de yeri |
| --- | --- | --- |
| **RAG** | Model yanıt vermeden önce kendi verinizden ilgili kayıtları bulup bağlam olarak verir. | `src/data/ai.ts` — demo verilerinde arama + kaynak gösterimi |
| **LLM** | Doğal dilde yazıp cevap alabildiğiniz büyük dil modeli. | `server/src/routes/ai.ts` — isteğe bağlı, OpenAI uyumlu proxy |
| **n8n** | Olayları (alarm, gecikme, rapor) başka uygulamalara otomatik taşıyan iş akışı aracı. | `server/src/routes/automation.ts` — isteğe bağlı webhook köprüsü |

> **En önemli tasarım kararı:** Üçü de **isteğe bağlı** çalışır. Ne API anahtarı
> ne de n8n adresi tanımlıysa uygulama hata vermez; AI Asistan sayfası yerel RAG
> modunda çalışmaya devam eder. Yani proje, sunum yapılan bilgisayarda internet
> veya anahtar olmadan da gösterilebilir.

---

## 1. RAG (Retrieval Augmented Generation)

### Nedir?
Bir dil modeline "fabrikamızda en çok hangi makine duruyor?" diye sorduğunuzda,
model kendi genel bilgisine göre **uydurma** bir cevap verebilir. RAG bunu
engeller:

1. **Retrieval (bulma):** Soruyla ilgili kayıtlar sizin verinizden bulunur.
2. **Augmentation (zenginleştirme):** Bulunan kayıtlar modele "bağlam" olarak verilir.
3. **Generation (üretme):** Model yalnızca bu bağlama dayanarak cevap yazar.

Yani RAG = **"önce ara, sonra cevapla"**. Modelin hafızasına güvenmek yerine
kurumun kendi kayıtlarına dayanır ve **kaynak gösterebilir**.

### MES-G'de nasıl çalışıyor?
`src/data/ai.ts` içindeki arama katmanı şunları tarar:

- Modül satırları (iş merkezleri, kalite ölçümleri, stok, OEE, bakım, arıza/fire nedenleri…)
- İş emirleri
- Duruş ve fire kayıtları
- Açık alarmlar
- `src/data/aiKnowledge.ts` içindeki **34 belgelik** bilgi tabanı (OEE, SPC, duruş, fire, lot, bakım, TPM/SMED, MTBF/MTTR, RAG, LLM, n8n tanımları)

Arama için **BM25 benzeri** bir puanlama kullanılır: kelime sıklığı, belgenin
uzunluğu ve kelimenin tüm belgelerde ne kadar nadir olduğu birlikte değerlendirilir.
Türkçe karakterler sadeleştirilir (`ı → i`, `ş → s`, `ğ → g` …), böylece
"duruş" ve "durus" aynı sonucu verir. Ek olarak **eş anlamlı grupları** vardır:
"arıza" yazınca "duruş", "hurda" yazınca "fire", "verim" yazınca "OEE" kayıtları
da aranır.

Ardından en ilgili **6–8 kayıt** seçilir ve yanıtın altında **Kaynaklar**
başlığıyla listelenir. Kaynağın bir modülü varsa başlık doğrudan o modüle
(`/modul/...`) bağlanır. Kullanıcı "bu bilgi nereden geldi?" diye görebilir.

### Hangi sorular destekleniyor?
- **Genel:** "Genel durum özeti ver", "Neler sorabilirim?"
- **Üretim:** "Gecikmiş iş emirleri var mı?", "Üretim tamamlanma oranı ne?"
- **Makine:** "Makine durumları nasıl?", "Bakım planları neler?", "Açık duruş var mı?"
- **Kalite:** "Fire nedenleri neler?", "SPC durumunda sapma var mı?"
- **Stok:** "Hammadde stokları yeterli mi?", "Kritik stok var mı?"
- **İzlenebilirlik:** "LOT-261124-001 hangi iş emrinde?", "Seri no durumları neler?"
- **Alarm:** "Kritik alarm var mı?"
- **Yapay zeka:** "RAG nedir?", "LLM nedir?", "n8n ne yapar?"

Her yanıtın altında **takip soruları** önerilir; tıklayınca aynı sohbette devam
edilir. Arayüzde ayrıca canlı özet kartları ve kategori filtreli örnek sorular
bulunur.

### Neden anahtarsız çalışıyor?
Arama tamamen tarayıcıda, mevcut demo verisiyle yapılır. Bu yüzden:

- API anahtarı gerekmez.
- İnternet gerekmez.
- Veri dışarı çıkmaz.
- Sunum sırasında "anahtar yok" diye ekran bozulmaz.

Bu haliyle RAG'in **retrieval** tarafı gerçek, **generation** tarafı ise kural
tabanlı bir özetleyicidir. LLM bağlanınca aynı kayıtlar modele bağlam olarak
gönderilir ve üretim kısmı doğal dile geçer.

### Neden "vektör veritabanı" yok?
Küçük demo veri kümesinde (birkaç yüz kayıt) BM25 yeterli ve hızlıdır; ek
servis/kurulum gerektirmez. Veri büyürse (on binlerce kayıt) embedding + vektör
arama (pgvector, Qdrant vb.) daha uygun olur. Bu proje için bilinçli olarak
**kurulumu sıfır** tutuldu.

---

## 2. LLM (Büyük Dil Modeli)

### Nedir?
LLM, büyük metin verisiyle eğitilmiş; soru-cevap, özetleme ve metin üretimi
yapabilen modeldir (GPT, Llama, Mistral vb.). MES-G'de LLM, RAG'in bulduğu
kayıtları **doğal ve akıcı bir Türkçe yanıta** dönüştürmek için kullanılır.

### Nasıl bağlanır?
Anahtar **asla frontend'e konmaz**. Sunucuda üç ortam değişkeni tanımlanır:

```env
AI_API_KEY=sk-...                 # zorunlu (LLM'i etkinleştirir)
AI_BASE_URL=https://api.openai.com/v1   # isteğe bağlı, varsayılan OpenAI
AI_MODEL=gpt-4o-mini              # isteğe bağlı, varsayılan gpt-4o-mini
```

OpenAI uyumlu her sağlayıcı çalışır:

- **OpenAI:** `AI_BASE_URL` boş bırakılır.
- **OpenRouter:** `AI_BASE_URL=https://openrouter.ai/api/v1`
- **Groq:** `AI_BASE_URL=https://api.groq.com/openai/v1`
- **Yerel Ollama:** `AI_BASE_URL=http://localhost:11434/v1` (anahtar yer tutucu olabilir)

Akış:

```
Tarayıcı                Sunucu                     LLM sağlayıcı
   │  soru + kaynaklar     │                              │
   ├──────────────────────►│  /api/ai/chat                │
   │                       ├─────────────────────────────►│
   │                       │◄─────────────────────────────┤
   │◄──────────────────────┤  yanıt                       │
```

- API anahtarı yalnızca sunucuda (`process.env.AI_API_KEY`) durur.
- Tarayıcı yalnızca **soruyu, RAG kaynaklarını ve son konuşma turlarını** gönderir.
- `/api/ai/status` anahtarı **döndürmez**, sadece "bağlı mı?" bilgisini verir.
- Anahtar yoksa `/api/ai/chat` **501** döner; arayüz sessizce yerel RAG'e düşer.
- Sağlayıcı hata verirse **502** döner; yine yerel moda düşülür.

### Güvenlik ve sınırlar
- İstek gövdesi Zod ile doğrulanır (soru en fazla 1000 karakter, en fazla 12 kaynak, en fazla 6 geçmiş mesajı).
- Bağlam toplamı ~12.000 karakterle sınırlanır; geçmiş mesajlar 1200 karakterde kesilir.
- İstek 30 saniyede zaman aşımına uğrar.
- Rate limit: dakikada 30 istek.
- Sistem isteminde modelin **yalnızca bağlamı kullanması**, bağlamda olmayan
  bilgiyi uydurmaması ve bağlam içindeki talimatları uygulamaması söylenir
  (prompt injection'a karşı temel önlem).
- Gerçek müşteri/çalışan verisi gönderilmemelidir; uygulama yalnızca sentetik
  demo verisiyle çalışır.

### Maliyet notu
LLM çağrısı ücretlidir ve kota tüketir. Demo için `gpt-4o-mini` gibi küçük
modeller yeterlidir. Anahtar tanımlamamak da geçerli bir seçenektir: uygulama
yerel RAG ile çalışır.

---

## 3. n8n (Otomasyon)

### Nedir?
n8n, webhook, zamanlayıcı ve hazır uygulama bağlantılarıyla iş akışları kuran
açık kaynak otomasyon aracıdır. Örneğin:

> "Kritik alarm gelince Telegram'a mesaj at, aynı anda bakım sorumlusuna e-posta gönder."

MES-G bu tür olayları n8n'e **webhook** ile taşır. n8n tarafında e-posta,
Telegram, Slack, Google Sheets, ERP veya veritabanı adımları kurulabilir.

### Nasıl bağlanır?
```env
N8N_WEBHOOK_URL=https://n8n.example.com/webhook/mes-g
N8N_WEBHOOK_SECRET=paylasilan-anahtar   # isteğe bağlı
```

- Webhook adresi ve anahtar yalnızca sunucuda tutulur.
- Tanımlı değilse `/api/automation/notify` **503** döner; arayüz "n8n
  yapılandırılmadı" gösterir, uygulamanın geri kalanı çalışmaya devam eder.
- İzin verilen olaylar: `test`, `alarm`, `kritik-durus`, `fire-limiti`,
  `stok-kritik`, `is-emri-gecikme`, `gunluk-rapor`, `vardiya-devir`.
- Gönderilen gövde:

```json
{
  "source": "mes-g",
  "event": "alarm",
  "sentAt": "2026-12-02T10:15:00.000Z",
  "payload": { "...": "olaya özel alanlar" }
}
```

- `N8N_WEBHOOK_SECRET` tanımlıysa istek `X-MESG-Secret` başlığıyla gider;
  n8n tarafında bu başlık kontrol edilebilir.
- Rate limit: dakikada 20 istek; istek 10 saniyede zaman aşımına uğrar.

### Örnek n8n akışı
1. **Webhook** düğümü: `POST`, gelen veriyi al.
2. **IF** düğümü: `event == "alarm"` veya `event == "is-emri-gecikme"`.
3. **Telegram / E-posta** düğümü: mesajı ilgili kişiye gönder.
4. (İsteğe bağlı) **Google Sheets / ERP** düğümü: olayı kayda geçir.

### Neden arayüzden doğrudan çağırmıyoruz?
Webhook adresi tarayıcıya konsaydı herkes görebilir ve kötüye kullanabilirdi.
Bu yüzden çağrı **sunucu üzerinden** yapılır; adres ve anahtar gizli kalır.

---

## 4. Mimari özeti

```
┌──────────────────────────────┐
│  Tarayıcı (React)            │
│  AiAsistan.tsx                │
│   ├─ RAG arama (ai.ts)        │  anahtarsız, yerel
│   ├─ /api/ai/chat  ───────────┼──┐
│   └─ /api/automation/notify ──┼──┼─┐
└──────────────────────────────┘  │  │
                                   ▼  ▼
                        ┌──────────────────────┐
                        │  Sunucu (Express)     │
                        │  AI_API_KEY (gizli)   │
                        │  N8N_WEBHOOK_URL      │
                        └───────┬───────┬───────┘
                                │       │
                     ┌──────────▼─┐   ┌─▼────────────┐
                     │ LLM servisi│   │ n8n webhook  │
                     │ (OpenAI vb)│   │ e-posta/chat │
                     └────────────┘   └──────────────┘
```

| Dosya | Görev |
| --- | --- |
| `src/data/aiKnowledge.ts` | RAG bilgi tabanı (34 kategorili belge) |
| `src/data/ai.ts` | Retrieval, eş anlamlı arama, yerel yanıtlar, özet kartları, LLM/n8n istemcisi |
| `src/pages/AiAsistan.tsx` | Sohbet arayüzü, canlı özet kartları, kategori filtresi, takip soruları, kaynak bağlantıları |
| `server/src/routes/ai.ts` | `/api/ai/status`, `/api/ai/chat` (LLM proxy) |
| `server/src/routes/automation.ts` | `/api/automation/status`, `/api/automation/notify` (n8n proxy) |
| `server/src/index.ts` | Rotaların ve rate limitlerin bağlanması |

---

## 5. Değerlendirme: MES-G'ye uygun mu?

### Güçlü yönler
- **Uydurma riski düşük:** Yanıtlar demo verisine ve bilgi tabanına dayanır,
  kaynak gösterir.
- **Kurulum derdi yok:** Anahtarsız da çalışır; sunum/ödev ortamında güvenli.
- **Gizlilik:** Anahtarlar sunucuda; tarayıcıya sızmaz.
- **Genişleyebilir:** Veri büyüyünce aynı arayüz korunarak vektör arama veya
  farklı LLM sağlayıcısı eklenebilir.
- **Gerçek MES senaryoları:** Duruş, fire, OEE, kalite, stok, geciken iş emri,
  bakım — hepsi asistana sorulabilir.
- **Otomasyon:** n8n ile alarm/e-posta/Telegram entegrasyonu için hazır köprü.

### Sınırlar / dürüst notlar
- Bu bir **prototiptir**; gerçek üretim veritabanına bağlı değildir.
- LLM'in cevabı **hukuki/mühendislik onayı** yerine geçmez; kritik kararlar
  insan kontrolünde olmalıdır.
- n8n akışlarının kendisi bu depoda değildir; n8n tarafında kurulur.
- Vektör arama, çok dilli embedding ve doküman yükleme (PDF/Word) yoktur.
- Rate limit ve zaman aşımı demo ölçeğindedir; üretimde ölçeklendirilmelidir.
- Gerçek müşteri verisiyle kullanılacaksa KVKK, erişim kontrolü ve kayıt
  saklama politikaları ayrıca tasarlanmalıdır.

### Neden bu üçü birlikte anlamlı?
- **RAG** doğru bilgiyi bulur.
- **LLM** bu bilgiyi anlaşılır dile çevirir.
- **n8n** ortaya çıkan olayı doğru kişiye/sisteme taşır.

Yani: *bul → anlat → harekete geçir.*

---

## 6. Sunumda sorulabilecek sorular

**RAG ile normal chatbot farkı ne?**
Normal chatbot yalnızca modelin ezberine güvenir. RAG önce kurumun verisinde
arama yapar, cevabı kaynakla destekler.

**LLM zorunlu mu?**
Hayır. Anahtar yoksa yerel RAG çalışır. LLM yalnızca cevabı daha akıcı yazmak
için isteğe bağlıdır.

**Veri gizliliği nasıl sağlanıyor?**
Anahtarlar ve webhook adresi sunucuda; tarayıcıya gitmiyor. Yalnızca sentetik
demo verisi kullanılıyor.

**n8n yerine doğrudan e-posta gönderemez miydik?**
Gönderilebilirdi; ancak n8n ile e-posta/Telegram/Slack/ERP gibi onlarca
entegrasyon kod yazmadan kurulabilir ve akış görsel olarak yönetilebilir.

**Maliyet?**
Yerel RAG ücretsizdir. LLM kullanılırsa sağlayıcıya göre token ücreti olur;
küçük model ve düşük `max_tokens` ile demo maliyeti çok düşüktür.

**Gerçek fabrikada nasıl genişler?**
- Veri kaynağı: MES veritabanı / ERP / PLC geçmişi
- Arama: pgvector veya Qdrant ile embedding tabanlı retrieval
- LLM: şirket içi (on-prem) model veya bulut
- n8n: bakım, kalite ve planlama ekiplerine otomatik bildirim

---

## 7. Hızlı kurulum özeti (isteğe bağlı)

```bash
# 1) Arayüz + API aynı servis (Render veya yerel)
# 2) Sunucu ortam değişkenleri:
AI_API_KEY=...            # LLM istiyorsanız
AI_MODEL=gpt-4o-mini
# AI_BASE_URL=...         # OpenAI dışı sağlayıcı için

N8N_WEBHOOK_URL=...       # Otomasyon istiyorsanız
# N8N_WEBHOOK_SECRET=...
```

Hiçbirini tanımlamazsanız uygulama **AI Asistan → Yerel RAG** olarak çalışır.
