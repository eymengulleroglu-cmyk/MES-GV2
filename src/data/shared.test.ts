import { describe, it, expect, beforeEach } from "vitest";
import { ensureSharedData, moduleStorageKey } from "./shared";
import { MODULES } from "./modules";

describe("ortak başlangıç verisi", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("ilk açılışta tüm modül anahtarlarını doldurur", () => {
    const result = ensureSharedData();
    expect(result.ready).toBe(true);
    expect(result.seededKeys).toBeGreaterThan(20);
    expect(localStorage.getItem("mesg-data-v7")).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(moduleStorageKey("siparisler"))!)).toHaveLength(10);
    expect(JSON.parse(localStorage.getItem(moduleStorageKey("makine-listesi"))!)).toHaveLength(9);
    expect(localStorage.getItem("mesg-audit-log")).toBe("[]");
  });

  it("mevcut kullanıcı kayıtlarını ezmez", () => {
    const key = moduleStorageKey("siparisler");
    const custom = [{ orderNo: "KEEP-1", customer: "Korunacak" }];
    localStorage.setItem(key, JSON.stringify(custom));

    ensureSharedData();

    expect(JSON.parse(localStorage.getItem(key)!)).toEqual(custom);
  });

  it("eski GitHub token ve gist ayarlarını temizler", () => {
    localStorage.setItem("mesg-sync-token", "ghp_test");
    localStorage.setItem("mesg-sync-gist", "abc123");

    ensureSharedData();

    expect(localStorage.getItem("mesg-sync-token")).toBeNull();
    expect(localStorage.getItem("mesg-sync-gist")).toBeNull();
  });

  it("bilinen modül sayısı ile doldurulan anahtar sayısı tutarlı", () => {
    const result = ensureSharedData();
    const moduleCount = Object.keys(MODULES).filter((key) => key !== "denetim-kaydi").length;
    expect(result.seededKeys).toBeGreaterThanOrEqual(moduleCount + 2);
  });
});
