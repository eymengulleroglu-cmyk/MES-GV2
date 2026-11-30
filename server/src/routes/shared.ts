/**
 * Ortak Canlı Veri (girişsiz)
 * ---------------------------
 * Tarayıcıdaki "mesg-*" verilerinin (iş emirleri, modül satırları, denetim
 * kaydı) sunucu kopyasıdır. Herkes okuyabilir/yazabilir; yalnızca sentetik
 * demo verisi saklanır, kişisel veri veya gizli anahtar konmaz.
 *
 * - GET  /api/shared?since=ISO   → değişen belgeleri döner
 * - PUT  /api/shared             → toplu yazar, revizyon çakışmalarını bildirir
 *
 * Çakışma: istemci elindeki revizyonu gönderir. Sunucudaki revizyon daha
 * yeniyse yazma reddedilir ve güncel belge döner; istemci son yazan kazanır
 * mantığıyla karar verir.
 */

import { Router } from "express";
import { z } from "zod";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const router = Router();

const KeySchema = z.string().min(5).max(120).regex(/^mesg-[a-z0-9-]+$/, "Geçersiz veri anahtarı");
const MAX_VALUE = 500_000;
const MAX_TOTAL = 900_000;

const DocumentSchema = z.object({
  key: KeySchema,
  value: z.string().max(MAX_VALUE),
  baseRevision: z.number().int().min(0).max(1_000_000),
});

const PutSchema = z.object({
  documents: z.array(DocumentSchema).min(1).max(50),
  clientId: z.string().max(80).optional(),
});

function toDoc(doc: { key: string; value: string; revision: number; updatedAt: Date }) {
  return { key: doc.key, value: doc.value, revision: doc.revision, updatedAt: doc.updatedAt.toISOString() };
}

router.get("/", async (req, res) => {
  try {
    let since: Date | null = null;
    const raw = typeof req.query.since === "string" ? req.query.since : "";
    if (raw) {
      const parsed = new Date(raw);
      if (!Number.isNaN(parsed.getTime())) since = parsed;
    }

    const rows = await prisma.sharedDocument.findMany({
      where: since ? { updatedAt: { gt: since } } : undefined,
      orderBy: { key: "asc" },
      take: 200,
    });

    return res.json({
      serverTime: new Date().toISOString(),
      documents: rows.map(toDoc),
    });
  } catch (e) {
    console.error("Ortak veri okunamadı:", e);
    return res.status(500).json({ error: "Ortak veri okunamadı." });
  }
});

/** Ortak çalışma alanını temizler (Ayarlar → Verileri Sıfırla). */
router.delete("/", async (_req, res) => {
  try {
    await prisma.sharedDocument.deleteMany({});
    return res.json({ serverTime: new Date().toISOString(), reset: true });
  } catch (e) {
    console.error("Ortak veri sıfırlanamadı:", e);
    return res.status(500).json({ error: "Ortak veri sıfırlanamadı." });
  }
});

router.put("/", async (req, res) => {
  const parsed = PutSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Geçersiz veri", details: parsed.error.flatten() });
  }

  const { documents, clientId } = parsed.data;
  const total = documents.reduce((sum, d) => sum + d.value.length, 0);
  if (total > MAX_TOTAL) {
    return res.status(413).json({ error: "Veri paketi çok büyük." });
  }

  const saved: ReturnType<typeof toDoc>[] = [];
  const conflicts: { key: string; current: ReturnType<typeof toDoc> | null }[] = [];

  try {
    for (const input of documents) {
      const existing = await prisma.sharedDocument.findUnique({ where: { key: input.key } });

      if (!existing) {
        if (input.baseRevision !== 0) {
          conflicts.push({ key: input.key, current: null });
          continue;
        }
        const created = await prisma.sharedDocument.create({
          data: { key: input.key, value: input.value, revision: 1, clientId: clientId ?? null },
        });
        saved.push(toDoc(created));
        continue;
      }

      // Aynı içerik: yazmaya gerek yok, güncel belgeyi onayla.
      if (existing.value === input.value) {
        saved.push(toDoc(existing));
        continue;
      }

      if (existing.revision !== input.baseRevision) {
        conflicts.push({ key: input.key, current: toDoc(existing) });
        continue;
      }

      const updated = await prisma.sharedDocument.update({
        where: { key: input.key },
        data: { value: input.value, revision: existing.revision + 1, clientId: clientId ?? null },
      });
      saved.push(toDoc(updated));
    }

    return res.json({ serverTime: new Date().toISOString(), documents: saved, conflicts });
  } catch (e) {
    console.error("Ortak veri yazılamadı:", e);
    return res.status(500).json({ error: "Ortak veri yazılamadı." });
  }
});

export default router;
