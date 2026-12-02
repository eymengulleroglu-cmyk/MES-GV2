/**
 * MES-G Bilgi Tabanı (RAG kaynakları)
 * -----------------------------------
 * Yapay zeka asistanının "genel kültür" yerine yalnızca bu sentetik demo
 * verilerine ve aşağıdaki tanımlara dayanması için kullanılan kısa belgeler.
 * Gerçek müşteri, tedarikçi veya kişisel veri içermez.
 *
 * `category` alanı arayüzde kaynak rozetlerini gruplamak için,
 * `keywords` alanı ise eş anlamlı aramayı güçlendirmek için kullanılır.
 */

export interface KnowledgeDoc {
  id: string;
  title: string;
  category: string;
  text: string;
  keywords?: string[];
}

export const KNOWLEDGE: KnowledgeDoc[] = [
  {
    id: "kb-oee",
    title: "OEE nedir?",
    category: "Temel",
    keywords: ["oee", "toplam ekipman etkinliği", "verimlilik", "etkinlik"],
    text:
      "OEE (Toplam Ekipman Etkinliği) = Kullanılabilirlik × Performans × Kalite. " +
      "Kullanılabilirlik planlanan süreye göre fiili çalışma, performans ideal hıza göre üretim, " +
      "kalite ise toplam üretime göre uygun ürün oranıdır. Dünya standardı yaklaşık %85 kabul edilir. " +
      "MES-G'de OEE modülü makine bazlı örnek değerler içerir.",
  },
  {
    id: "kb-oee-bilesen",
    title: "OEE bileşenleri nasıl yorumlanır?",
    category: "Temel",
    keywords: ["kullanılabilirlik", "performans", "kalite oranı", "darboğaz"],
    text:
      "Kullanılabilirlik düşükse duruş, arıza ve setup süreleri; performans düşükse yavaş çalışma, " +
      "mikro duruş ve ideal hız sapması; kalite düşükse fire, hurda ve yeniden işleme öne çıkar. " +
      "İyileştirmede önce en düşük bileşene bakılır; OEE tek başına neden söylemez, bileşenler ayırır.",
  },
  {
    id: "kb-verimlilik",
    title: "Verimlilik ve kapasite",
    category: "Temel",
    keywords: ["verim", "kapasite", "üretkenlik", "hedef"],
    text:
      "Verimlilik, üretilen uygun ürünün harcanan kaynağa oranıdır. Kapasite ise belirli sürede " +
      "üretilebilecek en yüksek miktardır. MES-G'de iş emri hedefi, üretilen adet ve termin tarihi " +
      "birlikte izlenir; hedefe ulaşma oranı ve gecikme riski panolarda gösterilir.",
  },
  {
    id: "kb-durus",
    title: "Duruş nedir?",
    category: "Makine",
    keywords: ["duruş", "downtime", "arıza", "stop", "bekleme"],
    text:
      "Duruş, makinenin planlanan üretim süresinde çalışmamasıdır. Arıza, takım kırılması, " +
      "malzeme bekleme, ayar ve setup gibi nedenleri olabilir. Duruş süresi ve kök nedeni " +
      "kaydedilir; OEE kullanılabilirlik bileşenini doğrudan etkiler.",
  },
  {
    id: "kb-durus-turleri",
    title: "Duruş türleri ve Pareto",
    category: "Makine",
    keywords: ["planlı duruş", "plansız duruş", "setup", "mikro duruş", "pareto"],
    text:
      "Duruşlar planlı (bakım, vardiya değişimi, setup) ve plansız (arıza, malzeme bekleme) olarak ayrılır. " +
      "Pareto analizi, duruş sürelerini nedene göre büyükten küçüğe sıralar; ilk %20 nedenin " +
      "sürenin yaklaşık %80'ini oluşturup oluşturmadığına bakılır. Önce en büyük kalem iyileştirilir.",
  },
  {
    id: "kb-fire",
    title: "Fire ve hurda nedir?",
    category: "Kalite",
    keywords: ["fire", "hurda", "ıskarta", "scrap", "ret", "hatalı ürün"],
    text:
      "Fire, üretim sırasında ortaya çıkan ve kullanılamayan ürün miktarıdır. Ölçü dışı, " +
      "yüzey hatası, çapak, kaynak hatası gibi nedenlerle oluşur. Fire oranı kalite " +
      "performansını ve maliyeti etkiler; neden bazlı analiz iyileştirme için gereklidir.",
  },
  {
    id: "kb-fire-neden",
    title: "Fire nedenleri nasıl azaltılır?",
    category: "Kalite",
    keywords: ["ölçü dışı", "yüzey hatası", "çapak", "kök neden", "fire oranı"],
    text:
      "Fire azaltmada önce neden bazlı Pareto çıkarılır. Ölçü dışı için takım aşınması, ısı ve " +
      "kalibrasyon; yüzey hatası için soğutma ve devir; çapak için takım geometrisi ve ilerleme " +
      "kontrol edilir. Kalite ölçümleri ve SPC kartları bu kontrollerin kanıtıdır.",
  },
  {
    id: "kb-andon",
    title: "Andon panosu nedir?",
    category: "Üretim",
    keywords: ["andon", "pano", "canlı izleme", "makine durumu"],
    text:
      "Andon, üretim hattının anlık durumunu gösteren görsel yönetim panosudur. Makine " +
      "durumları (üretimde, boşta, duruşta), açık alarmlar ve günlük üretim adetleri " +
      "tek ekranda izlenir. MES-G Andon Panosu bu bilgileri canlı gösterir.",
  },
  {
    id: "kb-spc",
    title: "SPC nedir?",
    category: "Kalite",
    keywords: ["spc", "istatistiksel proses kontrolü", "kontrol kartı", "proses"],
    text:
      "SPC (İstatistiksel Proses Kontrolü), ölçüm değerlerinin kontrol limitleri içinde " +
      "kalıp kalmadığını izler. Ortalama, standart sapma ve kontrol grafikleri kullanılır. " +
      "Limit dışı noktalar proses sapması veya ölçüm hatası işaretidir.",
  },
  {
    id: "kb-kontrol-limiti",
    title: "Kontrol limitleri ve proses yeterliliği",
    category: "Kalite",
    keywords: ["ucl", "lcl", "üst limit", "alt limit", "cp", "cpk", "sapma"],
    text:
      "Üst kontrol limiti (UCL) ve alt kontrol limiti (LCL), prosesin normal dalgalanma aralığıdır. " +
      "Ölçüm bu aralığın dışına çıkarsa proses sapması araştırılır. Spesifikasyon limiti ile " +
      "kontrol limiti aynı şey değildir; spesifikasyon müşteri/ürün şartıdır. Cp ve Cpk prosesin " +
      "spesifikasyona ne kadar sığdığını gösterir.",
  },
  {
    id: "kb-pareto",
    title: "Pareto analizi nedir?",
    category: "Temel",
    keywords: ["pareto", "80/20", "neden analizi", "kümülatif"],
    text:
      "Pareto, sorunları etki büyüklüğüne göre sıralar. Amaç, az sayıda nedenin sonucun büyük " +
      "kısmını oluşturduğunu görmektir. MES-G Kayıp Analizi ekranında duruş ve fire için " +
      "Pareto ve kümülatif %80 çizgisi bulunur.",
  },
  {
    id: "kb-kok-neden",
    title: "Kök neden analizi (5 Neden)",
    category: "Temel",
    keywords: ["kök neden", "5 neden", "why why", "balık kılçığı"],
    text:
      "Kök neden analizi, görünen hatanın arkasındaki asıl nedeni bulmaya çalışır. 5 Neden " +
      "yönteminde 'neden?' sorusu art arda sorulur; balık kılçığı diyagramında insan, makine, " +
      "malzeme, yöntem, ölçüm ve çevre başlıkları incelenir. Duruş ve fire kayıtlarında neden " +
      "alanının doğru doldurulması bu analizin temelidir.",
  },
  {
    id: "kb-smed",
    title: "SMED ve setup süresi",
    category: "Makine",
    keywords: ["smed", "setup", "ayar", "kalıp değişimi", "hazırlık"],
    text:
      "SMED, ürün/model değişiminde hazırlık (setup) süresini azaltma yöntemidir. İç ve dış " +
      "hazırlıklar ayrılır; makine dururken yapılan işler mümkünse makine çalışırken yapılır. " +
      "Kısa setup, küçük partiler ve daha esnek planlama sağlar; duruş süresini doğrudan düşürür.",
  },
  {
    id: "kb-tpm",
    title: "TPM (Toplam Verimli Bakım)",
    category: "Makine",
    keywords: ["tpm", "verimli bakım", "özerk bakım", "planlı bakım"],
    text:
      "TPM, operatörün günlük kontrol ve temizlikle bakıma katıldığı, planlı bakımın " +
      "yaygınlaştırıldığı yaklaşımdır. Amaç arıza kaynaklı duruşları ve plansız müdahaleleri " +
      "azaltmaktır. MES-G Bakım Planları modülü periyodik bakım kayıtlarını tutar.",
  },
  {
    id: "kb-mtbf",
    title: "MTBF ve MTTR nedir?",
    category: "Makine",
    keywords: ["mtbf", "mttr", "ortalama arıza aralığı", "onarım süresi"],
    text:
      "MTBF (Ortalama Arıza Aralığı), iki arıza arasındaki ortalama çalışma süresidir; büyük " +
      "olması iyidir. MTTR (Ortalama Onarım Süresi), arızanın giderilmesi için geçen ortalama " +
      "süredir; küçük olması iyidir. MES-G demo verisinde bu metrikler için ayrı alan yoktur; " +
      "duruş kayıtlarından yaklaşık olarak türetilebilir.",
  },
  {
    id: "kb-is-emri",
    title: "İş emri durumları",
    category: "Üretim",
    keywords: ["iş emri", "planlandı", "üretimde", "tamamlandı", "iptal"],
    text:
      "İş emri durumları: Planlandı (henüz başlamadı), Üretimde (makinede çalışıyor), " +
      "Tamamlandı (hedef adede ulaştı) ve İptal. Her iş emrinin ürünü, hedef adedi, " +
      "üretilen adedi, termini ve önceliği vardır.",
  },
  {
    id: "kb-oncelik",
    title: "İş emri öncelikleri",
    category: "Üretim",
    keywords: ["öncelik", "düşük", "normal", "yüksek", "acil", "kritik"],
    text:
      "İş emri öncelikleri Düşük, Normal, Yüksek, Acil ve Kritik olarak sıralanır. Öncelik; " +
      "termin yakınlığı, müşteri önemi ve hat riskine göre verilir. Planlama ekranı öncelik ve " +
      "termin riskini birlikte gösterir.",
  },
  {
    id: "kb-termin",
    title: "Termin ve gecikme",
    category: "Üretim",
    keywords: ["termin", "teslim", "gecikme", "late", "due date", "geciken iş emri"],
    text:
      "Termin, iş emrinin tamamlanması gereken tarihtir. Bugünün tarihi terminin geçtiyse iş emri " +
      "gecikmiş sayılır. Kalan adet ve üretim hızına göre bitiş tahmini yapılır. MES-G'de gecikmiş " +
      "ve önümüzdeki 7 gün içinde terminli iş emirleri ayrı listelenir.",
  },
  {
    id: "kb-uretim-girisi",
    title: "Üretim girişi ve üretim takibi",
    category: "Üretim",
    keywords: ["üretim girişi", "üretim takibi", "adet", "operatör", "vardiya"],
    text:
      "Üretim girişi, operatörün gerçekleşen üretim adedini ve varsa fireyi kaydettiği adımdır. " +
      "Üretim takibi bu kayıtları iş emri ve makine bazında toplar. MES-G'de üretilen adet hedefi " +
      "aşamaz; hedefe ulaşınca iş emri Tamamlandı olur.",
  },
  {
    id: "kb-izlenebilirlik",
    title: "Lot ve seri numarası izlenebilirliği",
    category: "İzlenebilirlik",
    keywords: ["lot", "seri no", "izlenebilirlik", "geri çağırma", "recall"],
    text:
      "Lot takibi, aynı partide üretilen ürünlerin hammadde, iş emri, makine ve kalite " +
      "ölçümleriyle ilişkilendirilmesidir. Seri numarası takibi tek tek ürünlerin " +
      "geçmişini izler. Geri çağırma ve müşteri şikayeti analizinde kullanılır.",
  },
  {
    id: "kb-lot-seri",
    title: "Lot ve seri no örnekleri",
    category: "İzlenebilirlik",
    keywords: ["lot-", "sn-", "lot no", "seri numarası"],
    text:
      "Demo lot numaraları LOT-261124-001 gibi, seri numaraları SN-FLN-000001 gibi görünür. " +
      "Lot kaydı ürün, iş emri, miktar, durum ve tarih taşır. Seri no kaydı ürün, iş emri ve " +
      "durum taşır. İzlenebilirlik Sorgu ekranında lot/seri no ile ileri-geri izleme yapılır.",
  },
  {
    id: "kb-bakim",
    title: "Bakım planları",
    category: "Makine",
    keywords: ["bakım", "periyodik bakım", "bakım planı", "kalibrasyon"],
    text:
      "Bakım planları periyodik (ör. 15/30/90 gün) veya durum bazlı olabilir. Plansız " +
      "arıza duruşlarını azaltmak için makine bazlı bakım periyodu ve bakım türü " +
      "tanımlanır; yapılan bakımlar kayıt altına alınır.",
  },
  {
    id: "kb-kalibrasyon",
    title: "Kalibrasyon ve ölçüm güvenilirliği",
    category: "Kalite",
    keywords: ["kalibrasyon", "ölçüm cihazı", "doğruluk", "kalite kontrol"],
    text:
      "Kalibrasyon, ölçüm cihazının bilinen bir referansa göre doğruluğunun kontrol edilmesidir. " +
      "Kalibre edilmemiş cihazla yapılan ölçüm, uygun görünse bile güvenilir değildir. " +
      "MES-G Bakım Planları içinde kalite istasyonu için kalibrasyon kontrolü tanımlıdır.",
  },
  {
    id: "kb-hammadde",
    title: "Hammadde stok yönetimi",
    category: "Stok",
    keywords: ["hammadde", "stok", "minimum", "maksimum", "kritik seviye", "depo"],
    text:
      "Hammadde stoğu; stok kodu, ad, miktar, birim ve depo ile izlenir. Minimum ve maksimum " +
      "seviye tanımlanarak kritik stok uyarısı üretilir. MES-G demo verisinde minimum seviye " +
      "alanı yoktur; Alarm Kuralları'ndaki 200 eşiği kritik stok için kullanılır.",
  },
  {
    id: "kb-stok-hareket",
    title: "Stok hareketleri",
    category: "Stok",
    keywords: ["stok hareketi", "giriş", "çıkış", "rezervasyon", "düzeltme", "lot"],
    text:
      "Stok hareketleri giriş, çıkış, rezervasyon ve düzeltme tiplerindedir. Her hareket; stok " +
      "kodu, miktar, birim, depo, lot ve referans bilgisi taşır. Böylece bir malzemenin hangi " +
      "iş emri veya lot için kullanıldığı izlenebilir.",
  },
  {
    id: "kb-vardiya",
    title: "Vardiya planı",
    category: "Üretim",
    keywords: ["vardiya", "shift", "gece", "gündüz", "devir"],
    text:
      "Vardiya planı üretim ekibinin hangi saat aralığında çalıştığını tanımlar. MES-G'de üç " +
      "vardiya tanımlıdır; gece yarısını aşan aralıklar da desteklenir. Andon ve Planlama " +
      "ekranları aktif vardiyayı otomatik gösterir.",
  },
  {
    id: "kb-alarm",
    title: "Alarm kuralları ve eşikler",
    category: "Otomasyon",
    keywords: ["alarm", "uyarı", "eşik", "kritik", "olay"],
    text:
      "Alarm kuralları; düşük OEE, kritik hammadde, uzun açık duruş, SPC uyarısı, vadesi geçmiş " +
      "sipariş ve yüksek fire oranı gibi eşikleri izler. Eşik aşılırsa Olay & Alarm Merkezi'nde " +
      "kayıt oluşur. Kritik alarmlar n8n üzerinden e-posta/Telegram'a gönderilebilir.",
  },
  {
    id: "kb-kpi",
    title: "MES KPI sözlüğü",
    category: "Temel",
    keywords: ["kpi", "gösterge", "metrik", "hedef", "performans"],
    text:
      "Temel MES göstergeleri: OEE, kullanılabilirlik, performans, kalite oranı, fire oranı, " +
      "duruş süresi, hedefe ulaşma, zamanında teslim, ortalama onarım süresi ve stok devir hızı. " +
      "Her gösterge tek başına değil, birlikte yorumlanmalıdır.",
  },
  {
    id: "kb-rag",
    title: "RAG (Retrieval Augmented Generation) nedir?",
    category: "Yapay Zeka",
    keywords: ["rag", "retrieval", "kaynak", "bağlam", "arama"],
    text:
      "RAG, dil modelinin yanıt vermeden önce ilgili kayıtları veri kaynağından bulup " +
      "bağlam olarak modele vermesidir. Böylece model uydurmak yerine kurumun kendi " +
      "verisine dayanır ve kaynak gösterebilir. MES-G'de kaynaklar modül satırları, " +
      "iş emirleri, duruş/fire kayıtları ve bu bilgi tabanıdır.",
  },
  {
    id: "kb-llm",
    title: "LLM (Büyük Dil Modeli) nedir?",
    category: "Yapay Zeka",
    keywords: ["llm", "model", "openai", "dil modeli", "token"],
    text:
      "LLM, büyük metin verisiyle eğitilmiş ve doğal dilde soru-cevap, özet ve metin " +
      "üretimi yapabilen modeldir. MES-G'de LLM isteğe bağlıdır: sunucuda API anahtarı " +
      "tanımlıysa yanıtları doğal dille üretir; tanımlı değilse uygulama yerel RAG ve " +
      "kural tabanlı özetle çalışmaya devam eder.",
  },
  {
    id: "kb-n8n",
    title: "n8n nedir?",
    category: "Yapay Zeka",
    keywords: ["n8n", "otomasyon", "webhook", "telegram", "slack", "e-posta", "erp"],
    text:
      "n8n, webhook, zamanlayıcı ve uygulama bağlantılarıyla iş akışlarını otomatikleştiren " +
      "açık kaynak otomasyon aracıdır. MES-G olaylarını (kritik alarm, geciken iş emri, " +
      "günlük rapor) n8n'e göndererek e-posta, Telegram, Slack veya ERP entegrasyonu " +
      "kurulabilir. Webhook adresi ve anahtarlar yalnızca sunucuda tutulur.",
  },
  {
    id: "kb-veri",
    title: "MES-G demo verisi ve ortak canlı veri",
    category: "Güvenlik",
    keywords: ["demo veri", "ortak canlı veri", "senkron", "tarayıcı", "sunucu"],
    text:
      "MES-G sentetik demo verileriyle açılır; gerçek müşteri, çalışan veya üretim verisi " +
      "içermez. Veriler tarayıcıda saklanır. Sunucu tanımlıysa ortak canlı veri yaklaşık " +
      "3 saniyede eşitlenir. Yapay zeka yanıtları da yalnızca bu demo verilerine dayanır.",
  },
  {
    id: "kb-guvenlik",
    title: "Yapay zeka güvenliği ve gizlilik",
    category: "Güvenlik",
    keywords: ["güvenlik", "gizlilik", "api anahtarı", "kvkk", "kişisel veri"],
    text:
      "API anahtarları ve n8n webhook adresi asla tarayıcıya veya depoya konmaz; yalnızca " +
      "sunucu ortam değişkenlerinde tutulur. Asistana gerçek müşteri verisi, kişisel veri " +
      "veya gizli üretim bilgisi yazılmamalıdır. Yanıtlar kaynak gösterir; kaynakta olmayan " +
      "bilgi için 'demo verilerinde yok' denir.",
  },
  {
    id: "kb-sinirlar",
    title: "Yapay zeka asistanının sınırları",
    category: "Güvenlik",
    keywords: ["sınır", "doğruluk", "halüsinasyon", "onay", "karar"],
    text:
      "Asistan bir prototiptir ve yalnızca demo verilerini okur. Yanıtlar mühendislik veya " +
      "hukuki onay yerine geçmez; kritik üretim kararları insan kontrolünde olmalıdır. " +
      "Veri büyüdükçe vektör arama ve gerçek MES veritabanı bağlantısı gerekir. LLM yoksa " +
      "cevaplar kural tabanlı özetlerdir.",
  },
];
