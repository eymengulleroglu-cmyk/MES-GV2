import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Copy,
  Database,
  Eraser,
  Gauge,
  Loader2,
  PackageX,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
  Workflow,
} from "lucide-react";
import {
  askAi,
  getAiSnapshot,
  getAiStatus,
  sendAutomation,
  type AiMode,
  type AiSnapshot,
  type AiSource,
  type AiStatus,
} from "../data/ai";
import { subscribeSim } from "../data/simulation";

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  sources?: AiSource[];
  mode?: AiMode;
  followUps?: string[];
  error?: boolean;
}

interface ExampleGroup {
  category: string;
  questions: string[];
}

const EXAMPLE_GROUPS: ExampleGroup[] = [
  {
    category: "Genel",
    questions: [
      "Genel durum özeti ver",
      "Neler sorabilirim?",
      "En çok duruş hangi makinede?",
    ],
  },
  {
    category: "Üretim",
    questions: [
      "Gecikmiş iş emirleri var mı?",
      "Üretim tamamlanma oranı ne?",
      "Hangi iş emirleri üretimde?",
    ],
  },
  {
    category: "Makine",
    questions: [
      "Makine durumları nasıl?",
      "OEE durumu nasıl?",
      "Bakım planları neler?",
      "Açık duruş var mı?",
    ],
  },
  {
    category: "Kalite",
    questions: [
      "Fire nedenleri neler?",
      "Kalite ölçümlerinde sorun var mı?",
      "SPC durumunda sapma var mı?",
    ],
  },
  {
    category: "Stok",
    questions: [
      "Hammadde stokları yeterli mi?",
      "Kritik stok var mı?",
      "Stok hareketleri neler?",
    ],
  },
  {
    category: "İzlenebilirlik",
    questions: [
      "LOT-261124-001 hangi iş emrinde?",
      "Seri no durumları neler?",
    ],
  },
  {
    category: "Yapay Zeka",
    questions: [
      "RAG nedir?",
      "LLM nedir?",
      "n8n ne yapar?",
    ],
  },
];

const CATEGORIES = ["Tümü", ...EXAMPLE_GROUPS.map((g) => g.category)];

const GREETING =
  "Merhaba! Ben MES-G asistanıyım. Demo verilerinizdeki iş emirleri, duruşlar, fire, stok, OEE, kalite ve " +
  "izlenebilirlik kayıtlarını arayıp kaynak göstererek yanıtlarım. Takip soruları sorabilir, yanıtları " +
  "kopyalayabilir ve kaynaklardan ilgili modüle geçebilirsiniz.";

const SNAPSHOT_CARDS: {
  key: keyof AiSnapshot;
  label: string;
  suffix?: string;
  icon: typeof Activity;
  alert?: boolean;
}[] = [
  { key: "activeOrders", label: "Aktif iş emri", icon: Activity },
  { key: "lateOrders", label: "Gecikmiş", icon: AlertTriangle, alert: true },
  { key: "totalDowntimeMin", label: "Duruş", suffix: "dk", icon: Timer },
  { key: "totalScrap", label: "Fire", suffix: "adet", icon: PackageX, alert: true },
  { key: "avgOee", label: "Ort. OEE", suffix: "%", icon: Gauge },
  { key: "openAlarms", label: "Açık alarm", icon: AlertTriangle, alert: true },
  { key: "knowledgeDocs", label: "Bilgi tabanı", suffix: "belge", icon: BookOpen },
];

function snapshotValue(snapshot: AiSnapshot, key: keyof AiSnapshot): string {
  const value = snapshot[key];
  return new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 }).format(value);
}

export default function AiAsistan() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 0, role: "assistant", text: GREETING, mode: "local" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AiStatus>({ llm: false, automation: false });
  const [snapshot, setSnapshot] = useState<AiSnapshot>(() => getAiSnapshot());
  const [category, setCategory] = useState("Tümü");
  const [automationBusy, setAutomationBusy] = useState(false);
  const [automationNote, setAutomationNote] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const nextId = useRef(1);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    getAiStatus().then((s) => {
      if (alive) setStatus(s);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Demo verisi simülasyonla değiştikçe özet kartları tazelenir.
  useEffect(() => subscribeSim(() => setSnapshot(getAiSnapshot())), []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, busy]);

  const examples =
    category === "Tümü"
      ? EXAMPLE_GROUPS.flatMap((g) => g.questions)
      : (EXAMPLE_GROUPS.find((g) => g.category === category)?.questions ?? []);

  const ask = async (raw?: string) => {
    const question = (raw ?? input).trim();
    if (!question || busy) return;

    const history = messages
      .slice(1)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setInput("");
    setMessages((prev) => [...prev, { id: nextId.current++, role: "user", text: question }]);
    setBusy(true);

    try {
      const result = await askAi(question, history);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          role: "assistant",
          text: result.answer,
          sources: result.sources,
          mode: result.mode,
          followUps: result.followUps.filter((f) => f !== question),
        },
      ]);
      setSnapshot(getAiSnapshot());
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          role: "assistant",
          text: "Yanıt üretilemedi. Yerel demo verileriyle tekrar deneyin.",
          error: true,
          mode: "local",
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const copyAnswer = async (message: ChatMessage) => {
    const writeWithFallback = () => {
      const area = document.createElement("textarea");
      area.value = message.text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    };

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message.text);
        setCopiedId(message.id);
        return;
      }
    } catch {
      // Pano izni yoksa aşağıdaki sessiz kopyalamaya düşülür.
    }
    setCopiedId(writeWithFallback() ? message.id : null);
  };

  const clearChat = () => {
    setMessages([{ id: 0, role: "assistant", text: GREETING, mode: "local" }]);
    nextId.current = 1;
    setCopiedId(null);
  };

  const testAutomation = async () => {
    setAutomationBusy(true);
    setAutomationNote("");
    const result = await sendAutomation("test", {
      message: "MES-G bağlantı testi",
      at: new Date().toISOString(),
    });
    setAutomationNote(result.message);
    setAutomationBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Sparkles size={22} style={{ color: "var(--accent)" }} /> AI Asistan
          </h1>
          <p className="text-muted text-sm">
            RAG ile demo verilerinizden kaynak bulur; LLM bağlıysa doğal dilde özetler, değilse yerel modda çalışır.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span
            className="px-2 py-1 rounded-full font-semibold"
            style={{
              backgroundColor: `color-mix(in srgb, ${status.llm ? "var(--success)" : "var(--warning)"} 16%, transparent)`,
              color: status.llm ? "var(--success)" : "var(--warning)",
            }}
          >
            {status.llm ? `LLM bağlı${status.model ? ` · ${status.model}` : ""}` : "Yerel RAG"}
          </span>
          <span
            className="px-2 py-1 rounded-full font-semibold"
            style={{
              backgroundColor: `color-mix(in srgb, ${status.automation ? "var(--success)" : "var(--text-muted)"} 16%, transparent)`,
              color: status.automation ? "var(--success)" : "var(--text-muted)",
            }}
          >
            {status.automation ? "n8n bağlı" : "n8n yapılandırılmadı"}
          </span>
          <span
            className="px-2 py-1 rounded-full font-semibold"
            style={{ backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)", color: "var(--accent)" }}
          >
            {snapshot.knowledgeDocs} bilgi belgesi
          </span>
          <span
            className="px-2 py-1 rounded-full font-semibold"
            style={{ backgroundColor: "color-mix(in srgb, var(--accent) 14%, transparent)", color: "var(--accent)" }}
          >
            Demo verisi
          </span>
        </div>
      </div>

      <section aria-label="Canlı özet" className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2">
        {SNAPSHOT_CARDS.map((card) => {
          const Icon = card.icon;
          const active = card.alert && Number(snapshot[card.key]) > 0;
          return (
            <div key={card.key} className="card p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-muted">
                <Icon size={13} style={{ color: active ? "var(--danger)" : "var(--accent)" }} />
                {card.label}
              </div>
              <div className="text-lg font-bold mt-0.5" style={{ color: active ? "var(--danger)" : undefined }}>
                {snapshotValue(snapshot, card.key)}
                {card.suffix && <span className="text-xs font-normal text-muted ml-1">{card.suffix}</span>}
              </div>
            </div>
          );
        })}
      </section>

      <div className="grid lg:grid-cols-[1fr_310px] gap-4 items-start">
        <section className="card flex flex-col min-h-[520px]" aria-label="Yapay zeka sohbeti">
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b" style={{ borderColor: "var(--border)" }}>
            <span className="text-xs text-muted flex items-center gap-1.5">
              <Bot size={14} /> Sohbet · {messages.filter((m) => m.role === "user").length} soru
            </span>
            <button
              type="button"
              className="btn-ghost !px-2 !py-1 text-xs"
              onClick={clearChat}
              disabled={busy || messages.length <= 1}
              aria-label="Sohbeti temizle"
            >
              <Eraser size={14} /> Sohbeti temizle
            </button>
          </div>

          <div className="flex-1 p-4 space-y-3 overflow-auto max-h-[54vh]" aria-live="polite">
            {messages.map((m) => (
              <article
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className="rounded-xl px-3 py-2 max-w-[92%] text-sm"
                  style={
                    m.role === "user"
                      ? { backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }
                      : {
                          backgroundColor: m.error ? "color-mix(in srgb, var(--danger) 10%, var(--surface-2))" : "var(--surface-2)",
                          border: "1px solid var(--border)",
                        }
                  }
                >
                  {m.role === "assistant" && (
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
                      <Bot size={13} />
                      {m.mode === "llm" ? "LLM yanıtı" : "Yerel RAG yanıtı"}
                      <button
                        type="button"
                        className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:opacity-80"
                        style={{ color: "var(--accent)" }}
                        onClick={() => void copyAnswer(m)}
                        aria-label="Yanıtı kopyala"
                      >
                        {copiedId === m.id ? <CheckCircle2 size={13} /> : <Copy size={13} />}
                        {copiedId === m.id ? "Kopyalandı" : "Kopyala"}
                      </button>
                    </div>
                  )}
                  <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>

                  {m.sources && m.sources.length > 0 && (
                    <details className="mt-2 text-xs" open={m.sources.length <= 3}>
                      <summary className="cursor-pointer" style={{ color: "var(--accent)" }}>
                        Kaynaklar ({m.sources.length})
                      </summary>
                      <ul className="mt-1.5 space-y-1">
                        {m.sources.map((s) => (
                          <li key={s.id} className="leading-snug">
                            {s.module ? (
                              <Link
                                to={`/modul/${s.module}`}
                                className="font-semibold inline-flex items-center gap-0.5 hover:underline"
                                style={{ color: "var(--accent)" }}
                              >
                                {s.title}
                                <ArrowUpRight size={11} />
                              </Link>
                            ) : (
                              <span className="font-semibold">{s.title}</span>
                            )}
                            <span className="text-muted"> — {s.detail}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}

                  {m.role === "assistant" && m.followUps && m.followUps.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="text-[11px] text-muted self-center">Takip:</span>
                      {m.followUps.map((q) => (
                        <button
                          key={q}
                          type="button"
                          className="btn-ghost !px-2 !py-0.5 text-[11px]"
                          onClick={() => void ask(q)}
                          disabled={busy}
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-muted" role="status">
                <Loader2 size={16} className="animate-spin" /> Kaynaklar taranıyor…
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask();
            }}
            className="p-3 border-t flex gap-2"
            style={{ borderColor: "var(--border)" }}
          >
            <label htmlFor="ai-question" className="sr-only">
              Sorunuz
            </label>
            <input
              id="ai-question"
              className="input flex-1"
              placeholder="Örn: Bu hafta en çok duruş hangi makinede?"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
              autoComplete="off"
            />
            <button type="submit" className="btn-primary" disabled={busy || !input.trim()} aria-label="Soruyu gönder">
              <Send size={16} /> Gönder
            </button>
          </form>
        </section>

        <aside className="space-y-4">
          <div className="card p-4 space-y-2">
            <h2 className="font-semibold flex items-center gap-2 text-sm">
              <Database size={16} style={{ color: "var(--accent)" }} /> Nasıl çalışır?
            </h2>
            <ol className="list-decimal pl-5 text-xs text-muted space-y-1">
              <li>Soru, demo verileri ve bilgi tabanında aranır (RAG).</li>
              <li>Eş anlamlılar genişletilir; en ilgili 6–8 kayıt seçilir.</li>
              <li>LLM varsa geçmişle birlikte yanıtı yazar; yoksa yerel özet üretilir.</li>
              <li>Yanıtın altında kaynaklar ve takip soruları gösterilir.</li>
            </ol>
            <p className="text-[11px] text-muted flex items-start gap-1.5 pt-1">
              <ShieldCheck size={13} className="shrink-0 mt-0.5" style={{ color: "var(--success)" }} />
              Gerçek müşteri verisi ve gizli anahtar kullanılmaz; anahtarlar yalnızca sunucuda tutulur.
            </p>
          </div>

          <div className="card p-4 space-y-2">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Sparkles size={16} style={{ color: "var(--accent)" }} /> Örnek sorular
            </h2>
            <div className="flex flex-wrap gap-1" role="group" aria-label="Soru kategorileri">
              {CATEGORIES.map((c) => {
                const active = c === category;
                return (
                  <button
                    key={c}
                    type="button"
                    className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: active
                        ? "color-mix(in srgb, var(--accent) 18%, transparent)"
                        : "var(--surface-2)",
                      color: active ? "var(--accent)" : "var(--text-muted)",
                      border: "1px solid var(--border)",
                    }}
                    aria-pressed={active}
                    onClick={() => setCategory(c)}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {examples.map((q) => (
                <button
                  key={q}
                  type="button"
                  className="btn-ghost !px-2 !py-1 text-xs text-left"
                  onClick={() => void ask(q)}
                  disabled={busy}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="card p-4 space-y-2">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Workflow size={16} style={{ color: "var(--accent)" }} /> n8n Otomasyonu
            </h2>
            <p className="text-xs text-muted">
              Kritik alarm, geciken iş emri veya günlük raporu n8n'e gönderip e-posta/Telegram/Slack akışı
              başlatabilirsiniz. Webhook adresi sunucuda saklanır.
            </p>
            <div className="flex items-center gap-1.5 text-xs">
              {status.automation ? (
                <>
                  <CheckCircle2 size={14} style={{ color: "var(--success)" }} /> Bağlı
                </>
              ) : (
                <>
                  <AlertTriangle size={14} style={{ color: "var(--warning)" }} /> Sunucuda N8N_WEBHOOK_URL gerekli
                </>
              )}
            </div>
            <button
              type="button"
              className="btn-ghost text-xs"
              onClick={() => void testAutomation()}
              disabled={automationBusy || !status.automation}
            >
              {automationBusy ? <Loader2 size={14} className="animate-spin" /> : <Workflow size={14} />} Test bildirimi gönder
            </button>
            {automationNote && <p className="text-xs text-muted">{automationNote}</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
