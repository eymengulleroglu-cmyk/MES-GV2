import { beforeEach, describe, expect, it } from "vitest";
import { store } from "./store";
import { askAi, getAiSnapshot, localAnswer, retrieve } from "./ai";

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

  it("eş anlamlı sözcüklerle de doğru kayıtları bulur", () => {
    const sources = retrieve("arıza", 6);
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.some((s) => s.title.includes("Duruş") || s.detail.toLowerCase().includes("duruş"))).toBe(true);
  });

  it("duruş yanıtı makine ve dakika bilgisi içerir", () => {
    const answer = localAnswer("En çok duruş hangi makinede?");
    expect(answer.mode).toBe("local");
    expect(answer.answer).toContain("dk");
    expect(answer.sources.length).toBeGreaterThan(0);
    expect(answer.followUps.length).toBeGreaterThan(0);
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

  it("genel durum özeti üretir", () => {
    const answer = localAnswer("Genel durum özeti ver");
    expect(answer.answer).toContain("İş emirleri");
    expect(answer.answer).toContain("OEE");
    expect(answer.sources.length).toBeGreaterThan(0);
  });

  it("makine durumlarını üretimde/boşta/duruşta olarak gruplar", () => {
    const answer = localAnswer("Makine durumları nasıl?");
    expect(answer.answer).toContain("Üretimde");
    expect(answer.answer).toContain("Boşta");
    expect(answer.sources.some((s) => s.category === "Makine")).toBe(true);
  });

  it("bakım planlarını periyot bazında listeler", () => {
    const answer = localAnswer("Bakım planları neler?");
    expect(answer.answer.toLowerCase()).toContain("bakım");
    expect(answer.sources.some((s) => s.module === "bakim")).toBe(true);
  });

  it("SPC kartlarını yanıtlar", () => {
    const answer = localAnswer("SPC durumunda sapma var mı?");
    expect(answer.answer).toContain("SPC");
    expect(answer.sources.some((s) => s.module === "spc")).toBe(true);
  });

  it("lot numarası sorulduğunda ilgili lot kaydını getirir", () => {
    const answer = localAnswer("LOT-261124-001 hangi iş emrinde?");
    expect(answer.answer).toContain("LOT-261124-001");
    expect(answer.sources.some((s) => s.module === "lot-takibi")).toBe(true);
  });

  it("alarm sorusunda onay bekleyen alarmları listeler", () => {
    const answer = localAnswer("Kritik alarm var mı?");
    expect(answer.answer.toLowerCase()).toContain("alarm");
    expect(answer.followUps.length).toBeGreaterThan(0);
  });

  it("yardım sorusu örnek konuları gösterir", () => {
    const answer = localAnswer("Neler sorabilirim?");
    expect(answer.answer).toContain("Üretim");
    expect(answer.answer).toContain("RAG nedir?");
  });

  it("canlı özet sayılarını döner", () => {
    const snapshot = getAiSnapshot();
    expect(snapshot.activeOrders).toBeGreaterThanOrEqual(0);
    expect(snapshot.knowledgeDocs).toBeGreaterThan(20);
    expect(snapshot.avgOee).toBeGreaterThan(0);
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
    expect(answer.followUps.length).toBeGreaterThan(0);
  });

  it("konuşma geçmişi verilse de yerel modda yanıt üretir", async () => {
    const answer = await askAi("Peki fire?", [
      { role: "user", text: "Genel durum özeti ver" },
      { role: "assistant", text: "Özet..." },
    ]);
    expect(answer.mode).toBe("local");
    expect(answer.answer.length).toBeGreaterThan(0);
  });
});
