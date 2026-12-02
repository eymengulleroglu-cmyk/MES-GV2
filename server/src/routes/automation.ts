/**
 * n8n Otomasyon Köprüsü
 * ---------------------
 * MES-G olaylarını n8n webhook'una iletir. Webhook adresi ve varsa paylaşılan
 * anahtar yalnızca sunucuda (ortam değişkenlerinde) tutulur; tarayıcıya
 * gönderilmez.
 *
 * - GET  /api/automation/status → n8n yapılandırılmış mı?
 * - POST /api/automation/notify → { event, payload } olayını n8n'e iletir
 *
 * N8N_WEBHOOK_URL tanımlı değilse 503 döner; arayüz "n8n bağlı değil"
 * gösterir ve uygulamanın geri kalanı normal çalışır.
 */

import { Router } from "express";
import { z } from "zod";

const router = Router();

const WEBHOOK_URL = process.env.N8N_WEBHOOK_URL?.trim() ?? "";
const WEBHOOK_SECRET = process.env.N8N_WEBHOOK_SECRET?.trim() ?? "";

// Demo olayları: n8n tarafında buna göre dallanma yapılabilir.
const EVENTS = new Set([
  "test",
  "alarm",
  "kritik-durus",
  "fire-limiti",
  "stok-kritik",
  "is-emri-gecikme",
  "gunluk-rapor",
  "vardiya-devir",
]);

const NotifySchema = z.object({
  event: z.string().trim().min(1).max(80),
  payload: z.record(z.unknown()).default({}),
});

router.get("/status", (_req, res) => {
  res.json({ ok: true, automation: Boolean(WEBHOOK_URL) });
});

router.post("/notify", async (req, res) => {
  if (!WEBHOOK_URL) {
    return res.status(503).json({
      error: "n8n webhook adresi tanımlı değil. Sunucuya N8N_WEBHOOK_URL ekleyin.",
    });
  }

  const parsed = NotifySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Geçersiz olay: event zorunludur." });
  }
  const { event, payload } = parsed.data;
  if (!EVENTS.has(event)) {
    return res.status(400).json({ error: `Bilinmeyen olay: ${event}` });
  }

  const body = JSON.stringify({
    source: "mes-g",
    event,
    sentAt: new Date().toISOString(),
    payload,
  });
  if (body.length > 50_000) {
    return res.status(413).json({ error: "Olay yükü çok büyük." });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const upstream = await fetch(WEBHOOK_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(WEBHOOK_SECRET ? { "X-MESG-Secret": WEBHOOK_SECRET } : {}),
      },
      body,
      signal: controller.signal,
    });

    if (!upstream.ok) {
      console.error(`n8n webhook hatası: ${upstream.status}`);
      return res.status(502).json({ error: "n8n webhook'u isteği kabul etmedi." });
    }

    return res.json({ ok: true, event });
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    console.error(aborted ? "n8n isteği zaman aşımına uğradı." : "n8n isteği başarısız.");
    return res.status(502).json({ error: "n8n webhook'una ulaşılamadı." });
  } finally {
    clearTimeout(timer);
  }
});

export default router;
