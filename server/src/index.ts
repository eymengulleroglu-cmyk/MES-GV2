import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import authRouter from "./routes/auth.js";
import workOrdersRouter from "./routes/workOrders.js";
import sharedRouter from "./routes/shared.js";
import aiRouter from "./routes/ai.js";
import automationRouter from "./routes/automation.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// Tek servis modunda derlenmiş arayüz: server/dist/../../dist
const clientDir = path.resolve(here, "../../dist");

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(express.json({ limit: "1mb" }));

// Ortak demo verisi herkese açıktır (giriş yok). CORS tüm kaynaklara izin verir;
// burada gizli veri tutulmaz, yalnızca sentetik demo kayıtları saklanır.
const sharedLimiter = rateLimit({ windowMs: 60 * 1000, max: 240, standardHeaders: true, legacyHeaders: false });
app.use("/api/shared", cors({ origin: true }), sharedLimiter, sharedRouter);

const corsOrigin = process.env.CORS_ORIGIN?.split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: corsOrigin && corsOrigin.length ? corsOrigin : false, credentials: true }));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
app.use("/api/auth", authLimiter);

app.get("/health", (_req, res) => res.json({ ok: true, service: "mes-g-api", shared: true }));

app.use("/api/auth", authRouter);
app.use("/api/work-orders", workOrdersRouter);

// Yapay zeka ve otomasyon: LLM anahtarı/n8n adresi yalnızca sunucuda tutulur.
const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
app.use("/api/ai", aiLimiter, aiRouter);
const automationLimiter = rateLimit({ windowMs: 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });
app.use("/api/automation", automationLimiter, automationRouter);

// Arayüz aynı sunucudan yayınlanıyorsa statik dosyaları ve SPA rotalarını sun.
// Ayrı statik site kullanılıyorsa bu klasör yoktur; API normal çalışmaya devam eder.
app.use(express.static(clientDir, { index: false }));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/") || req.path === "/health") return next();
  return res.sendFile(path.join(clientDir, "index.html"), (err) => {
    if (err) next();
  });
});

app.use((_req, res) => res.status(404).json({ error: "Bulunamadı" }));

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`MES-G API listening on ${port}`));
