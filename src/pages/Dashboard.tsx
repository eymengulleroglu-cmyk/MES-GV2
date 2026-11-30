import { useQuery } from "@tanstack/react-query";
import { store } from "../data/store";
import { isApiMode } from "../data/api";
import { CheckCircle2, Package, Clock, AlertTriangle, Settings, GripVertical, Trash2, Plus, Play } from "lucide-react";
import { useState, useEffect, useMemo, lazy, Suspense } from "react";
import { useNavigate } from "react-router-dom";

// Recharts yalnızca grafikler görünürken yüklenir; ilk paket küçük kalır.
const DashboardChart = lazy(() => import("../components/DashboardCharts"));

function minutesBetween(a: string, b: string | null, nowMs: number) {
  const end = b ? new Date(b).getTime() : nowMs;
  return Math.max(0, Math.round((end - new Date(a).getTime()) / 60000));
}

type DateRange = "all" | "today" | "7d" | "30d";
const RANGE_OPTIONS: { value: DateRange; label: string }[] = [
  { value: "all", label: "Tümü" },
  { value: "today", label: "Bugün" },
  { value: "7d", label: "Son 7 gün" },
  { value: "30d", label: "Son 30 gün" },
];

type WidgetSize = "sm" | "md" | "lg";
interface WidgetInstance { id: string; size: WidgetSize }

const CATALOG = [
  { id: "kpi-produced", title: "Toplam Üretilen Adet", size: "sm" as WidgetSize },
  { id: "kpi-completed", title: "Tamamlanan Emir", size: "sm" as WidgetSize },
  { id: "kpi-downtime", title: "Toplam Duruş (dk)", size: "sm" as WidgetSize },
  { id: "kpi-scrap", title: "Fire Oranı", size: "sm" as WidgetSize },
  { id: "kpi-orders", title: "Açık Sipariş Sayısı", size: "sm" as WidgetSize },
  { id: "chart-produced", title: "İş Merkezine Göre Üretilen Adet", size: "md" as WidgetSize },
  { id: "chart-status", title: "Emir Durum Dağılımı", size: "md" as WidgetSize },
  { id: "chart-oee", title: "Makine OEE", size: "md" as WidgetSize },
  { id: "chart-downtime", title: "Duruş Pareto (dk)", size: "md" as WidgetSize },
  { id: "recent-activity", title: "Son Aktiviteler", size: "md" as WidgetSize },
  { id: "wo-summary", title: "İş Emri Özeti", size: "lg" as WidgetSize },
  { id: "machine-status", title: "Makine Durumu", size: "md" as WidgetSize },
  { id: "downtime-summary", title: "Duruş Özeti", size: "md" as WidgetSize },
  { id: "scrap-summary", title: "Fire Özeti", size: "md" as WidgetSize },
];

const DEFAULT_LAYOUT: WidgetInstance[] = [
  { id: "kpi-produced", size: "sm" },
  { id: "kpi-completed", size: "sm" },
  { id: "kpi-downtime", size: "sm" },
  { id: "kpi-scrap", size: "sm" },
  { id: "chart-produced", size: "md" },
  { id: "chart-oee", size: "md" },
  { id: "chart-status", size: "md" },
  { id: "chart-downtime", size: "md" },
  { id: "recent-activity", size: "md" },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const ordersQuery = useQuery({ queryKey: ["workOrders"], queryFn: () => store.getWorkOrders() });
  const centersQuery = useQuery({ queryKey: ["workCenters"], queryFn: () => store.getWorkCenters() });
  const downtimeQuery = useQuery({ queryKey: ["downtimes"], queryFn: () => store.getDowntimes() });
  const scrapQuery = useQuery({ queryKey: ["scraps"], queryFn: () => store.getScraps() });
  const workOrdersData = ordersQuery.data;
  const centersData = centersQuery.data;
  const downtimeData = downtimeQuery.data;
  const scrapData = scrapQuery.data;
  const workCenters = centersData ?? [];

  const [referenceDate] = useState(() => new Date());
  const nowMs = referenceDate.getTime();
  const [range, setRange] = useState<DateRange>("all");
  const [editMode, setEditMode] = useState(false);
  const [layout, setLayout] = useState<WidgetInstance[]>(() => {
    try {
      const raw = localStorage.getItem("mesg-dashboard-layout");
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    return DEFAULT_LAYOUT;
  });

  useEffect(() => {
    localStorage.setItem("mesg-dashboard-layout", JSON.stringify(layout));
  }, [layout]);

  const rangeStart = useMemo(() => {
    if (range === "all") return -Infinity;
    const days = range === "today" ? 0 : range === "7d" ? 7 : 30;
    const start = new Date(nowMs);
    start.setHours(0, 0, 0, 0);
    if (days > 0) start.setDate(start.getDate() - (days - 1));
    return start.getTime();
  }, [range, nowMs]);

  const filtered = useMemo(() => {
    const inRange = (value?: string | null) => {
      if (!value) return false;
      if (range === "all") return true;
      const t = new Date(value).getTime();
      return Number.isFinite(t) && t >= rangeStart && t <= nowMs;
    };
    return {
      orders: (workOrdersData ?? []).filter((w) => inRange(w.createdAt)),
      downtimes: (downtimeData ?? []).filter((d) => inRange(d.startedAt)),
      scraps: (scrapData ?? []).filter((s) => inRange(s.createdAt)),
    };
  }, [workOrdersData, downtimeData, scrapData, range, rangeStart, nowMs]);

  const isLoading = ordersQuery.isPending || centersQuery.isPending || downtimeQuery.isPending || scrapQuery.isPending;
  const isError = ordersQuery.isError || centersQuery.isError || downtimeQuery.isError || scrapQuery.isError;
  const retry = () => {
    void ordersQuery.refetch();
    void centersQuery.refetch();
    void downtimeQuery.refetch();
    void scrapQuery.refetch();
  };

  const totalProduced = filtered.orders.reduce((s, w) => s + w.producedQty, 0);
  const completed = filtered.orders.filter((w) => w.status === "Tamamlandı").length;
  const totalDowntimeMin = filtered.downtimes.reduce((s, d) => s + minutesBetween(d.startedAt, d.endedAt, nowMs), 0);
  const totalScrap = filtered.scraps.reduce((s, r) => s + r.qty, 0);
  const scrapRate = totalProduced + totalScrap > 0 ? (totalScrap / (totalProduced + totalScrap)) * 100 : 0;
  const hasData = filtered.orders.length > 0 || filtered.downtimes.length > 0 || filtered.scraps.length > 0;

  const chartData = workCenters.map((wc) => ({
    name: wc.code,
    adet: filtered.orders.filter((w) => w.workCenterId === wc.id).reduce((s, w) => s + w.producedQty, 0),
  }));

  const oeeRows = useMemo(() => {
    try {
      const raw = localStorage.getItem("mesg-mod-v8-oee");
      return raw ? JSON.parse(raw) as any[] : [];
    } catch { /* yoksay */ }
    return [];
  }, []);

  const downtimeByReason = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of filtered.downtimes) {
      const end = d.endedAt ? new Date(d.endedAt).getTime() : nowMs;
      const mins = Math.max(1, Math.round((end - new Date(d.startedAt).getTime()) / 60000));
      map.set(d.reason, (map.get(d.reason) ?? 0) + mins);
    }
    return [...map].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6);
  }, [filtered.downtimes, nowMs]);

  const recent = useMemo(() => [...filtered.downtimes.slice(0, 3), ...filtered.scraps.slice(0, 3)]
    .sort((a, b) => ("startedAt" in a ? a.startedAt : a.createdAt).localeCompare("startedAt" in b ? b.startedAt : b.createdAt))
    .reverse()
    .slice(0, 5), [filtered.downtimes, filtered.scraps]);

  const openOrders = filtered.orders.filter((w) => w.status === "Planlandı" || w.status === "Üretimde").length;
  const kpiValue: Record<string, string> = {
    "kpi-produced": totalProduced.toLocaleString("tr-TR"),
    "kpi-completed": completed.toString(),
    "kpi-downtime": totalDowntimeMin.toString(),
    "kpi-scrap": scrapRate.toFixed(1) + "%",
    "kpi-orders": openOrders.toString(),
  };
  const kpiColor: Record<string, string> = {
    "kpi-produced": "var(--accent)",
    "kpi-completed": "var(--success)",
    "kpi-downtime": "var(--warning)",
    "kpi-scrap": "var(--danger)",
    "kpi-orders": "var(--accent)",
  };
  const kpiIcon: Record<string, any> = {
    "kpi-produced": Package,
    "kpi-completed": CheckCircle2,
    "kpi-downtime": Clock,
    "kpi-scrap": AlertTriangle,
    "kpi-orders": Package,
  };

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= layout.length) return;
    const next = [...layout];
    [next[i], next[j]] = [next[j], next[i]];
    setLayout(next);
  };
  const removeWidget = (i: number) => setLayout((l) => l.filter((_, idx) => idx !== i));
  const setSize = (i: number, size: WidgetSize) => setLayout((l) => l.map((w, idx) => (idx === i ? { ...w, size } : w)));
  const addWidget = (id: string) => {
    if (layout.find((w) => w.id === id)) return;
    const cat = CATALOG.find((c) => c.id === id)!;
    setLayout((l) => [...l, { id, size: cat.size }]);
  };

  const sizeClass: Record<WidgetSize, string> = {
    sm: "col-span-1",
    md: "col-span-1 md:col-span-2",
    lg: "col-span-1 md:col-span-3",
  };

  const renderWidget = (w: WidgetInstance) => {
    const cat = CATALOG.find((c) => c.id === w.id);
    if (!cat) return null;
    const chartEmpty = (message: string) => (
      <div className="h-64 flex items-center justify-center text-sm text-muted text-center px-4">{message}</div>
    );
    const chart = (kind: "produced" | "status" | "oee" | "downtime", data: any[]) => (
      <Suspense fallback={chartEmpty("Grafik yükleniyor…")}>
        <DashboardChart kind={kind} data={data} />
      </Suspense>
    );
    switch (w.id) {
      case "kpi-produced":
      case "kpi-completed":
      case "kpi-downtime":
      case "kpi-scrap": {
        const Icon = kpiIcon[w.id];
        return (
          <div className="card p-4 h-full">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-muted">{cat.title}</span>
              <Icon size={18} style={{ color: kpiColor[w.id] }} />
            </div>
            <div className="kpi-value" style={{ color: kpiColor[w.id] }}>{kpiValue[w.id]}</div>
          </div>
        );
      }
      case "chart-produced":
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            {chartData.every((d) => d.adet === 0) ? chartEmpty("Seçili aralıkta üretim verisi yok.") : chart("produced", chartData)}
          </div>
        );
      case "recent-activity":
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            <ul className="space-y-2">
              {recent.length === 0 && <li className="text-muted text-sm">Henüz aktivite yok.</li>}
              {recent.map((r) => {
                const isDt = "startedAt" in r;
                return (
                  <li key={(r as any).id} className="flex items-center justify-between text-sm border-b pb-2" style={{ borderColor: "var(--border)" }}>
                    <span>{isDt ? `Duruş — ${(r as any).reason}` : `Fire — ${(r as any).qty} adet (${(r as any).reason})`}</span>
                    <span className="text-muted text-xs">{new Date(isDt ? (r as any).startedAt : (r as any).createdAt).toLocaleString("tr-TR")}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      case "wo-summary":
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead style={{ backgroundColor: "var(--surface-2)" }}>
                  <tr><th className="text-left p-2">Emir</th><th className="text-left p-2">Ürün</th><th className="text-left p-2">Durum</th><th className="text-left p-2">İlerleme</th></tr>
                </thead>
                <tbody>
                  {filtered.orders.length === 0 && (
                    <tr><td colSpan={4} className="p-3 text-center text-muted">Seçili aralıkta iş emri yok.</td></tr>
                  )}
                  {filtered.orders.slice(0, 8).map((w) => {
                    const pct = w.targetQty > 0 ? Math.round((w.producedQty / w.targetQty) * 100) : 0;
                    return (
                      <tr key={w.id} className="border-t" style={{ borderColor: "var(--border)" }}>
                        <td className="p-2 font-mono text-xs">{w.code}</td>
                        <td className="p-2">{w.productName}</td>
                        <td className="p-2 text-xs">{w.status}</td>
                        <td className="p-2">{pct}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      case "chart-status": {
        const statusCounts = ["Planlandı", "Üretimde", "Tamamlandı", "İptal"].map((s) => ({
          name: s,
          adet: filtered.orders.filter((w) => w.status === s).length,
        })).filter((x) => x.adet > 0);
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            {statusCounts.length === 0 ? chartEmpty("Seçili aralıkta emir yok.") : chart("status", statusCounts)}
          </div>
        );
      }
      case "chart-oee": {
        const data = oeeRows.map((r) => ({ machine: String(r.machine), oee: Number(r.oee) || 0 }));
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            {data.length === 0 ? chartEmpty("OEE kaydı yok.") : chart("oee", data)}
          </div>
        );
      }
      case "chart-downtime": {
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            {downtimeByReason.length === 0 ? chartEmpty("Seçili aralıkta duruş kaydı yok.") : chart("downtime", downtimeByReason)}
          </div>
        );
      }
      case "downtime-summary":
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            <ul className="space-y-2">
              {filtered.downtimes.slice(0, 5).map((d) => (
                <li key={d.id} className="flex items-center justify-between text-sm border-b pb-2" style={{ borderColor: "var(--border)" }}>
                  <span>{d.reason}</span>
                  <span className="text-muted text-xs">{minutesBetween(d.startedAt, d.endedAt, nowMs)} dk</span>
                </li>
              ))}
              {filtered.downtimes.length === 0 && <li className="text-muted text-sm">Seçili aralıkta kayıt yok</li>}
            </ul>
          </div>
        );
      case "scrap-summary":
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            <ul className="space-y-2">
              {filtered.scraps.slice(0, 5).map((s) => (
                <li key={s.id} className="flex items-center justify-between text-sm border-b pb-2" style={{ borderColor: "var(--border)" }}>
                  <span>{s.reason}</span>
                  <span className="text-muted text-xs">{s.qty} adet</span>
                </li>
              ))}
              {filtered.scraps.length === 0 && <li className="text-muted text-sm">Seçili aralıkta kayıt yok</li>}
            </ul>
          </div>
        );
      case "machine-status":
        return (
          <div className="card p-4 h-full">
            <h2 className="text-base font-semibold mb-3">{cat.title}</h2>
            <ul className="space-y-2">
              {workCenters.map((wc) => (
                <li key={wc.id} className="flex items-center justify-between text-sm border-b pb-2" style={{ borderColor: "var(--border)" }}>
                  <span className="font-medium">{wc.code} — {wc.name}</span>
                  <span className="text-xs font-semibold" style={{ color: wc.status === "Üretimde" ? "var(--accent)" : wc.status === "Duruşta" ? "var(--warning)" : "var(--text-muted)" }}>{wc.status}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold">Pano</h1>
          <p className="text-muted text-sm">Özelleştirilebilir üretim panosu · Veri: {isApiMode() ? "ortak canlı" : "ortak demo + tarayıcı"} · Son güncelleme: {referenceDate.toLocaleTimeString("tr-TR")}</p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <div className="flex items-center gap-1 rounded-lg p-1" style={{ backgroundColor: "var(--surface-2)" }} role="group" aria-label="Pano tarih aralığı">
            {RANGE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setRange(option.value)}
                aria-pressed={range === option.value}
                className={`btn-ghost !px-2.5 !py-1 text-xs ${range === option.value ? "!text-[var(--accent)] font-semibold" : ""}`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button onClick={() => navigate("/simulasyon")} className="btn-primary">
            <Play size={16} /> Üretime Başla
          </button>
          <button onClick={() => setEditMode((v) => !v)} className="btn-ghost">
            <Settings size={16} /> {editMode ? "Düzenlemeyi Bitir" : "Panoyu Düzenle"}
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="card p-4 text-sm text-muted" role="status" aria-live="polite">Pano verileri yükleniyor…</div>
      )}
      {!isLoading && isError && (
        <div className="card p-4 flex items-center justify-between flex-wrap gap-2" role="alert">
          <span className="text-sm">Pano verileri yüklenemedi. Tarayıcı depolaması kontrol edilemedi.</span>
          <button type="button" onClick={retry} className="btn-ghost !px-3 !py-1.5 text-xs">Yeniden dene</button>
        </div>
      )}
      {!isLoading && !isError && !hasData && (
        <div className="card p-4 text-sm text-muted" role="status">
          Seçili tarih aralığında kayıt yok. “Tümü” aralığını deneyin veya üretim simülasyonunu başlatın.
        </div>
      )}

      {editMode && (
        <div className="card p-4 space-y-3">
          <h2 className="font-semibold">Widget Ekle</h2>
          <div className="flex flex-wrap gap-2">
            {CATALOG.filter((c) => !layout.find((w) => w.id === c.id)).map((c) => (
              <button key={c.id} onClick={() => addWidget(c.id)} className="btn-ghost !px-3 !py-1.5 text-xs">
                <Plus size={12} /> {c.title}
              </button>
            ))}
            {CATALOG.every((c) => layout.find((w) => w.id === c.id)) && <span className="text-muted text-sm">Tüm widget'lar eklendi.</span>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {layout.map((w, i) => (
          <div key={w.id + i} className={sizeClass[w.size] + " relative"}>
            {editMode && (
              <div className="absolute top-2 right-2 z-10 flex gap-1 bg-[var(--surface)] rounded-lg p-1 shadow-card">
                <button onClick={() => move(i, -1)} className="btn-ghost !px-1.5 !py-1 text-xs" title="Yukarı"><GripVertical size={12} /></button>
                <button onClick={() => move(i, 1)} className="btn-ghost !px-1.5 !py-1 text-xs" title="Aşağı"><GripVertical size={12} /></button>
                <select value={w.size} onChange={(e) => setSize(i, e.target.value as WidgetSize)} className="input !w-16 !px-1 !py-0.5 text-xs">
                  <option value="sm">Küçük</option>
                  <option value="md">Orta</option>
                  <option value="lg">Büyük</option>
                </select>
                <button onClick={() => removeWidget(i)} className="btn-danger !px-1.5 !py-1 text-xs"><Trash2 size={12} /></button>
              </div>
            )}
            {renderWidget(w)}
          </div>
        ))}
      </div>
    </div>
  );
}