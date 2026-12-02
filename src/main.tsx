import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "./components/ThemeProvider";
import { AppShell } from "./layout/AppShell";
import { Routes, Route } from "react-router-dom";
import Dashboard from "./pages/Dashboard";

import WorkOrders from "./pages/WorkOrders";
import WorkCenters from "./pages/WorkCenters";
import DowntimeScrap from "./pages/DowntimeScrap";
import ModuleCrud from "./pages/ModuleCrud";
import {
  AlarmMerkezi,
  AiAsistan,
  Andon,
  IzlenebilirlikSorgu,
  KayipAnalizi,
  KullanimTalimati,
  ModulePage,
  NotFound,
  Planlama,
  Settings,
  Simulasyon,
  WorkCenterDetail,
  WorkOrderDetail,
  Deferred,
} from "./pages/deferred";
import SimBridge from "./components/SimBridge";
import { startSharedData } from "./data/shared";
import { applyShareFromUrl } from "./data/share";
import { startCollab } from "./data/collab";
import { queryClient } from "./data/queryClient";
import "./index.css";

async function boot() {
  // Paylaşım bağlantısıyla gelindiyse veriyi içe aktar, sayfayı bir kez tazele.
  // Bağlantı okunamazsa hata AppShell'de gösterilir; uygulama açılmaya devam eder.
  const share = await applyShareFromUrl();
  if (share.status === "ok") {
    window.location.replace(window.location.pathname + window.location.search);
    return;
  }

  // Giriş/token yok: eksik modül verileri ortak başlangıçtan tamamlanır.
  startSharedData();

  // Sunucu adresi tanımlıysa ortak canlı veri arka planda başlar; değilse yerel demo.
  void startCollab();

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <SimBridge />
          <BrowserRouter>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<Dashboard />} />
                <Route path="simulasyon" element={<Deferred><Simulasyon /></Deferred>} />
                <Route path="planlama" element={<Deferred><Planlama /></Deferred>} />
                <Route path="andon" element={<Deferred><Andon /></Deferred>} />
                <Route path="alarmlar" element={<Deferred><AlarmMerkezi /></Deferred>} />
                <Route path="ai-asistan" element={<Deferred><AiAsistan /></Deferred>} />
                <Route path="emirler" element={<WorkOrders />} />
                <Route path="emirler/:id" element={<Deferred><WorkOrderDetail /></Deferred>} />
                <Route path="is-merkezleri" element={<WorkCenters />} />
                <Route path="is-merkezleri/:id" element={<Deferred><WorkCenterDetail /></Deferred>} />
                <Route path="durus-fire" element={<DowntimeScrap />} />
                <Route path="ayarlar" element={<Deferred><Settings /></Deferred>} />
                <Route path="kullanim-talimati" element={<Deferred><KullanimTalimati /></Deferred>} />

                <Route path="modul/:key" element={<Deferred><ModulePage /></Deferred>} />

                <Route path="siparisler" element={<ModuleCrud moduleKey="siparisler" />} />
                <Route path="urunler" element={<ModuleCrud moduleKey="urunler" />} />
                <Route path="uretim/is-emirleri" element={<WorkOrders />} />
                <Route path="uretim/uretim-girisi" element={<ModuleCrud moduleKey="uretim-girisi" />} />
                <Route path="uretim/uretim-takibi" element={<ModuleCrud moduleKey="uretim-takibi" />} />

                <Route path="makine/liste" element={<ModuleCrud moduleKey="makine-listesi" />} />
                <Route path="makine/arizalar" element={<ModuleCrud moduleKey="arizalar" />} />
                <Route path="makine/bakim" element={<ModuleCrud moduleKey="bakim" />} />
                <Route path="makine/oee" element={<ModuleCrud moduleKey="oee" />} />
                <Route path="uretim/vardiya-plani" element={<ModuleCrud moduleKey="vardiya-plani" />} />

                <Route path="kalite/kontrol" element={<ModuleCrud moduleKey="kalite-kontrol" />} />
                <Route path="kalite/olcumler" element={<ModuleCrud moduleKey="kalite-olcumler" />} />
                <Route path="kalite/hata" element={<ModuleCrud moduleKey="hata-kayitlari" />} />
                <Route path="kalite/spc" element={<ModuleCrud moduleKey="spc" />} />

                <Route path="stok/hammadde" element={<ModuleCrud moduleKey="hammadde" />} />
                <Route path="stok/hareketler" element={<ModuleCrud moduleKey="stok-hareketleri" />} />
                <Route path="stok/yari-mamul" element={<ModuleCrud moduleKey="yari-mamul" />} />
                <Route path="stok/mamul" element={<ModuleCrud moduleKey="mamul" />} />

                <Route path="izlenebilirlik/lot" element={<ModuleCrud moduleKey="lot-takibi" />} />
                <Route path="izlenebilirlik/seri-no" element={<ModuleCrud moduleKey="seri-no" />} />
                <Route path="izlenebilirlik/sorgu" element={<Deferred><IzlenebilirlikSorgu /></Deferred>} />

                <Route path="raporlar/kayip-analizi" element={<Deferred><KayipAnalizi /></Deferred>} />

                <Route path="raporlar/uretim" element={<ModuleCrud moduleKey="rapor-uretim" />} />
                <Route path="raporlar/verimlilik" element={<ModuleCrud moduleKey="rapor-verimlilik" />} />
                <Route path="raporlar/ariza" element={<ModuleCrud moduleKey="rapor-ariza" />} />
                <Route path="raporlar/kalite" element={<ModuleCrud moduleKey="rapor-kalite" />} />

                <Route path="yonetim/kullanicilar" element={<ModuleCrud moduleKey="kullanicilar" />} />
                <Route path="yonetim/denetim-kaydi" element={<ModuleCrud moduleKey="denetim-kaydi" />} />
                <Route path="yonetim/musteriler" element={<ModuleCrud moduleKey="musteriler" />} />
                <Route path="yonetim/yetkiler" element={<ModuleCrud moduleKey="yetkiler" />} />
                <Route path="*" element={<Deferred><NotFound /></Deferred>} />
                <Route path="yonetim/ayarlar" element={<Deferred><Settings /></Deferred>} />
              </Route>
            </Routes>
          </BrowserRouter>
        </QueryClientProvider>
      </ThemeProvider>
    </StrictMode>,
  );
}

void boot();