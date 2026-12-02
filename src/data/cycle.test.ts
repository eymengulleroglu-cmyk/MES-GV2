import { describe, it, expect } from "vitest";
import {
  DEMO_TIME_SCALE,
  DEFAULT_CYCLE_SECONDS,
  cycleSecondsFor,
  formatDuration,
  partsPerTick,
  remainingSeconds,
} from "./cycle";

describe("çevrim süresi", () => {
  it("ürüne göre gerçekçi çevrim süresi verir", () => {
    expect(cycleSecondsFor("Flanş")).toBe(75);
    expect(cycleSecondsFor("Çelik Mil")).toBe(90);
    expect(cycleSecondsFor("Motor Braketi")).toBe(45);
    expect(cycleSecondsFor("Alüminyum Gövde")).toBe(120);
    expect(cycleSecondsFor("Rulman Yatağı")).toBe(60);
  });

  it("kayıttaki açık çevrim süresini ürün varsayılanına tercih eder", () => {
    expect(cycleSecondsFor("Flanş", 30)).toBe(30);
    expect(cycleSecondsFor("Bilinmeyen", 0)).toBe(DEFAULT_CYCLE_SECONDS);
  });

  it("1x hızda parçaları tek tek tamamlar", () => {
    // 75 sn çevrim + 20x demo => saniyede ~0.27 parça
    expect(partsPerTick(75, 1)).toBeCloseTo(DEMO_TIME_SCALE / 75, 5);
    expect(partsPerTick(75, 1)).toBeLessThan(1);
    expect(partsPerTick(75, 2)).toBeLessThan(1);
    // 4x hızda bile tek tikte 20 parça sıçraması olmaz
    expect(partsPerTick(75, 4)).toBeLessThan(2);
  });

  it("kalan süreyi demo hızına göre hesaplar", () => {
    // 750 parça x 75 sn / 20 = 2812,5 sn
    expect(remainingSeconds(750, 75, 1)).toBeCloseTo(2812.5, 1);
    expect(remainingSeconds(750, 75, 4)).toBeCloseTo(703.125, 1);
  });

  it("süreyi okunabilir biçimde yazar", () => {
    expect(formatDuration(45)).toBe("45 sn");
    expect(formatDuration(600)).toBe("~10 dk");
    expect(formatDuration(3900)).toBe("~1 sa 5 dk");
  });
});
