import { lazy, Suspense } from "react";
import type { ReactNode } from "react";

// Seyrek kullanılan sayfalar ayrı parçalara bölünür; ilk açılış daha hafif olur.
export const WorkOrderDetail = lazy(() => import("./WorkOrderDetail"));
export const WorkCenterDetail = lazy(() => import("./WorkCenterDetail"));
export const Settings = lazy(() => import("./Settings"));
export const KullanimTalimati = lazy(() => import("./KullanimTalimati"));
export const ModulePage = lazy(() => import("./ModulePage"));
export const Simulasyon = lazy(() => import("./Simulasyon"));
export const NotFound = lazy(() => import("./NotFound"));
export const Andon = lazy(() => import("./Andon"));
export const AlarmMerkezi = lazy(() => import("./AlarmMerkezi"));
export const Planlama = lazy(() => import("./Planlama"));
export const KayipAnalizi = lazy(() => import("./KayipAnalizi"));
export const IzlenebilirlikSorgu = lazy(() => import("./IzlenebilirlikSorgu"));
export const AiAsistan = lazy(() => import("./AiAsistan"));

function PageFallback() {
  return <div className="card p-6 text-sm text-muted" role="status" aria-live="polite">Sayfa yükleniyor…</div>;
}

export function Deferred({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageFallback />}>{children}</Suspense>;
}
