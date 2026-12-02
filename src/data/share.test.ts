import { describe, it, expect, beforeEach } from "vitest";
import {
  applyShareFromUrl,
  clearLastShareError,
  createShareUrl,
  extractShareToken,
  getLastShareError,
  importShareText,
  isLocalOnlyHost,
} from "./share";

describe("girişsiz paylaşım bağlantısı", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    clearLastShareError();
  });

  it("bağlantıyı her zaman site köküne üretir", async () => {
    localStorage.setItem("mesg-data-v7", JSON.stringify({ hello: "world" }));

    const url = await createShareUrl();
    const parsed = new URL(url);

    expect(parsed.pathname).toBe("/");
    expect(parsed.hash.startsWith("#paylasim=gz.") || parsed.hash.startsWith("#paylasim=raw.")).toBe(true);
  });

  it("belirteçte sohbet uygulamalarını bozan _ ve - karakterlerini kullanmaz", async () => {
    localStorage.setItem("mesg-data-v7", "x".repeat(500));

    const token = extractShareToken(await createShareUrl());

    expect(token).not.toBeNull();
    const body = token!.replace(/^(gz|raw)\./, "");
    expect(body).toMatch(/^[A-Za-z0-9.!]+$/);
  });

  it("tam bağlantıdan ve çıplak belirteçten veri aktarır", async () => {
    localStorage.setItem("mesg-data-v7", JSON.stringify({ sürüm: 1 }));
    localStorage.setItem("mesg-mod-v8-siparisler", JSON.stringify([{ orderNo: "PAY-1" }]));
    const link = await createShareUrl();

    localStorage.clear();

    const result = await importShareText(link);
    expect(result.status).toBe("ok");
    expect(getLastShareError()).toBeNull();
    expect(JSON.parse(localStorage.getItem("mesg-data-v7")!)).toEqual({ sürüm: 1 });
    expect(JSON.parse(localStorage.getItem("mesg-mod-v8-siparisler")!)).toEqual([{ orderNo: "PAY-1" }]);
    expect(sessionStorage.getItem("mesg-share-applied")).not.toBeNull();

    localStorage.clear();
    const raw = extractShareToken(link)!;
    expect((await importShareText(raw)).status).toBe("ok");
  });

  it("bozuk/kesik bağlantıda sessiz kalmaz, anlaşılır hata verir", async () => {
    localStorage.setItem("mesg-data-v7", "veri");
    const link = await createShareUrl();
    const token = extractShareToken(link)!;
    const broken = link.replace(token.slice(-12), "");

    const result = await importShareText(broken);

    expect(result.status).toBe("error");
    expect(getLastShareError()).toBeTruthy();
    expect(getLastShareError()).toContain("eksik");
  });

  it("adresteki #paylasim=... verisini içe aktarır", async () => {
    localStorage.setItem("mesg-data-v7", "adres-verisi");
    const link = await createShareUrl();
    const token = extractShareToken(link)!;
    localStorage.clear();
    window.history.replaceState(null, "", `/ayarlar#paylasim=${token}`);

    const result = await applyShareFromUrl();

    expect(result.status).toBe("ok");
    expect(localStorage.getItem("mesg-data-v7")).toBe("adres-verisi");
    expect(window.location.hash).toBe("");
    expect(window.location.pathname).toBe("/");
  });

  it("hash karakteri %23 olarak bozulmuş bağlantıyı da kurtarır", async () => {
    localStorage.setItem("mesg-data-v7", "yuzde-23");
    const link = await createShareUrl();
    const token = extractShareToken(link)!;
    localStorage.clear();
    window.history.replaceState(null, "", `/%23paylasim=${token}`);

    const result = await applyShareFromUrl();

    expect(result.status).toBe("ok");
    expect(localStorage.getItem("mesg-data-v7")).toBe("yuzde-23");
    expect(window.location.pathname).toBe("/");
  });

  it("yerel ve özel ağ adreslerini tanır", () => {
    expect(isLocalOnlyHost("localhost")).toBe(true);
    expect(isLocalOnlyHost("127.0.0.1")).toBe(true);
    expect(isLocalOnlyHost("192.168.1.20")).toBe(true);
    expect(isLocalOnlyHost("10.0.0.5")).toBe(true);
    expect(isLocalOnlyHost("mes-g-live.onrender.com")).toBe(false);
  });
});
