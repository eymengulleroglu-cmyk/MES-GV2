import { beforeEach, describe, expect, it } from "vitest";
import { store } from "./store";
import { askAi, localAnswer, retrieve } from "./ai";

describe("AI Asistan — yerel RAG", () => {
  beforeEach(() => {
    localStorage.clear();
    store.reset();
  });

  it("duruş sorusu için ilgili kayıtları bulur", () => {
    const sources = retrieve("en çok duruş hangi makinede", 6);
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.some((s) => s.title.includes("Duruş") || s.detail.includes("dk"))).toBe(true);
  });

  it("duruş yanıtı makine ve dakika bilgisi içerir", () => {
    const answer = localAnswer("En çok duruş hangi makinede?");
    expect(answer.mode).toBe("local");
    expect(answer.answer).toContain("dk");
    expect(answer.sources.length).toBeGreaterThan(0);
  });

  it("fire sorusunu neden ve miktarla yanıtlar", () => {
    const answer = localAnswer("Fire nedenleri neler?");
    expect(answer.answer).toContain("adet");
    expect(answer.sources.length).toBeGreaterThan(0);
  });

  it("stok sorusunda hammadde kayıtlarını listeler", () => {
    const answer = localAnswer("Hammadde stokları yeterli mi?");
    expect(answer.answer.toLowerCase()).toContain("stok");
    expect(answer.sources.some((s) => s.module === "hammadde")).toBe(true);
  });

  it("OEE sorusunda ortalama ve düşük değerleri verir", () => {
    const answer = localAnswer("OEE durumu nasıl?");
    expect(answer.answer).toContain("%");
    expect(answer.sources.some((s) => s.module === "oee")).toBe(true);
  });

  it("bilinmeyen soruda kaynak veya yönlendirme döner", () => {
    const answer = localAnswer("Bugün hava nasıl?");
    expect(answer.answer.length).toBeGreaterThan(0);
    expect(answer.mode).toBe("local");
  });

  it("LLM yokken askAi yerel modda çalışır", async () => {
    const answer = await askAi("Kalite ölçümlerinde sorun var mı?");
    expect(answer.mode).toBe("local");
    expect(answer.answer.length).toBeGreaterThan(0);
  });
});
