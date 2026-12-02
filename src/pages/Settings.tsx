import { useState, useRef } from "react";
import { useTheme } from "../components/ThemeProvider";
import { useQueryClient } from "@tanstack/react-query";
import { store } from "../data/store";
import { getSharedStatus } from "../data/shared";
import { createShareUrl, importShareText, isLocalOnlyHost } from "../data/share";
import { useCollabStatus, syncCollabNow, resetCollab } from "../data/collab";
import { APP_VERSION, CHANGELOG } from "../version";
import { getRole, setRole, ROLE_LABELS, type Role } from "../data/roles";
import { isApiMode, API_BASE } from "../data/api";
import ConfirmDialog from "../components/ConfirmDialog";
import { RotateCcw, Moon, Sun, Share2, Copy, Check, RefreshCw, History, Download, Upload, Server, Database, Wifi, WifiOff } from "lucide-react";

export default function Settings() {
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const shared = getSharedStatus();
  const collab = useCollabStatus();
  const [role, setRoleState] = useState<Role>(() => getRole());
  const [note, setNote] = useState("");
  const [pendingReset, setPendingReset] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [shareBusy, setShareBusy] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [pasteValue, setPasteValue] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);
  const [pasteMessage, setPasteMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localOnly = isLocalOnlyHost();

  const reset = () => setPendingReset(true);
  const doReset = async () => {
    if (isApiMode()) {
      try {
        await resetCollab();
      } catch {
        setPendingReset(false);
        setNote("Ortak veri sunucusuna ulaşılamadı; sıfırlama yapılmadı. İnterneti kontrol edip tekrar deneyin.");
        return;
      }
    }
    store.reset();
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith("mesg-")) localStorage.removeItem(k);
    });
    queryClient.invalidateQueries();
    setPendingReset(false);
    window.location.reload();
  };

  const exportData = () => {
    const data: Record<string, any> = {};
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith("mesg-")) {
        try { data[k] = JSON.parse(localStorage.getItem(k) ?? "null"); } catch { data[k] = localStorage.getItem(k); }
      }
    });
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mes-g-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNote("Yedek dosyası indirildi.");
  };

  const importData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        Object.entries(data).forEach(([k, v]) => {
          if (k.startsWith("mesg-")) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
        });
        queryClient.invalidateQueries();
        setNote("Yedek geri yüklendi. Sayfa yenileniyor...");
        setTimeout(() => window.location.reload(), 800);
      } catch {
        setNote("Dosya okunamadı — geçersiz JSON.");
      }
    };
    reader.readAsText(file);
  };

  const doShare = async () => {
    setShareBusy(true);
    setShareCopied(false);
    setNote("");
    try {
      const url = await createShareUrl();
      setShareUrl(url);
      try {
        await navigator.clipboard.writeText(url);
        setShareCopied(true);
        setNote("Paylaşım bağlantısı panoya kopyalandı.");
      } catch {
        setNote("Bağlantı oluşturuldu; aşağıdaki alandan kopyalayın.");
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Paylaşım bağlantısı oluşturulamadı.");
    } finally {
      setShareBusy(false);
    }
  };

  const copyShare = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setNote("Paylaşım bağlantısı panoya kopyalandı.");
    } catch {
      setNote("Kopyalama engellendi; bağlantı alanını seçip elle kopyalayın.");
    }
  };

  const doImportPasted = async () => {
    if (!pasteValue.trim()) return;
    setPasteBusy(true);
    setPasteMessage(null);
    const result = await importShareText(pasteValue);
    setPasteBusy(false);
    if (result.status === "ok") {
      setPasteMessage({ kind: "ok", text: "Veriler yüklendi. Sayfa yenileniyor..." });
      setTimeout(() => window.location.reload(), 700);
    } else if (result.status === "error") {
      setPasteMessage({ kind: "error", text: result.message });
    } else {
      setPasteMessage({ kind: "error", text: "Yapıştırılan metinde paylaşım bağlantısı bulunamadı." });
    }
  };

  const doSync = async () => {
    setSyncBusy(true);
    setNote("");
    const result = await syncCollabNow();
    setSyncBusy(false);
    if (result.state === "live") setNote("Ortak veriler eşitlendi.");
    else if (result.state === "error") setNote(result.error || "Sunucuya ulaşılamadı.");
    else setNote("Ortak canlı veri kapalı (sunucu adresi tanımlı değil).");
  };

  const collabLabel =
    collab.state === "live" ? "Canlı" :
    collab.state === "connecting" ? "Bağlanıyor" :
    collab.state === "error" ? "Bağlanamadı" : "Kapalı";
  const collabColor =
    collab.state === "live" ? "var(--success)" :
    collab.state === "connecting" ? "var(--warning)" :
    collab.state === "error" ? "var(--danger)" : "var(--muted)";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Ayarlar</h1>
        <p className="text-muted text-sm">Tema, paylaşım ve veri yönetimi</p>
      </div>

      <div className="card p-4 space-y-3">
        <h2 className="font-semibold">Rol (Demo)</h2>
        <p className="text-sm text-muted">Menü görünürlüğünü rol bazlı filtreler. Gerçek uygulamada sunucu tarafında doğrulanır.</p>
        <select className="input" value={role} onChange={(e) => { const r = e.target.value as Role; setRole(r); setRoleState(r); window.dispatchEvent(new Event("mesg-role-changed")); }}>
          {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
        </select>
      </div>

      <div className="card p-4 space-y-3">
        <h2 className="font-semibold">Tema</h2>
        <div className="flex gap-2">
          <button onClick={() => setTheme("light")} className="btn-ghost" style={theme === "light" ? { backgroundColor: "var(--accent)", color: "var(--accent-foreground)" } : {}}>
            <Sun size={16} /> Açık
          </button>
          <button onClick={() => setTheme("dark")} className="btn-ghost" style={theme === "dark" ? { backgroundColor: "var(--accent)", color: "var(--accent-foreground)" } : {}}>
            <Moon size={16} /> Koyu
          </button>
        </div>
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          {isApiMode() ? (
            collab.state === "live" ? (
              <Wifi size={18} style={{ color: "var(--success)" }} />
            ) : (
              <WifiOff size={18} className="text-muted" />
            )
          ) : (
            <Database size={18} style={{ color: "var(--success)" }} />
          )}
          <h2 className="font-semibold">{isApiMode() ? "Ortak Canlı Veri" : "Veri Saklama"}</h2>
          <span
            className="ml-auto text-xs px-2 py-0.5 rounded-full font-semibold"
            style={{
              backgroundColor: `color-mix(in srgb, ${isApiMode() ? collabColor : "var(--success)"} 18%, transparent)`,
              color: isApiMode() ? collabColor : "var(--success)",
            }}
          >
            {isApiMode() ? collabLabel : "Bu tarayıcı"}
          </span>
        </div>

        {isApiMode() ? (
          <>
            <p className="text-sm text-muted">
              Bu tarayıcıdaki değişiklikler sunucuya yazılır; adresi açan herkes aynı veriyi görür ve
              düzenleyebilir. Giriş veya token gerekmez, yaklaşık 3 saniyede eşitlenir.
            </p>
            <div className="grid sm:grid-cols-3 gap-2 text-xs">
              <div>
                <span className="text-muted">Son eşitleme</span>
                <div className="font-semibold">{collab.lastSync ? new Date(collab.lastSync).toLocaleTimeString("tr-TR") : "henüz yok"}</div>
              </div>
              <div>
                <span className="text-muted">Sunucudaki belge</span>
                <div className="font-semibold">{collab.docs}</div>
              </div>
              <div>
                <span className="text-muted">Bekleyen değişiklik</span>
                <div className="font-semibold">{collab.pending}</div>
              </div>
            </div>
            {collab.error && <p className="text-xs" style={{ color: "var(--danger)" }}>{collab.error}</p>}
            <button onClick={doSync} disabled={syncBusy} className="btn-ghost">
              <RefreshCw size={14} className={syncBusy ? "animate-spin" : ""} /> Şimdi Eşitle
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">
              Verileriniz bu tarayıcının kendi hafızasında saklanıyor. Uygulamayı kapatıp açsanız da korunur;
              kurulum, giriş veya token gerekmez.
            </p>
            <p className="text-xs text-muted">
              Bu hafıza yalnızca bu tarayıcıya aittir. Başka bir cihazda görmek için aşağıdan paylaşım bağlantısı
              oluşturup gönderebilirsiniz. Herkesin aynı veriyi anında düzenlemesi isteğe bağlı sunucu kurulumu gerektirir.
            </p>
          </>
        )}
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Share2 size={18} style={{ color: "var(--success)" }} />
          <h2 className="font-semibold">Girişsiz Paylaşım</h2>
          <span
            className="ml-auto text-xs px-2 py-0.5 rounded-full font-semibold"
            style={{ backgroundColor: "color-mix(in srgb, var(--success) 18%, transparent)", color: "var(--success)" }}
          >
            {shared.ready ? "Hazır" : "Yükleniyor"}
          </span>
        </div>

        <p className="text-sm text-muted">
          Uygulama açılırken ortak demo verileri otomatik yüklenir. GitHub hesabı, token veya giriş gerekmez;
          adresi açan herkes pano ve modülleri dolu görür.
        </p>
        <p className="text-xs text-muted">
          Güncel verilerinizi başka bir tarayıcıda göstermek için paylaşım bağlantısı oluşturun. Bağlantıyı açan
          kişi verileri anında görür; ayrıca hesap açması gerekmez.
        </p>

        <div className="flex flex-wrap gap-2">
          <button onClick={doShare} disabled={shareBusy} className="btn-primary">
            {shareCopied ? <Check size={14} /> : <Share2 size={14} />}
            {shareBusy ? "Oluşturuluyor..." : shareCopied ? "Bağlantı Kopyalandı" : "Paylaşım Bağlantısı Oluştur"}
          </button>
          {shareUrl && (
            <button onClick={copyShare} className="btn-ghost">
              <Copy size={14} /> Kopyala
            </button>
          )}
        </div>

        {localOnly && (
          <div
            className="rounded-md p-3 text-xs"
            style={{ backgroundColor: "color-mix(in srgb, var(--warning) 16%, transparent)", color: "var(--text)" }}
          >
            <strong>Önemli:</strong> Uygulama şu an yerel adreste (<code>{window.location.host}</code>) çalışıyor.
            Oluşturulan bağlantı yalnızca bu bilgisayarda açılır. Başka cihazda açmak için uygulamanın yayınlanmış
            (Render) adresinden paylaşım bağlantısı oluşturun.
          </div>
        )}

        {shareUrl && (
          <div className="space-y-1">
            <label htmlFor="share-url" className="text-xs font-semibold">Paylaşım bağlantısı</label>
            <input
              id="share-url"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
            />
            <p className="text-xs text-muted">
              Bağlantı uzun olabilir; mesaj uygulamasında tamamını kopyalayın. Veriler sentetik demodur.
              Bağlantı açılmazsa aşağıdaki yapıştırma alanını kullanın.
            </p>
          </div>
        )}

        <div className="border-t pt-3 space-y-2" style={{ borderColor: "var(--border)" }}>
          <label htmlFor="share-paste" className="text-xs font-semibold block">
            Bağlantı açılmıyorsa: paylaşım bağlantısını buraya yapıştırın
          </label>
          <textarea
            id="share-paste"
            rows={2}
            value={pasteValue}
            onChange={(e) => { setPasteValue(e.target.value); setPasteMessage(null); }}
            placeholder="https://.../#paylasim=... veya paylasim=..."
            className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-mono"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={doImportPasted}
              disabled={pasteBusy || !pasteValue.trim()}
              className="btn-ghost"
            >
              <Upload size={14} /> {pasteBusy ? "Yükleniyor..." : "Yapıştırılan Bağlantıyı Yükle"}
            </button>
            {pasteValue && (
              <button onClick={() => { setPasteValue(""); setPasteMessage(null); }} className="btn-ghost !px-2 !py-1 text-xs">
                Temizle
              </button>
            )}
          </div>
          {pasteMessage && (
            <p className="text-xs" style={{ color: pasteMessage.kind === "ok" ? "var(--success)" : "var(--danger)" }}>
              {pasteMessage.text}
            </p>
          )}
        </div>

        {note && <p className="text-xs" style={{ color: "var(--success)" }}>{note}</p>}
      </div>

      {isApiMode() && (
        <div className="card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Server size={18} style={{ color: "var(--accent)" }} />
            <h2 className="font-semibold">Sunucu Bağlantısı</h2>
            <span className="ml-auto text-xs px-2 py-0.5 rounded-full font-semibold" style={{ backgroundColor: "color-mix(in srgb, var(--success) 18%, transparent)", color: "var(--success)" }}>
              Ortak Canlı
            </span>
          </div>
          <p className="text-sm text-muted">
            {API_BASE ? `${API_BASE} adresine bağlı.` : "Bu siteye bağlı sunucu üzerinden çalışıyor."} Modül verileri
            ortak çalışma alanında saklanır ve tarayıcılar arasında eşitlenir.
          </p>
        </div>
      )}

      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Database size={18} style={{ color: "var(--accent)" }} />
          <h2 className="font-semibold">Yedekleme / Geri Yükleme</h2>
        </div>
        <p className="text-sm text-muted">Tüm yerel verileri JSON olarak indirin veya daha önce alınmış bir yedeği geri yükleyin.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportData} className="btn-ghost"><Download size={14} /> Yedek İndir</button>
          <button onClick={() => fileInputRef.current?.click()} className="btn-ghost"><Upload size={14} /> Yedek Yükle</button>
          <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importData(f); e.target.value = ""; }} />
        </div>
        {note && <p className="text-xs" style={{ color: "var(--success)" }}>{note}</p>}
      </div>

      <div className="card p-4 space-y-3">
        <h2 className="font-semibold">Entegrasyon Durumu</h2>
        <p className="text-sm text-muted">
          Makine bağlantısı (PLC/SCADA), barkod okuyucu ve ERP entegrasyonu henüz uygulanmamıştır (planlandı / desteklenmiyor).
          Bu sürümde veri girişleri manuel veya simülasyon ile yapılır. Entegrasyon noktaları sonradan eklenebilir şekilde tasarlanmıştır.
        </p>
      </div>

      <div className="card p-4 space-y-3">
        <p className="text-sm text-muted">Sıfırlama tüm yerel kayıtları siler ve uygulamayı ortak başlangıç verisine döndürür. GitHub/token ayarı gerekmez.</p>
        <button onClick={reset} className="btn-danger">
          <RotateCcw size={14} /> Verileri Sıfırla
        </button>
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <History size={18} style={{ color: "var(--accent)" }} />
          <h2 className="font-semibold">Sürüm Geçmişi</h2>
          <span
            className="ml-auto text-xs px-2 py-0.5 rounded-full font-semibold"
            style={{ backgroundColor: "color-mix(in srgb, var(--accent) 18%, transparent)", color: "var(--accent)" }}
          >
            v{APP_VERSION}
          </span>
        </div>
        <div className="space-y-3">
          {CHANGELOG.map((rel) => (
            <div key={rel.version} className="border-l-2 pl-3" style={{ borderColor: rel.version === APP_VERSION ? "var(--accent)" : "var(--border)" }}>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold" style={{ color: rel.version === APP_VERSION ? "var(--accent)" : "var(--text)" }}>
                  v{rel.version}
                </span>
                <span className="text-xs font-semibold">{rel.title}</span>
                <span className="text-xs text-muted">{rel.date}</span>
              </div>
              <ul className="list-disc pl-4 text-xs text-muted space-y-0.5 mt-1">
                {rel.items.map((it, i) => (
                  <li key={i}>{it}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      {pendingReset && (
        <ConfirmDialog open title="Verileri Sıfırla" message={isApiMode() ? "Tüm yerel kayıtlar ve sunucudaki ortak demo verisi silinip başlangıç verisine dönülecek. Diğer kullanıcılar da etkilenir. Devam edilsin mi?" : "Tüm yerel kayıtlar silinip ortak başlangıç verisine dönülecek. Devam edilsin mi?"} confirmLabel="Sıfırla" danger onConfirm={doReset} onCancel={() => setPendingReset(false)} />
      )}
    </div>
  );
}
