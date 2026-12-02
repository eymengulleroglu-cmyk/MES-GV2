/**
 * MES-G Bilgi Tabanı (RAG kaynakları)
 * -----------------------------------
 * Yapay zeka asistanının "genel kültür" yerine yalnızca bu sentetik demo
 * verilerine ve aşağıdaki tanımlara dayanması için kullanılan kısa belgeler.
 * Gerçek müşteri, tedarikçi veya kişisel veri içermez.
 */

export interface KnowledgeDoc {
  id: string;
  title: string;
  text: string;
}

export const KNOWLEDGE: KnowledgeDoc[] = [
  {
    id: "kb-oee",
    title: "OEE nedir?",
    text:
      "OEE (Toplam Ekipman Etkinliği) = Kullanılabilirlik × Performans × Kalite. " +
      "Kullanılabilirlik planlanan süreye göre fiili çalışma, performans ideal hıza göre üretim, " +
      "kalite ise toplam üretime göre uygun ürün oranıdır. Dünya standardı yaklaşık %85 kabul edilir. " +
      "MES-G'de OEE modülü makine bazlı örnek değerler içerir.",
  },
  {
    id: "kb-durus",
    title: "Duruş nedir?",
    text:
      "Duruş, makinenin planlanan üretim süresinde çalışmamasıdır. Arıza, takım kırılması, " +
      "malzeme bekleme, ayar ve setup gibi nedenleri olabilir. Duruş süresi ve kök nedeni " +
      "kaydedilir; OEE kullanılabilirlik bileşenini doğrudan etkiler.",
  },
  {
    id: "kb-fire",
    title: "Fire ve hurda nedir?",
    text:
      "Fire, üretim sırasında ortaya çıkan ve kullanılamayan ürün miktarıdır. Ölçü dışı, " +
      "yüzey hatası, çapak, kaynak hatası gibi nedenlerle oluşur. Fire oranı kalite " +
      "performansını ve maliyeti etkiler; neden bazlı analiz iyileştirme için gereklidir.",
  },
  {
    id: "kb-andon",
    title: "Andon panosu nedir?",
    text:
      "Andon, üretim hattının anlık durumunu gösteren görsel yönetim panosudur. Makine " +
      "durumları (üretimde, boşta, duruşta), açık alarmlar ve günlük üretim adetleri " +
      "tek ekranda izlenir. MES-G Andon Panosu bu bilgileri canlı gösterir.",
  },
  {
    id: "kb-spc",
    title: "SPC nedir?",
    text:
      "SPC (İstatistiksel Proses Kontrolü), ölçüm değerlerinin kontrol limitleri içinde " +
      "kalıp kalmadığını izler. Ortalama, standart sapma ve kontrol grafikleri kullanılır. " +
      "Limit dışı noktalar proses sapması veya ölçüm hatası işaretidir.",
  },
  {
    id: "kb-is-emri",
    title: "İş emri durumları",
    text:
      "İş emri durumları: Planlandı (henüz başlamadı), Üretimde (makinede çalışıyor), " +
      "Tamamlandı (hedef adede ulaştı) ve İptal. Her iş emrinin ürünü, hedef adedi, " +
      "üretilen adedi, termini ve önceliği vardır.",
  },
  {
    id: "kb-izlenebilirlik",
    title: "Lot ve seri numarası izlenebilirliği",
    text:
      "Lot takibi, aynı partide üretilen ürünlerin hammadde, iş emri, makine ve kalite " +
      "ölçümleriyle ilişkilendirilmesidir. Seri numarası takibi tek tek ürünlerin " +
      "geçmişini izler. Geri çağırma ve müşteri şikayeti analizinde kullanılır.",
  },
  {
    id: "kb-bakim",
    title: "Bakım planları",
    text:
      "Bakım planları periyodik (ör. 15/30/90 gün) veya durum bazlı olabilir. Plansız " +
      "arıza duruşlarını azaltmak için makine bazlı bakım periyodu ve bakım türü " +
      "tanımlanır; yapılan bakımlar kayıt altına alınır.",
  },
  {
    id: "kb-rag",
    title: "RAG (Retrieval Augmented Generation) nedir?",
    text:
      "RAG, dil modelinin yanıt vermeden önce ilgili kayıtları veri kaynağından bulup " +
      "bağlam olarak modele vermesidir. Böylece model uydurmak yerine kurumun kendi " +
      "verisine dayanır ve kaynak gösterebilir. MES-G'de kaynaklar modül satırları, " +
      "iş emirleri, duruş/fire kayıtları ve bu bilgi tabanıdır.",
  },
  {
    id: "kb-llm",
    title: "LLM (Büyük Dil Modeli) nedir?",
    text:
      "LLM, büyük metin verisiyle eğitilmiş ve doğal dilde soru-cevap, özet ve metin " +
      "üretimi yapabilen modeldir. MES-G'de LLM isteğe bağlıdır: sunucuda API anahtarı " +
      "tanımlıysa yanıtları doğal dille üretir; tanımlı değilse uygulama yerel RAG ve " +
      "kural tabanlı özetle çalışmaya devam eder.",
  },
  {
    id: "kb-n8n",
    title: "n8n nedir?",
    text:
      "n8n, webhook, zamanlayıcı ve uygulama bağlantılarıyla iş akışlarını otomatikleştiren " +
      "açık kaynak otomasyon aracıdır. MES-G olaylarını (kritik alarm, geciken iş emri, " +
      "günlük rapor) n8n'e göndererek e-posta, Telegram, Slack veya ERP entegrasyonu " +
      "kurulabilir. Webhook adresi ve anahtarlar yalnızca sunucuda tutulur.",
  },
  {
    id: "kb-veri",
    title: "MES-G demo verisi ve ortak canlı veri",
    text:
      "MES-G sentetik demo verileriyle açılır; gerçek müşteri, çalışan veya üretim verisi " +
      "içermez. Veriler tarayıcıda saklanır. Sunucu tanımlıysa ortak canlı veri yaklaşık " +
      "3 saniyede eşitlenir. Yapay zeka yanıtları da yalnızca bu demo verilerine dayanır.",
  },
  {
    id: "kb-guvenlik",
    title: "Yapay zeka güvenliği ve gizlilik",
    text:
      "API anahtarları ve n8n webhook adresi asla tarayıcıya veya depoya konmaz; yalnızca " +
      "sunucu ortam değişkenlerinde tutulur. Asistana gerçek müşteri verisi, kişisel veri " +
      "veya gizli üretim bilgisi yazılmamalıdır. Yanıtlar kaynak gösterir; kaynakta olmayan " +
      "bilgi için 'demo verilerinde yok' denir.",
  },
];
