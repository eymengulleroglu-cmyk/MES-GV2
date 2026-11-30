-- Ortak demo çalışma alanı (girişsiz canlı veri)
CREATE TABLE "SharedDocument" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "clientId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SharedDocument_pkey" PRIMARY KEY ("key")
);

CREATE INDEX "SharedDocument_updatedAt_idx" ON "SharedDocument"("updatedAt");
