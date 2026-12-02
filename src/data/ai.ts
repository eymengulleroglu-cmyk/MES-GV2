/**
 * MES-G Yapay Zeka Asistanı — RAG + isteğe bağlı LLM
 * --------------------------------------------------
 * 1) RETRIEVAL (RAG'in "R" harfi): demo verileri ve bilgi tabanı küçük
 *    belgelere bölünür; soruyla en ilgili kayıtlar BM25 benzeri puanlamayla
 *    bulunur.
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
import type { ScrapRecord, WorkCenter, WorkOrder } from "./types";

export interface AiSource {
  id: string;
  title: string;
  detail: string;
  module?: string;
}

export type AiMode = "local" | "llm";

export interface AiAnswer {
  answer: string;
  sources: AiSource[];
  mode: AiMode;
}

export interface AiStatus {
  llm: boolean;
  automation: boolean;
  model?: string | null;
}

interface Doc {
  source: AiSource;
  text: string;
}

interface LocalResult {
  text: string;
  sources: AiSource[];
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

function tokens(input: string): string[] {
  return fold(input)
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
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

function moduleSources(): Doc[] {
  const docs: Doc[] = [];
  for (const [key, cfg] of Object.entries(MODULES)) {
    if (key === "denetim-kaydi") continue;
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
        },
        text: `${cfg.title} ${detail}`,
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
      },
      text:
        `iş emri sipariş üretim ${o.code} ${o.productName} ${o.productCode ?? ""} ` +
        `${o.status} ${o.priority} termin ${o.dueDate}`,
    });
  });

  store.getDowntimes().forEach((d) => {
    const start = Date.parse(d.startedAt);
    const end = d.endedAt ? Date.parse(d.endedAt) : Date.now();
    const minutes = Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, (end - start) / 60000) : 0;
    docs.push({
      source: {
        id: `dt-${d.id}`,
        title: `Duruş · ${d.reason}`,
        detail:
          `${centerName(centers, d.workCenterId)} • Süre: ${nf.format(minutes)} dk • ` +
          `Başlangıç: ${fmtDate(d.startedAt)}`,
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
      },
      text: `fire hurda ıskarta ${s.reason} ${centerName(centers, s.workCenterId)} ${s.qty}`,
    });
  });

  return docs;
}

function knowledgeSources(): Doc[] {
  return KNOWLEDGE.map((k) => ({
    source: { id: k.id, title: k.title, detail: k.text.slice(0, 320), module: "bilgi" },
    text: `${k.title} ${k.text}`,
  }));
}

function corpus(): Doc[] {
  return [...moduleSources(), ...coreSources(), ...knowledgeSources()];
}

/** Soruyla en ilgili demo kayıtlarını döner (BM25 benzeri sıralama). */
export function retrieve(question: string, limit = 6): AiSource[] {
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

function downtimeAnswer(): LocalResult {
  const centers = store.getWorkCenters();
  const map = new Map<string, { minutes: number; count: number }>();
  let total = 0;

  for (const d of store.getDowntimes()) {
    const start = Date.parse(d.startedAt);
    const end = d.endedAt ? Date.parse(d.endedAt) : Date.now();
    const minutes = Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, (end - start) / 60000) : 0;
    total += minutes;
    const cur = map.get(d.workCenterId) ?? { minutes: 0, count: 0 };
    cur.minutes += minutes;
    cur.count += 1;
    map.set(d.workCenterId, cur);
  }

  const rows = [...map.entries()]
    .map(([id, v]) => ({ id, ...v }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 4);

  if (rows.length === 0) {
    return { text: "Demo verilerinde duruş kaydı bulunmuyor.", sources: [] };
  }

  const lines = rows.map((r, i) => `${i + 1}. ${centerName(centers, r.id)}: ${nf.format(r.minutes)} dk (${r.count} kayıt)`);
  return {
    text:
      `Demo verilerindeki toplam duruş ${nf.format(total)} dk.\n` +
      `En çok duruş yaşayan makineler:\n${lines.join("\n")}\n\n` +
      "Not: Süreler duruş başlangıç/bitiş kayıtlarından hesaplanmıştır; sentetik demo verisidir.",
    sources: rows.map((r) => ({
      id: `dt-sum-${r.id}`,
      title: centerName(centers, r.id),
      detail: `${nf.format(r.minutes)} dk toplam duruş, ${r.count} kayıt`,
    })),
  };
}

function scrapAnswer(): LocalResult {
  const centers = store.getWorkCenters();
  const scrap: ScrapRecord[] = store.getScraps();
  const byCenter = new Map<string, number>();
  const byReason = new Map<string, number>();
  let total = 0;

  for (const s of scrap) {
    total += s.qty;
    byCenter.set(s.workCenterId, (byCenter.get(s.workCenterId) ?? 0) + s.qty);
    byReason.set(s.reason, (byReason.get(s.reason) ?? 0) + s.qty);
  }

  if (scrap.length === 0) return { text: "Demo verilerinde fire kaydı bulunmuyor.", sources: [] };

  const centersSorted = [...byCenter.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const reasonsSorted = [...byReason.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

  return {
    text:
      `Demo verilerindeki toplam fire ${nf.format(total)} adet.\n` +
      `Makine bazında:\n${centersSorted.map(([id, qty], i) => `${i + 1}. ${centerName(centers, id)}: ${nf.format(qty)} adet`).join("\n")}\n` +
      `Neden bazında:\n${reasonsSorted.map(([reason, qty], i) => `${i + 1}. ${reason}: ${nf.format(qty)} adet`).join("\n")}`,
    sources: reasonsSorted.map(([reason, qty]) => ({
      id: `sc-sum-${reason}`,
      title: `Fire nedeni · ${reason}`,
      detail: `${nf.format(qty)} adet`,
    })),
  };
}

function orderAnswer(): LocalResult {
  const orders = store.getWorkOrders();
  const now = Date.now();
  const week = now + 7 * 24 * 60 * 60 * 1000;
  const active = orders.filter((o) => o.status !== "Tamamlandı" && o.status !== "İptal");
  const late = active
    .filter((o) => {
      const due = Date.parse(o.dueDate);
      return Number.isFinite(due) && due < now;
    })
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));
  const soon = active
    .filter((o) => {
      const due = Date.parse(o.dueDate);
      return Number.isFinite(due) && due >= now && due <= week;
    })
    .sort((a, b) => Date.parse(a.dueDate) - Date.parse(b.dueDate));

  const lines: string[] = [];
  if (late.length > 0) {
    lines.push(`Gecikmiş ${late.length} iş emri var:`);
    late.slice(0, 5).forEach((o) => lines.push(`• ${o.code} — ${o.productName} (termin ${fmtDate(o.dueDate)}, durum ${o.status})`));
  } else {
    lines.push("Gecikmiş iş emri görünmüyor.");
  }
  if (soon.length > 0) {
    lines.push(`\nÖnümüzdeki 7 gün içinde terminli ${soon.length} iş emri:`);
    soon.slice(0, 5).forEach((o) => lines.push(`• ${o.code} — ${o.productName} (termin ${fmtDate(o.dueDate)})`));
  }

  const picked: WorkOrder[] = [...late.slice(0, 5), ...soon.slice(0, 5)];
  return {
    text: lines.join("\n"),
    sources: picked.map((o) => ({
      id: `wo-${o.id}`,
      title: `İş Emri · ${o.code}`,
      detail: `${o.productName} • ${o.status} • termin ${fmtDate(o.dueDate)}`,
    })),
  };
}

function stockAnswer(): LocalResult {
  const rows = readRows("hammadde").slice().sort((a, b) => Number(a.qty) - Number(b.qty));
  if (rows.length === 0) return { text: "Hammadde stok kaydı bulunmuyor.", sources: [] };
  const lowest = rows.slice(0, 5);
  return {
    text:
      "Demo hammadde stoklarında en düşük seviyeler:\n" +
      lowest
        .map((r, i) => `${i + 1}. ${String(r.name ?? r.code)}: ${nf.format(Number(r.qty))} ${String(r.unit ?? "")} (${String(r.location ?? "—")})`)
        .join("\n") +
      "\n\nNot: Demo verisinde minimum stok seviyesi tanımlı olmadığı için bu liste yalnızca en düşük miktarları gösterir.",
    sources: lowest.map((r, i) => ({
      id: `stock-${String(r.code ?? i)}`,
      title: `Hammadde · ${String(r.name ?? r.code)}`,
      detail: `${nf.format(Number(r.qty))} ${String(r.unit ?? "")} • ${String(r.location ?? "—")}`,
      module: "hammadde",
    })),
  };
}

function oeeAnswer(): LocalResult {
  const rows = readRows("oee");
  if (rows.length === 0) return { text: "OEE kaydı bulunmuyor.", sources: [] };
  const values = rows.map((r) => Number(r.oee)).filter((n) => Number.isFinite(n));
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const lowest = rows
    .slice()
    .sort((a, b) => Number(a.oee) - Number(b.oee))
    .slice(0, 3);
  return {
    text:
      `Demo OEE ortalaması %${nf.format(avg)}.\n` +
      `En düşük OEE değerleri:\n${lowest.map((r, i) => `${i + 1}. ${String(r.machine)}: %${nf.format(Number(r.oee))}`).join("\n")}\n\n` +
      "OEE = Kullanılabilirlik × Performans × Kalite. Değerler sentetik demodur.",
    sources: lowest.map((r) => ({
      id: `oee-${String(r.machine)}`,
      title: `OEE · ${String(r.machine)}`,
      detail: `OEE %${nf.format(Number(r.oee))} • Kullanılabilirlik %${r.availability} • Performans %${r.performance} • Kalite %${r.quality}`,
      module: "oee",
    })),
  };
}

function qualityAnswer(): LocalResult {
  const rows = readRows("kalite-olcumler");
  if (rows.length === 0) return { text: "Kalite ölçüm kaydı bulunmuyor.", sources: [] };
  const counts = new Map<string, number>();
  for (const r of rows) {
    const result = String(r.result ?? "Belirtilmemiş");
    counts.set(result, (counts.get(result) ?? 0) + 1);
  }
  const parts = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`);
  const risky = rows.filter((r) => String(r.result ?? "").toLowerCase() !== "uygun");
  const lines = [`Demo kalite ölçümleri (${rows.length} kayıt): ${parts.join(" • ")}.`];
  if (risky.length > 0) {
    lines.push("Uygun olmayan / şartlı kayıtlar:");
    risky.slice(0, 5).forEach((r) => lines.push(`• ${String(r.code)} — ${String(r.product)} (${String(r.result)}, ölçüm ${String(r.value)})`));
  } else {
    lines.push("Tüm ölçümler 'Uygun' görünüyor.");
  }
  return {
    text: lines.join("\n"),
    sources: (risky.length > 0 ? risky : rows).slice(0, 5).map((r) => ({
      id: `q-${String(r.code)}`,
      title: `Kalite · ${String(r.code)}`,
      detail: `${String(r.product)} • ${String(r.characteristic)}: ${String(r.value)} • Sonuç: ${String(r.result)}`,
      module: "kalite-olcumler",
    })),
  };
}

/** LLM yokken çalışan yerel RAG yanıtı. */
export function localAnswer(question: string): AiAnswer {
  const q = fold(question);
  const has = (...words: string[]) => words.some((w) => q.includes(fold(w)));

  let result: LocalResult | null = null;
  if (has("duruş", "durus", "arıza", "ariza", "downtime")) result = downtimeAnswer();
  else if (has("fire", "hurda", "ıskarta", "iskarta", "scrap")) result = scrapAnswer();
  else if (has("gecik", "termin", "teslim", "late", "overdue")) result = orderAnswer();
  else if (has("stok", "hammadde", "depo", "kritik seviye")) result = stockAnswer();
  else if (has("oee", "verimlilik", "performans", "etkinlik")) result = oeeAnswer();
  else if (has("kalite", "spc", "ölçüm", "olcum", "sapma", "hata")) result = qualityAnswer();
  else if (has("sipariş", "siparis", "iş emri", "is emri", "müşteri", "musteri")) result = orderAnswer();

  const sources = result?.sources?.length ? result.sources : retrieve(question, 6);
  const text = result
    ? result.text
    : sources.length > 0
      ? `Sorunuzla en ilgili demo kayıtları:\n${sources
          .slice(0, 5)
          .map((s, i) => `${i + 1}. ${s.title} — ${s.detail}`)
          .join("\n")}\n\nDaha net yanıt için "duruş", "fire", "stok", "OEE", "gecikmiş iş emri" gibi bir konu belirtebilirsiniz.`
      : "Bu bilgi demo verilerinde bulunamadı. Duruş, fire, stok, OEE, kalite veya iş emri terminleri hakkında sorabilirsiniz.";

  return { answer: text, sources, mode: "local" };
}

/** Sunucudaki LLM durumunu ve n8n otomasyon durumunu döner. */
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

/**
 * Soruyu yanıtlar. Sunucuda LLM varsa kaynaklar bağlam olarak gönderilir;
 * yoksa yerel RAG yanıtı döner.
 */
export async function askAi(question: string): Promise<AiAnswer> {
  const trimmed = question.trim();
  if (!trimmed) return { answer: "Bir soru yazın.", sources: [], mode: "local" };

  const sources = retrieve(trimmed, 8);

  if (isApiMode()) {
    try {
      const res = await apiFetch("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({
          question: trimmed,
          context: sources.map((s) => ({ title: s.title, detail: s.detail })),
        }),
      });
      if (typeof res?.answer === "string" && res.answer.trim()) {
        return { answer: res.answer.trim(), sources, mode: "llm" };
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
