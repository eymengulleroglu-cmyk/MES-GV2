/**
 * MES-G Yapay Zeka Asistanı — RAG + isteğe bağlı LLM
 * --------------------------------------------------
 * 1) RETRIEVAL (RAG'in "R" harfi): demo verileri ve bilgi tabanı küçük
 *    belgelere bölünür; soruyla en ilgili kayıtlar BM25 benzeri puanlamayla
 *    bulunur. Türkçe karakterler sadeleştirilir ve eş anlamlılar genişletilir.
 * 2) GENERATION: sunucuda LLM anahtarı varsa bu kayıtlar bağlam olarak
 *    modele gönderilir. Anahtar yoksa uygulama yerel, kural tabanlı özet
 *    üretir; böylece internet/anahtar olmadan da çalışır.
 *
 * Gizli anahtar bu dosyada tutulmaz; LLM çağrısı sunucudaki /api/ai/chat
 * üzerinden yapılır.
 */

import { MODULES } from "./modules";
import { KNOWLEDGE } from "./aiKnowledge";
import { store } from "./store";
import { apiFetch, isApiMode } from "./api";
import { getUnackedAlarms } from "./alarms";
import type { ScrapRecord, WorkCenter } from "./types";

export interface AiSource {
  id: string;
  title: string;
  detail: string;
  module?: string;
  category?: string;
}

export type AiMode = "local" | "llm";

export interface AiAnswer {
  answer: string;
  sources: AiSource[];
  mode: AiMode;
  followUps: string[];
}

export interface AiStatus {
  llm: boolean;
  automation: boolean;
  model?: string | null;
}

export interface AiSnapshot {
  activeOrders: number;
  lateOrders: number;
  totalDowntimeMin: number;
  totalScrap: number;
  avgOee: number;
  openAlarms: number;
  knowledgeDocs: number;
}

interface Doc {
  source: AiSource;
  text: string;
}

interface LocalResult {
  text: string;
  sources: AiSource[];
  followUps?: string[];
}

const STOP_WORDS = new Set([
  "ve", "ile", "bir", "bu", "su", "şu", "icin", "için", "mi", "mı", "mu", "mü",
  "ne", "nedir", "hangi", "en", "cok", "çok", "az", "var", "yok", "olan", "olarak",
  "the", "and", "of", "in", "to", "a", "an", "is", "are", "what", "which",
]);

const nf = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

function fold(input: string): string {
  return input
    .replace(/[ıİşŞğĞüÜöÖçÇâîû]/g, (ch) => {
      const map: Record<string, string> = {
        ı: "i", İ: "i", ş: "s", Ş: "s", ğ: "g", Ğ: "g", ü: "u", Ü: "u",
        ö: "o", Ö: "o", ç: "c", Ç: "c", â: "a", î: "i", û: "u",
      };
      return map[ch] ?? ch;
    })
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Eş anlamlı grupları: kullanıcı "arıza" yazsa da "duruş" kayıtları bulunur.
const ALIASES: string[][] = [
  ["durus", "downtime", "ariza", "stop", "bekleme", "setup", "ayar"],
  ["fire", "hurda", "iskarta", "scrap", "ret", "hatali"],
  ["oee", "verimlilik", "verim", "performans", "etkinlik", "kullanilabilirlik"],
  ["stok", "hammadde", "depo", "kritik seviye", "minimum"],
  ["kalite", "spc", "olcum", "sapma", "limit", "kontrol"],
  ["bakim", "periyodik", "mtbf", "mttr", "kalibrasyon", "tpm"],
  ["siparis", "termin", "teslim", "gecikme", "late", "musteri"],
  ["uretim", "hedef", "adet", "tamamlanma", "vardiya"],
  ["alarm", "uyari", "kritik", "esik", "olay"],
  ["lot", "seri", "izlenebilirlik", "recall", "geri cagirma"],
  ["rag", "kaynak", "baglam", "arama"],
  ["llm", "model", "openai", "token"],
  ["n8n", "otomasyon", "webhook", "telegram", "slack", "eposta"],
];

const ALIAS_LOOKUP = new Map<string, string[]>();
for (const group of ALIASES) {
  const words = group.map(fold);
  for (const word of words) ALIAS_LOOKUP.set(word, words);
}

function tokens(input: string): string[] {
  const base = fold(input)
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  const out = new Set<string>();
  for (const term of base) {
    out.add(term);
    const group = ALIAS_LOOKUP.get(term);
    if (group) for (const g of group) out.add(g);
  }
  return [...out];
}

function readRows(key: string): Record<string, string | number>[] {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(`mesg-mod-v8-${key}`) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as Record<string, string | number>[];
    }
  } catch {
    /* bozuk kayıt: varsayılan demo satırlarına düş */
  }
  const cfg = MODULES[key];
  return (cfg?.rows ?? []) as Record<string, string | number>[];
}

function fmtDate(value: unknown): string {
  if (typeof value !== "string" || !value) return "—";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  return new Date(ms).toLocaleDateString("tr-TR");
}

function centerName(centers: WorkCenter[], id: string | null): string {
  if (!id) return "Makine atanmamış";
  const center = centers.find((c) => c.id === id);
  return center ? `${center.code} — ${center.name}` : id;
}

function minutesBetween(startIso: string, endIso: string | null): number {
  const start = Date.parse(startIso);
  const end = endIso ? Date.parse(endIso) : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.max(0, (end - start) / 60000);
}

function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

/* ---------- İstatistik yardımcıları ---------- */

interface DowntimeStats {
  total: number;
  open: number;
  byCenter: { id: string; minutes: number; count: number }[];
  byReason: { reason: string; minutes: number; count: number }[];
}

function downtimeStats(): DowntimeStats {
  const map = new Map<string, { minutes: number; count: number }>();
  const reasons = new Map<string, { minutes: number; count: number }>();
  let total = 0;
  let open = 0;

  for (const d of store.getDowntimes()) {
    const minutes = minutesBetween(d.startedAt, d.endedAt);
    if (!d.endedAt) open += 1;
    total += minutes;
    const cur = map.get(d.workCenterId) ?? { minutes: 0, count: 0 };
    cur.minutes += minutes;
    cur.count += 1;
    map.set(d.workCenterId, cur);
    const r = reasons.get(d.reason) ?? { minutes: 0, count: 0 };
    r.minutes += minutes;
    r.count += 1;
    reasons.set(d.reason, r);
  }

  return {
    total,
    open,
    byCenter: [...map.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.minutes - a.minutes),
    byReason: [...reasons.entries()]
      .map(([reason, v]) => ({ reason, ...v }))
      .sort((a, b) => b.minutes - a.minutes),
  };
}

interface ScrapStats {
  total: number;
  byCenter: { id: string; qty: number; count: number }[];
  byReason: { reason: string; qty: number; count: number }[];
}

function scrapStats(): ScrapStats {
  const byCenter = new Map<string, { qty: number; count: number }>();
  const byReason = new Map<string, { qty: number; count: number }>();
  let total = 0;

  for (const s of store.getScraps()) {
    total += s.qty;
    const c = byCenter.get(s.workCenterId) ?? { qty: 0, count: 0 };
    c.qty += s.qty;
    c.count += 1;
    byCenter.set(s.workCenterId, c);
    const r = byReason.get(s.reason) ?? { qty: 0, count: 0 };
    r.qty += s.qty;
    r.count += 1;
    byReason.set(s.reason, r);
  }

  return {
    total,
    byCenter: [...byCenter.entries()]
      .map(([id, v]) => ({ id, ...v }))
      .sort((a, b) => b.qty - a.qty),
    byReason: [...byReason.entries()]
      .map(([reason, v]) => ({ reason, ...v }))
      .sort((a, b) => b.qty - a.qty),
  };
}

interface OeeStats {
  avg: number;
  rows: Record<string, string | number>[];
  availability: number;
  performance: number;
  quality: number;
  weakest: string;
}

function oeeStats(): OeeStats {
  const rows = readRows("oee");
  const values = rows.map((r) => Number(r.oee)).filter((n) => Number.isFinite(n));
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const componentAvg = (key: string) => {
    const nums = rows.map((r) => Number(r[key])).filter((n) => Number.isFinite(n));
    return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
  };
  const availability = componentAvg("availability");
  const performance = componentAvg("performance");
  const quality = componentAvg("quality");
  const weakest =
    availability <= performance && availability <= quality
      ? "Kullanılabilirlik"
      : performance <= quality
        ? "Performans"
        : "Kalite";
  return { avg, rows, availability, performance, quality, weakest };
}

interface OrderStats {
  total: number;
  active: number;
  late: number;
  soon: number;
  completed: number;
  produced: number;
  target: number;
  lateList: ReturnType<typeof store.getWorkOrders>;
  soonList: ReturnType<typeof store.getWorkOrders>;
}

function orderStats(): OrderStats {
  const orders = store.getWorkOrders();
  const now = Date.now();
  const week = now + 7 * 24 * 60 * 60 * 1000;
  const activeOrders = orders.filter((o) => o.status !== "Tamamlandı" && o.status !== "İptal");
  const lateList = activeOrders
    .filter((o) => {
      const due = Date.parse(o.dueDate);
      return Number.isFinite(due) && due < now;
    })
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));
  const soonList = activeOrders
    .filter((o) => {
      const due = Date.parse(o.dueDate);
      return Number.isFinite(due) && due >= now && due <= week;
    })
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));

  return {
    total: orders.length,
    active: activeOrders.length,
    late: lateList.length,
    soon: soonList.length,
    completed: orders.filter((o) => o.status === "Tamamlandı").length,
    produced: orders.reduce((sum, o) => sum + o.producedQty, 0),
    target: orders.reduce((sum, o) => sum + o.targetQty, 0),
    lateList,
    soonList,
  };
}

/* ---------- Kaynaklar ---------- */

function moduleSources(): Doc[] {
  const docs: Doc[] = [];
  const skip = new Set(["denetim-kaydi", "kullanicilar", "yetkiler"]);
  for (const [key, cfg] of Object.entries(MODULES)) {
    if (skip.has(key)) continue;
    const rows = readRows(key);
    rows.forEach((row, index) => {
      const first = cfg.columns[0];
      const label = first ? String(row[first.key] ?? `#${index + 1}`) : `#${index + 1}`;
      const detail = cfg.columns
        .map((c) => `${c.label}: ${row[c.key] ?? "—"}`)
        .join(" • ");
      docs.push({
        source: {
          id: `mod-${key}-${index}`,
          title: `${cfg.title} · ${label}`,
          detail: detail.slice(0, 320),
          module: key,
          category: "Modül",
        },
        text: `${cfg.title} ${key} ${detail}`,
      });
    });
  }
  return docs;
}

function coreSources(): Doc[] {
  const docs: Doc[] = [];
  const centers = store.getWorkCenters();
  const orders = store.getWorkOrders();

  centers.forEach((c) => {
    docs.push({
      source: {
        id: `wc-${c.id}`,
        title: `İş Merkezi · ${c.code} ${c.name}`,
        detail: `Durum: ${c.status} • Kod: ${c.code}`,
        category: "Makine",
      },
      text: `iş merkezi makine ${c.code} ${c.name} durum ${c.status}`,
    });
  });

  orders.forEach((o) => {
    docs.push({
      source: {
        id: `wo-${o.id}`,
        title: `İş Emri · ${o.code}`,
        detail:
          `Ürün: ${o.productName} • Durum: ${o.status} • Hedef: ${nf.format(o.targetQty)} • ` +
          `Üretilen: ${nf.format(o.producedQty)} • Termin: ${fmtDate(o.dueDate)} • Öncelik: ${o.priority}`,
        category: "Üretim",
      },
      text:
        `iş emri sipariş üretim ${o.code} ${o.productName} ${o.productCode ?? ""} ` +
        `${o.status} ${o.priority} termin ${o.dueDate}`,
    });
  });

  store.getDowntimes().forEach((d) => {
    const minutes = minutesBetween(d.startedAt, d.endedAt);
    docs.push({
      source: {
        id: `dt-${d.id}`,
        title: `Duruş · ${d.reason}`,
        detail:
          `${centerName(centers, d.workCenterId)} • Süre: ${nf.format(minutes)} dk • ` +
          `Başlangıç: ${fmtDate(d.startedAt)}${d.endedAt ? "" : " • AÇIK"}`,
        category: "Duruş",
      },
      text: `duruş arıza ${d.reason} ${centerName(centers, d.workCenterId)} ${minutes} dakika`,
    });
  });

  store.getScraps().forEach((s) => {
    docs.push({
      source: {
        id: `sc-${s.id}`,
        title: `Fire · ${s.reason}`,
        detail: `${centerName(centers, s.workCenterId)} • Miktar: ${nf.format(s.qty)} • Tarih: ${fmtDate(s.createdAt)}`,
        category: "Fire",
      },
      text: `fire hurda ıskarta ${s.reason} ${centerName(centers, s.workCenterId)} ${s.qty}`,
    });
  });

  getUnackedAlarms().forEach((a) => {
    docs.push({
      source: {
        id: `alarm-${a.id}`,
        title: `Alarm · ${a.ruleName}`,
        detail: `${a.severity} • ${a.target} • ${a.text} • Değer: ${a.value}`,
        category: "Alarm",
      },
      text: `alarm uyarı ${a.ruleName} ${a.severity} ${a.target} ${a.text} ${a.value}`,
    });
  });

  return docs;
}

function knowledgeSources(): Doc[] {
  return KNOWLEDGE.map((k) => ({
    source: { id: k.id, title: k.title, detail: k.text.slice(0, 320), category: k.category },
    text: `${k.title} ${k.category} ${(k.keywords ?? []).join(" ")} ${k.text}`,
  }));
}

function corpus(): Doc[] {
  return [...moduleSources(), ...coreSources(), ...knowledgeSources()];
}

/** Soruyla en ilgili demo kayıtlarını döner (BM25 benzeri sıralama). */
export function retrieve(question: string, limit = 8): AiSource[] {
  const q = tokens(question);
  const docs = corpus();
  if (q.length === 0 || docs.length === 0) return [];

  const docTokens = docs.map((d) => tokens(d.text));
  const avgLen = docTokens.reduce((sum, t) => sum + t.length, 0) / Math.max(1, docTokens.length);
  const df = new Map<string, number>();
  for (const list of docTokens) {
    for (const term of new Set(list)) df.set(term, (df.get(term) ?? 0) + 1);
  }

  const k1 = 1.4;
  const b = 0.75;
  const scored = docs.map((doc, i) => {
    const list = docTokens[i];
    const tf = new Map<string, number>();
    for (const term of list) tf.set(term, (tf.get(term) ?? 0) + 1);
    let score = 0;
    for (const term of q) {
      const freq = tf.get(term);
      if (!freq) continue;
      const idf = Math.log(1 + (docs.length - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5));
      score += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * list.length) / Math.max(1, avgLen))));
    }
    // Başlık eşleşmesi ek puan: kullanıcı kayıt adını arıyorsa öne çıksın.
    const title = fold(doc.source.title);
    for (const term of q) if (title.includes(term)) score += 0.6;
    return { doc, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, limit)
    .map((s) => s.doc.source);
}

function knowledgeSource(id: string): AiSource | null {
  const k = KNOWLEDGE.find((x) => x.id === id);
  return k ? { id: k.id, title: k.title, detail: k.text.slice(0, 320), category: k.category } : null;
}

function sortSources(list: (AiSource | null)[]): AiSource[] {
  return list.filter((s): s is AiSource => Boolean(s));
}

/* ---------- Takip soruları ---------- */

const FOLLOW_UPS: Record<string, string[]> = {
  genel: [
    "En çok duruş hangi makinede?",
    "Gecikmiş iş emirleri var mı?",
    "OEE durumu nasıl?",
  ],
  durus: [
    "Duruş nedenleri neler?",
    "Hangi makineler şu an duruşta?",
    "Bakım planları neler?",
  ],
  fire: [
    "Fire oranı ne kadar?",
    "Kalite ölçümlerinde sorun var mı?",
    "SPC durumu nasıl?",
  ],
  oee: [
    "Hangi makinenin OEE'si en düşük?",
    "Fire nedenleri neler?",
    "Duruşlar OEE'yi nasıl etkiliyor?",
  ],
  stok: [
    "Kritik stok var mı?",
    "Stok hareketleri neler?",
    "Hangi iş emirleri üretimde?",
  ],
  kalite: [
    "SPC kartlarında sapma var mı?",
    "Fire nedenleri neler?",
    "Kalibrasyon planı var mı?",
  ],
  bakim: [
    "Hangi bakımlar 15 günde bir?",
    "Açık duruş var mı?",
    "Makine durumları nasıl?",
  ],
  siparis: [
    "Gecikmiş iş emirleri var mı?",
    "Önümüzdeki 7 günün terminleri neler?",
    "Üretim tamamlanma oranı ne?",
  ],
  uretim: [
    "Hangi iş emirleri üretimde?",
    "Gecikmiş iş emirleri var mı?",
    "Makine durumları nasıl?",
  ],
  alarm: [
    "Kritik alarmlar hangileri?",
    "Hangi makine duruşta?",
    "n8n otomasyonu ne yapar?",
  ],
  izlenebilirlik: [
    "LOT-261124-001 hangi iş emrinde?",
    "Seri no durumları neler?",
    "Kalite ölçümleriyle lot eşleşiyor mu?",
  ],
  yardim: [
    "Genel durum özeti ver",
    "En çok duruş hangi makinede?",
    "Bakım planları neler?",
  ],
};

function suggestFollowUps(key: keyof typeof FOLLOW_UPS): string[] {
  return [...(FOLLOW_UPS[key] ?? FOLLOW_UPS.genel)];
}

/* ---------- Yanıt üreticileri ---------- */

function summaryAnswer(): LocalResult {
  const centers = store.getWorkCenters();
  const orders = orderStats();
  const down = downtimeStats();
  const scraps = scrapStats();
  const oee = oeeStats();
  const alarms = getUnackedAlarms();
  const oeeLow = oee.rows
    .slice()
    .sort((a, b) => Number(a.oee) - Number(b.oee))
    .slice(0, 2);
  const statusCount = (status: string) => centers.filter((c) => c.status === status).length;

  const text =
    `Demo verilerinden genel durum:\n` +
    `• Makineler: ${statusCount("Üretimde")} üretimde, ${statusCount("Boşta")} boşta, ${statusCount("Duruşta")} duruşta.\n` +
    `• İş emirleri: ${orders.active} aktif, ${orders.late} gecikmiş, ${orders.completed} tamamlanmış.\n` +
    `• Üretim: ${nf.format(orders.produced)} / ${nf.format(orders.target)} adet (hedefin %${nf.format(pct(orders.produced, orders.target))}'i).\n` +
    `• Duruş: ${nf.format(down.total)} dk (${down.open} açık kayıt). En büyük kalem: ${down.byReason[0]?.reason ?? "—"}.\n` +
    `• Fire: ${nf.format(scraps.total)} adet; en sık neden: ${scraps.byReason[0]?.reason ?? "—"}.\n` +
    `• Ortalama OEE: %${nf.format(oee.avg)}; en düşük: ${oeeLow.map((r) => `${r.machine} %${nf.format(Number(r.oee))}`).join(", ") || "—"}.\n` +
    `• Açık alarm: ${alarms.length} adet.\n\n` +
    `Not: Tüm değerler sentetik demo verisinden hesaplanmıştır.`;

  return {
    text,
    sources: sortSources([
      oeeLow[0]
        ? { id: `oee-${oeeLow[0].machine}`, title: `OEE · ${oeeLow[0].machine}`, detail: `OEE %${oeeLow[0].oee}`, module: "oee", category: "OEE" }
        : null,
      down.byReason[0]
        ? { id: "dt-top", title: `Duruş · ${down.byReason[0].reason}`, detail: `${nf.format(down.byReason[0].minutes)} dk`, category: "Duruş" }
        : null,
      scraps.byReason[0]
        ? { id: "sc-top", title: `Fire · ${scraps.byReason[0].reason}`, detail: `${nf.format(scraps.byReason[0].qty)} adet`, category: "Fire" }
        : null,
      alarms[0]
        ? { id: `alarm-${alarms[0].id}`, title: `Alarm · ${alarms[0].ruleName}`, detail: `${alarms[0].severity} • ${alarms[0].target}`, category: "Alarm" }
        : null,
    ]),
    followUps: suggestFollowUps("genel"),
  };
}

function downtimeAnswer(): LocalResult {
  const centers = store.getWorkCenters();
  const stats = downtimeStats();
  if (stats.total === 0) {
    return { text: "Demo verilerinde duruş kaydı bulunmuyor.", sources: [], followUps: suggestFollowUps("durus") };
  }

  const topCenters = stats.byCenter.slice(0, 4);
  const topReasons = stats.byReason.slice(0, 3);
  const text =
    `Demo verilerindeki toplam duruş ${nf.format(stats.total)} dk (${stats.open} açık kayıt).\n` +
    `En çok duruş yaşayan makineler:\n` +
    topCenters.map((r, i) => `${i + 1}. ${centerName(centers, r.id)}: ${nf.format(r.minutes)} dk (%${nf.format(pct(r.minutes, stats.total))}) — ${r.count} kayıt`).join("\n") +
    `\n\nEn büyük duruş nedenleri:\n` +
    topReasons.map((r, i) => `${i + 1}. ${r.reason}: ${nf.format(r.minutes)} dk (%${nf.format(pct(r.minutes, stats.total))})`).join("\n") +
    `\n\nNot: Süreler duruş başlangıç/bitiş kayıtlarından hesaplanmıştır; sentetik demo verisidir.`;

  return {
    text,
    sources: sortSources([
      ...topCenters.slice(0, 3).map((r) => ({
        id: `dt-sum-${r.id}`,
        title: centerName(centers, r.id),
        detail: `${nf.format(r.minutes)} dk toplam duruş, ${r.count} kayıt`,
        category: "Makine",
      })),
      ...topReasons.slice(0, 2).map((r) => ({
        id: `dt-reason-${r.reason}`,
        title: `Duruş nedeni · ${r.reason}`,
        detail: `${nf.format(r.minutes)} dk, ${r.count} kayıt`,
        category: "Duruş",
      })),
    ]),
    followUps: suggestFollowUps("durus"),
  };
}

function scrapAnswer(): LocalResult {
  const centers = store.getWorkCenters();
  const scraps: ScrapRecord[] = store.getScraps();
  const stats = scrapStats();
  const orders = orderStats();

  if (scraps.length === 0) {
    return { text: "Demo verilerinde fire kaydı bulunmuyor.", sources: [], followUps: suggestFollowUps("fire") };
  }

  const rate = pct(stats.total, orders.produced);
  const text =
    `Demo verilerindeki toplam fire ${nf.format(stats.total)} adet; üretilen ${nf.format(orders.produced)} adete göre fire oranı %${nf.format(rate)}.\n` +
    `Makine bazında:\n${stats.byCenter.slice(0, 3).map((r, i) => `${i + 1}. ${centerName(centers, r.id)}: ${nf.format(r.qty)} adet (%${nf.format(pct(r.qty, stats.total))})`).join("\n")}\n` +
    `Neden bazında:\n${stats.byReason.slice(0, 4).map((r, i) => `${i + 1}. ${r.reason}: ${nf.format(r.qty)} adet (%${nf.format(pct(r.qty, stats.total))})`).join("\n")}\n\n` +
    `Öneri: Pareto'da ilk sıradaki neden için kök neden analizi yapın; ölçü sorunlarında takım/kalibrasyon, yüzey sorunlarında soğutma ve devir kontrol edilir.`;

  return {
    text,
    sources: sortSources([
      ...stats.byReason.slice(0, 3).map((r) => ({
        id: `sc-reason-${r.reason}`,
        title: `Fire nedeni · ${r.reason}`,
        detail: `${nf.format(r.qty)} adet (%${nf.format(pct(r.qty, stats.total))})`,
        category: "Fire",
      })),
      ...stats.byCenter.slice(0, 2).map((r) => ({
        id: `sc-center-${r.id}`,
        title: centerName(centers, r.id),
        detail: `${nf.format(r.qty)} adet fire`,
        category: "Makine",
      })),
    ]),
    followUps: suggestFollowUps("fire"),
  };
}

function oeeAnswer(): LocalResult {
  const stats = oeeStats();
  if (stats.rows.length === 0) {
    return { text: "OEE kaydı bulunmuyor.", sources: [], followUps: suggestFollowUps("oee") };
  }
  const lowest = stats.rows
    .slice()
    .sort((a, b) => Number(a.oee) - Number(b.oee))
    .slice(0, 3);

  const text =
    `Demo OEE ortalaması %${nf.format(stats.avg)}.\n` +
    `Bileşen ortalamaları: Kullanılabilirlik %${nf.format(stats.availability)}, Performans %${nf.format(stats.performance)}, Kalite %${nf.format(stats.quality)}.\n` +
    `En zayıf bileşen: ${stats.weakest}. İyileştirmede önce bu bileşene odaklanın.\n` +
    `En düşük OEE değerleri:\n${lowest.map((r, i) => `${i + 1}. ${r.machine}: %${nf.format(Number(r.oee))}`).join("\n")}\n\n` +
    `OEE = Kullanılabilirlik × Performans × Kalite. Değerler sentetik demodur.`;

  return {
    text,
    sources: sortSources(
      lowest.map((r) => ({
        id: `oee-${String(r.machine)}`,
        title: `OEE · ${String(r.machine)}`,
        detail: `OEE %${nf.format(Number(r.oee))} • Kullanılabilirlik %${r.availability} • Performans %${r.performance} • Kalite %${r.quality}`,
        module: "oee",
        category: "OEE",
      })),
    ),
    followUps: suggestFollowUps("oee"),
  };
}

function qualityAnswer(): LocalResult {
  const rows = readRows("kalite-olcumler");
  if (rows.length === 0) {
    return { text: "Kalite ölçüm kaydı bulunmuyor.", sources: [], followUps: suggestFollowUps("kalite") };
  }
  const counts = new Map<string, number>();
  for (const r of rows) {
    const result = String(r.result ?? "Belirtilmemiş");
    counts.set(result, (counts.get(result) ?? 0) + 1);
  }
  const ok = counts.get("Uygun") ?? 0;
  const parts = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`);
  const risky = rows.filter((r) => String(r.result ?? "").toLowerCase() !== "uygun");
  const lines = [
    `Demo kalite ölçümleri (${rows.length} kayıt): ${parts.join(" • ")}.`,
    `Uygunluk oranı: %${nf.format(pct(ok, rows.length))}.`,
  ];
  if (risky.length > 0) {
    lines.push("Uygun olmayan / şartlı kayıtlar:");
    risky.slice(0, 5).forEach((r) => lines.push(`• ${String(r.code)} — ${String(r.product)} (${String(r.result)}, ölçüm ${String(r.value)})`));
  } else {
    lines.push("Tüm ölçümler 'Uygun' görünüyor.");
  }

  return {
    text: lines.join("\n"),
    sources: sortSources(
      (risky.length > 0 ? risky : rows).slice(0, 5).map((r) => ({
        id: `q-${String(r.code)}`,
        title: `Kalite · ${String(r.code)}`,
        detail: `${String(r.product)} • ${String(r.characteristic)}: ${String(r.value)} • Sonuç: ${String(r.result)}`,
        module: "kalite-olcumler",
        category: "Kalite",
      })),
    ),
    followUps: suggestFollowUps("kalite"),
  };
}

function spcAnswer(): LocalResult {
  const rows = readRows("spc");
  if (rows.length === 0) {
    return { text: "SPC kartı bulunmuyor.", sources: [], followUps: suggestFollowUps("kalite") };
  }
  const out = rows.filter((r) => String(r.status) !== "Kontrol Altında");
  const text =
    `Demo SPC kartları: ${rows.length} parametre izleniyor; ${out.length} tanesi kontrol dışı.\n` +
    (out.length > 0
      ? out.map((r) => `• ${String(r.parameter)}: ${String(r.status)} (ortalama ${String(r.mean)}, limit ${String(r.lcl)}–${String(r.ucl)})`).join("\n")
      : "Tüm parametreler kontrol limitleri içinde görünüyor.") +
    `\n\nNot: Kontrol limitleri prosesin normal dalgalanmasını, spesifikasyon limitleri ürün şartını gösterir; ikisi karıştırılmamalıdır.`;

  return {
    text,
    sources: (out.length > 0 ? out : rows).slice(0, 5).map((r) => ({
      id: `spc-${String(r.parameter)}`,
      title: `SPC · ${String(r.parameter)}`,
      detail: `Ortalama ${String(r.mean)} • Limit ${String(r.lcl)}–${String(r.ucl)} • ${String(r.status)}`,
      module: "spc",
      category: "SPC",
    })),
    followUps: suggestFollowUps("kalite"),
  };
}

function orderAnswer(): LocalResult {
  const stats = orderStats();
  const lines: string[] = [];
  if (stats.lateList.length > 0) {
    lines.push(`Gecikmiş ${stats.lateList.length} iş emri var:`);
    stats.lateList.slice(0, 5).forEach((o) => lines.push(`• ${o.code} — ${o.productName} (termin ${fmtDate(o.dueDate)}, durum ${o.status})`));
  } else {
    lines.push("Gecikmiş iş emri görünmüyor.");
  }
  if (stats.soonList.length > 0) {
    lines.push(`\nÖnümüzdeki 7 gün içinde terminli ${stats.soonList.length} iş emri:`);
    stats.soonList.slice(0, 5).forEach((o) => lines.push(`• ${o.code} — ${o.productName} (termin ${fmtDate(o.dueDate)})`));
  }
  lines.push(`\nToplam ${stats.active} aktif iş emri var; ${stats.completed} tanesi tamamlanmış.`);

  const picked = [...stats.lateList.slice(0, 5), ...stats.soonList.slice(0, 5)];
  return {
    text: lines.join("\n"),
    sources: picked.map((o) => ({
      id: `wo-${o.id}`,
      title: `İş Emri · ${o.code}`,
      detail: `${o.productName} • ${o.status} • termin ${fmtDate(o.dueDate)}`,
      category: "Üretim",
    })),
    followUps: suggestFollowUps("siparis"),
  };
}

function productionAnswer(): LocalResult {
  const orders = store.getWorkOrders();
  const stats = orderStats();
  const active = orders
    .filter((o) => o.status === "Üretimde" || o.status === "Planlandı")
    .map((o) => ({ ...o, ratio: pct(o.producedQty, o.targetQty) }))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 6);
  const text =
    `Üretim durumu:\n` +
    `• Toplam üretilen: ${nf.format(stats.produced)} / ${nf.format(stats.target)} adet (hedefin %${nf.format(pct(stats.produced, stats.target))}'i).\n` +
    `• ${stats.active} aktif, ${stats.completed} tamamlanmış, ${stats.late} gecikmiş iş emri.\n` +
    `• En ileri aktif iş emirleri:\n` +
    active.map((o, i) => `${i + 1}. ${o.code} — ${o.productName}: ${nf.format(o.producedQty)}/${nf.format(o.targetQty)} (%${nf.format(o.ratio)})`).join("\n");

  return {
    text,
    sources: active.slice(0, 5).map((o) => ({
      id: `wo-${o.id}`,
      title: `İş Emri · ${o.code}`,
      detail: `${nf.format(o.producedQty)}/${nf.format(o.targetQty)} adet • %${nf.format(o.ratio)} • ${o.status}`,
      category: "Üretim",
    })),
    followUps: suggestFollowUps("uretim"),
  };
}

function stockAnswer(): LocalResult {
  const rows = readRows("hammadde").slice().sort((a, b) => Number(a.qty) - Number(b.qty));
  if (rows.length === 0) return { text: "Hammadde stok kaydı bulunmuyor.", sources: [], followUps: suggestFollowUps("stok") };
  const lowest = rows.slice(0, 5);
  const critical = rows.filter((r) => Number(r.qty) > 0 && Number(r.qty) < 200);
  const empty = rows.filter((r) => Number(r.qty) <= 0);
  const text =
    `Demo hammadde stoklarında en düşük seviyeler:\n` +
    lowest
      .map((r, i) => `${i + 1}. ${String(r.name ?? r.code)}: ${nf.format(Number(r.qty))} ${String(r.unit ?? "")} (${String(r.location ?? "—")})`)
      .join("\n") +
    `\n\nKritik seviye (200 altı): ${critical.length} kalem. Tükenen: ${empty.length} kalem.` +
    `\nNot: Demo verisinde minimum stok seviyesi tanımlı olmadığı için Alarm Kuralları'ndaki 200 eşiği kullanılmıştır.`;

  return {
    text,
    sources: lowest.map((r, i) => ({
      id: `stock-${String(r.code ?? i)}`,
      title: `Hammadde · ${String(r.name ?? r.code)}`,
      detail: `${nf.format(Number(r.qty))} ${String(r.unit ?? "")} • ${String(r.location ?? "—")}`,
      module: "hammadde",
      category: "Stok",
    })),
    followUps: suggestFollowUps("stok"),
  };
}

function workCenterAnswer(): LocalResult {
  const centers = store.getWorkCenters();
  if (centers.length === 0) return { text: "İş merkezi kaydı bulunmuyor.", sources: [], followUps: suggestFollowUps("genel") };
  const groups: Record<string, WorkCenter[]> = { Üretimde: [], Boşta: [], Duruşta: [] };
  for (const c of centers) (groups[c.status] ??= []).push(c);
  const line = (status: string) =>
    `${status} (${groups[status]?.length ?? 0}): ${(groups[status] ?? []).map((c) => `${c.code} ${c.name}`).join(", ") || "—"}`;
  const text =
    `Makine durumları:\n• ${line("Üretimde")}\n• ${line("Boşta")}\n• ${line("Duruşta")}\n\n` +
    `Toplam ${centers.length} iş merkezi izleniyor. Durumlar Andon panosunda canlı gösterilir.`;

  return {
    text,
    sources: centers.map((c) => ({
      id: `wc-${c.id}`,
      title: `${c.code} — ${c.name}`,
      detail: `Durum: ${c.status}`,
      category: "Makine",
    })),
    followUps: suggestFollowUps("durus"),
  };
}

function maintenanceAnswer(): LocalResult {
  const rows = readRows("bakim");
  if (rows.length === 0) return { text: "Bakım planı kaydı bulunmuyor.", sources: [], followUps: suggestFollowUps("bakim") };
  const byInterval = new Map<string, string[]>();
  for (const r of rows) {
    const key = String(r.interval ?? "Belirtilmemiş");
    const arr = byInterval.get(key) ?? [];
    arr.push(`${String(r.machine)} (${String(r.type)})`);
    byInterval.set(key, arr);
  }
  const text =
    `Demo bakım planlarında ${rows.length} kayıt var:\n` +
    [...byInterval.entries()].map(([interval, items]) => `• ${interval}: ${items.join(", ")}`).join("\n") +
    `\n\nNot: Demo verisinde son bakım tarihi alanı yoktur; bu nedenle "vadesi yaklaşan bakım" hesaplanamaz. Planlar periyot ve bakım türü düzeyindedir.`;

  return {
    text,
    sources: rows.slice(0, 6).map((r) => ({
      id: `bkm-${String(r.code)}`,
      title: `Bakım · ${String(r.code)}`,
      detail: `${String(r.machine)} • ${String(r.type)} • ${String(r.interval)}`,
      module: "bakim",
      category: "Bakım",
    })),
    followUps: suggestFollowUps("bakim"),
  };
}

function traceabilityAnswer(question: string): LocalResult {
  const lots = readRows("lot-takibi");
  const serials = readRows("seri-no");
  const q = fold(question);
  const lotMatch = lots.filter((r) => q.includes(fold(String(r.lot))));
  const serialMatch = serials.filter((r) => q.includes(fold(String(r.serial))));

  if (lotMatch.length > 0 || serialMatch.length > 0) {
    const lines: string[] = [];
    for (const r of lotMatch) {
      lines.push(
        `Lot ${String(r.lot)}: ${String(r.product)} • İş emri ${String(r.workOrder)} • ${nf.format(Number(r.qty))} adet • Durum: ${String(r.status)} • Tarih: ${fmtDate(r.date)}`,
      );
    }
    for (const r of serialMatch) {
      lines.push(`Seri no ${String(r.serial)}: ${String(r.product)} • İş emri ${String(r.workOrder)} • Durum: ${String(r.status)}`);
    }
    lines.push("\nİzlenebilirlik Sorgu ekranında lot/seri no ile hammadde → makine → kalite → müşteri zinciri görülebilir.");
    return {
      text: lines.join("\n"),
      sources: [
        ...lotMatch.map((r) => ({
          id: `lot-${String(r.lot)}`,
          title: `Lot · ${String(r.lot)}`,
          detail: `${String(r.product)} • ${String(r.workOrder)} • ${String(r.status)}`,
          module: "lot-takibi",
          category: "İzlenebilirlik",
        })),
        ...serialMatch.map((r) => ({
          id: `sn-${String(r.serial)}`,
          title: `Seri No · ${String(r.serial)}`,
          detail: `${String(r.product)} • ${String(r.workOrder)} • ${String(r.status)}`,
          module: "seri-no",
          category: "İzlenebilirlik",
        })),
      ],
      followUps: suggestFollowUps("izlenebilirlik"),
    };
  }

  const lotStatus = new Map<string, number>();
  for (const r of lots) lotStatus.set(String(r.status), (lotStatus.get(String(r.status)) ?? 0) + 1);
  const snStatus = new Map<string, number>();
  for (const r of serials) snStatus.set(String(r.status), (snStatus.get(String(r.status)) ?? 0) + 1);
  const fmt = (m: Map<string, number>) => [...m.entries()].map(([k, v]) => `${k}: ${v}`).join(" • ") || "—";

  return {
    text:
      `Demo izlenebilirlik kayıtları:\n` +
      `• Lot Takibi: ${lots.length} kayıt (${fmt(lotStatus)}).\n` +
      `• Seri No Takibi: ${serials.length} kayıt (${fmt(snStatus)}).\n\n` +
      `Belirli bir kaydı sormak için lot/seri numarasını yazın (ör. LOT-261124-001 veya SN-FLN-000001).`,
    sources: [
      ...lots.slice(0, 3).map((r) => ({
        id: `lot-${String(r.lot)}`,
        title: `Lot · ${String(r.lot)}`,
        detail: `${String(r.product)} • ${String(r.status)}`,
        module: "lot-takibi",
        category: "İzlenebilirlik",
      })),
      ...serials.slice(0, 2).map((r) => ({
        id: `sn-${String(r.serial)}`,
        title: `Seri No · ${String(r.serial)}`,
        detail: `${String(r.product)} • ${String(r.status)}`,
        module: "seri-no",
        category: "İzlenebilirlik",
      })),
    ],
    followUps: suggestFollowUps("izlenebilirlik"),
  };
}

function alarmAnswer(): LocalResult {
  const alarms = getUnackedAlarms();
  if (alarms.length === 0) {
    return { text: "Onay bekleyen alarm yok. Alarm Kuralları modülündeki eşikler izlenmeye devam ediyor.", sources: [], followUps: suggestFollowUps("alarm") };
  }
  const critical = alarms.filter((a) => a.severity === "Kritik");
  const text =
    `Onay bekleyen ${alarms.length} alarm var (${critical.length} kritik):\n` +
    alarms.slice(0, 8).map((a, i) => `${i + 1}. [${a.severity}] ${a.ruleName} — ${a.text} (${a.value})`).join("\n") +
    `\n\nAlarmları Olay & Alarm Merkezi'nden onaylayabilirsiniz. Kritik alarmlar n8n bağlıysa otomatik bildirime gönderilebilir.`;

  return {
    text,
    sources: alarms.slice(0, 6).map((a) => ({
      id: `alarm-${a.id}`,
      title: `Alarm · ${a.ruleName}`,
      detail: `${a.severity} • ${a.target} • ${a.value}`,
      module: "alarm-kurallari",
      category: "Alarm",
    })),
    followUps: suggestFollowUps("alarm"),
  };
}

function helpAnswer(): LocalResult {
  const text =
    `Şunları sorabilirsiniz:\n` +
    `• Üretim: "Genel durum özeti", "Gecikmiş iş emirleri var mı?", "Üretim tamamlanma oranı ne?"\n` +
    `• Makine: "En çok duruş hangi makinede?", "Makine durumları nasıl?", "Bakım planları neler?"\n` +
    `• Kalite: "Fire nedenleri neler?", "Kalite ölçümlerinde sorun var mı?", "SPC durumu nasıl?"\n` +
    `• Stok: "Kritik stok var mı?", "Hammadde stokları yeterli mi?"\n` +
    `• İzlenebilirlik: "LOT-261124-001 hangi iş emrinde?", "Seri no durumları neler?"\n` +
    `• Yapay zeka: "RAG nedir?", "LLM nedir?", "n8n ne yapar?"\n\n` +
    `Yanıtlar demo verilerine dayanır ve kaynak gösterir.`;

  return {
    text,
    sources: sortSources([
      knowledgeSource("kb-rag"),
      knowledgeSource("kb-llm"),
      knowledgeSource("kb-n8n"),
      knowledgeSource("kb-kpi"),
    ]),
    followUps: suggestFollowUps("yardim"),
  };
}

/** LLM yokken çalışan yerel RAG yanıtı. */
export function localAnswer(question: string): AiAnswer {
  const q = fold(question);
  const has = (...words: string[]) => words.some((w) => q.includes(fold(w)));

  let result: LocalResult | null = null;

  if (has("neler sorabilirim", "yardım", "yardim", "yetenek", "örnek soru", "ornek soru")) {
    result = helpAnswer();
  } else if (has("genel durum", "özet", "ozet", "nasıl gidiyor", "nasil gidiyor", "kpi", "panorama", "durum nedir")) {
    result = summaryAnswer();
  } else if (has("alarm", "uyarı", "uyari", "kritik durum", "eşik", "esik")) {
    result = alarmAnswer();
  } else if (has("bakım", "bakim", "periyodik", "mtbf", "mttr", "kalibrasyon", "tpm")) {
    result = maintenanceAnswer();
  } else if (has("spc", "kontrol kartı", "kontrol karti", "kontrol limiti", "proses")) {
    result = spcAnswer();
  } else if (has("lot", "seri", "izlenebilirlik", "geri çağırma", "geri cagirma", "recall")) {
    result = traceabilityAnswer(question);
  } else if (has("stok", "hammadde", "depo", "kritik seviye")) {
    result = stockAnswer();
  } else if (has("oee", "verimlilik", "verim", "performans", "etkinlik")) {
    result = oeeAnswer();
  } else if (has("kalite", "ölçüm", "olcum", "sapma", "uygunluk", "hata")) {
    result = qualityAnswer();
  } else if (has("fire", "hurda", "ıskarta", "iskarta", "scrap", "ret")) {
    result = scrapAnswer();
  } else {
    const asksDowntime = has("duruş", "durus", "arıza", "ariza", "downtime", "stop");
    const asksCenterState =
      has("makine", "iş merkezi", "is merkezi", "workcenter") &&
      has("boşta", "bosta", "üretimde", "uretimde", "duruşta", "durusta", "durum", "hangi makine");
    if (asksCenterState && !has("en çok", "en cok", "toplam", "neden", "süre", "sure", "dakika")) {
      result = workCenterAnswer();
    } else if (asksDowntime) {
      result = downtimeAnswer();
    } else if (has("gecik", "termin", "teslim", "late", "overdue", "sipariş", "siparis")) {
      result = orderAnswer();
    } else if (has("üretim", "uretim", "hedef", "adet", "tamamlan", "vardiya")) {
      result = productionAnswer();
    }
  }

  const sources = result?.sources?.length ? result.sources : retrieve(question, 8);
  const followUps = result?.followUps?.length ? result.followUps : suggestFollowUps("genel");
  const text = result
    ? result.text
    : sources.length > 0
      ? `Sorunuzla en ilgili demo kayıtları:\n${sources
          .slice(0, 5)
          .map((s, i) => `${i + 1}. ${s.title} — ${s.detail}`)
          .join("\n")}\n\nDaha net yanıt için "genel durum", "duruş", "fire", "stok", "OEE", "bakım", "SPC", "gecikmiş iş emri" veya "lot" gibi bir konu belirtebilirsiniz.`
      : "Bu bilgi demo verilerinde bulunamadı. \"Neler sorabilirim?\" yazarak örnek soruları görebilirsiniz.";

  return { answer: text, sources, mode: "local", followUps };
}

/* ---------- Durum / özet ---------- */

/** Sunucudaki LLM ve n8n otomasyon durumunu döner. */
export async function getAiStatus(): Promise<AiStatus> {
  if (!isApiMode()) return { llm: false, automation: false };
  try {
    const res = await apiFetch("/api/ai/status");
    return {
      llm: Boolean(res?.llm),
      automation: Boolean(res?.automation),
      model: typeof res?.model === "string" ? res.model : null,
    };
  } catch {
    return { llm: false, automation: false };
  }
}

/** Sayfa üstündeki canlı özet kartları için demo verisi. */
export function getAiSnapshot(): AiSnapshot {
  const orders = orderStats();
  const down = downtimeStats();
  const scraps = scrapStats();
  const oee = oeeStats();
  return {
    activeOrders: orders.active,
    lateOrders: orders.late,
    totalDowntimeMin: Math.round(down.total),
    totalScrap: scraps.total,
    avgOee: Math.round(oee.avg * 10) / 10,
    openAlarms: getUnackedAlarms().length,
    knowledgeDocs: KNOWLEDGE.length,
  };
}

/**
 * Soruyu yanıtlar. Sunucuda LLM varsa kaynaklar ve son konuşma geçmişi
 * bağlam olarak gönderilir; yoksa yerel RAG yanıtı döner.
 */
export async function askAi(
  question: string,
  history: { role: "user" | "assistant"; text: string }[] = [],
): Promise<AiAnswer> {
  const trimmed = question.trim();
  if (!trimmed) return { answer: "Bir soru yazın.", sources: [], mode: "local", followUps: suggestFollowUps("genel") };

  const sources = retrieve(trimmed, 8);

  if (isApiMode()) {
    try {
      const res = await apiFetch("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          question: trimmed,
          context: sources.map((s) => ({ title: s.title, detail: s.detail })),
          history: history.slice(-6).map((h) => ({ role: h.role, text: h.text.slice(0, 1200) })),
        }),
      });
      if (typeof res?.answer === "string" && res.answer.trim()) {
        return {
          answer: res.answer.trim(),
          sources,
          mode: "llm",
          followUps: suggestFollowUps("genel"),
        };
      }
    } catch {
      // LLM tanımlı değil veya sunucuya ulaşılamadı: yerel moda düş.
    }
  }

  return localAnswer(trimmed);
}

export interface AutomationResult {
  ok: boolean;
  message: string;
}

/** n8n webhook'una olay gönderir (sunucu üzerinden; webhook adresi gizli kalır). */
export async function sendAutomation(event: string, payload: Record<string, unknown>): Promise<AutomationResult> {
  if (!isApiMode()) {
    return { ok: false, message: "Otomasyon için sunucu bağlantısı gerekir (tek servis veya API modu)." };
  }
  try {
    await apiFetch("/api/automation/notify", {
      method: "POST",
      body: JSON.stringify({ event, payload }),
    });
    return { ok: true, message: "n8n'e gönderildi." };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : "n8n'e gönderilemedi.",
    };
  }
}
