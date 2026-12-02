import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Bot, CheckCircle2, Database, Loader2, Send, ShieldCheck, Sparkles, Workflow } from "lucide-react";
import {
  askAi,
  getAiStatus,
  sendAutomation,
  type AiMode,
  type AiSource,
  type AiStatus,
} from "../data/ai";

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  sources?: AiSource[];
  mode?: AiMode;
  error?: boolean;
}

const EXAMPLES = [
  "En çok duruş hangi makinede?",
  "Fire nedenleri neler?",
  "Gecikmiş iş emirleri var mı?",
  "Hammadde stokları yeterli mi?",
  "OEE durumu nasıl?",
  "Kalite ölçümlerinde sorun var mı?",
];

const GREETING =
  "Merhaba! Ben MES-G asistanıyım. Demo verilerinizdeki iş emirleri, duruşlar, fire, stok, OEE ve kalite kayıtlarını " +
  "arayıp kaynak göstererek yanıtlarım. Aşağıdaki örneklerden birini seçebilir veya kendi sorunuzu yazabilirsiniz.";

export default function AiAsistan() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 0, role: "assistant", text: GREETING, mode: "local" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<AiStatus>({ llm: false, automation: false });
  const [automationBusy, setAutomationBusy] = useState(false);
  const [automationNote, setAutomationNote] = useState("");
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

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, busy]);

  const ask = async (raw?: string) => {
    const question = (raw ?? input).trim();
    if (!question || busy) return;

    setInput("");
    setMessages((prev) => [...prev, { id: nextId.current++, role: "user", text: question }]);
    setBusy(true);

    try {
      const result = await askAi(question);
      setMessages((prev) => [
        ...prev,
        {
          id: nextId.current++,
          role: "assistant",
          text: result.answer,
          sources: result.sources,
          mode: result.mode,
        },
      ]);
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
            Demo verisi
          </span>
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_310px] gap-4 items-start">
        <section className="card flex flex-col min-h-[520px]" aria-label="Yapay zeka sohbeti">
          <div className="flex-1 p-4 space-y-3 overflow-auto max-h-[58vh]" aria-live="polite">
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
                    </div>
                  )}
                  <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>

                  {m.sources && m.sources.length > 0 && (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer" style={{ color: "var(--accent)" }}>
                        Kaynaklar ({m.sources.length})
                      </summary>
                      <ul className="mt-1.5 space-y-1">
                        {m.sources.map((s) => (
                          <li key={s.id} className="leading-snug">
                            <span className="font-semibold">{s.title}</span>
                            <span className="text-muted"> — {s.detail}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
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
              <li>En ilgili 6–8 kayıt bağlam olarak seçilir.</li>
              <li>LLM varsa yanıtı yazar; yoksa yerel özet üretilir.</li>
              <li>Yanıtın altında kullanılan kaynaklar listelenir.</li>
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
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((q) => (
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
