import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { CollabClient, isSyncedKey } from "./collab";

interface FakeDoc {
  key: string;
  value: string;
  revision: number;
  updatedAt: string;
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function fakeServer() {
  const docs = new Map<string, FakeDoc>();
  let clock = Date.now();

  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const now = () => new Date(clock).toISOString();

    if (method === "GET") {
      const since = url.searchParams.get("since");
      const sinceMs = since ? Date.parse(since) : null;
      const list = [...docs.values()].filter((d) => sinceMs === null || Date.parse(d.updatedAt) > sinceMs);
      return jsonResponse({ serverTime: now(), documents: list });
    }

    if (method === "PUT") {
      const body = JSON.parse(String(init?.body)) as {
        documents: { key: string; value: string; baseRevision: number }[];
      };
      const saved: FakeDoc[] = [];
      const conflicts: { key: string; current: FakeDoc | null }[] = [];

      for (const input2 of body.documents) {
        const existing = docs.get(input2.key);
        if (!existing) {
          if (input2.baseRevision !== 0) {
            conflicts.push({ key: input2.key, current: null });
            continue;
          }
          const doc: FakeDoc = { key: input2.key, value: input2.value, revision: 1, updatedAt: now() };
          docs.set(doc.key, doc);
          saved.push(doc);
          continue;
        }
        if (existing.value === input2.value) {
          saved.push(existing);
          continue;
        }
        if (existing.revision !== input2.baseRevision) {
          conflicts.push({ key: input2.key, current: existing });
          continue;
        }
        const updated: FakeDoc = { ...existing, value: input2.value, revision: existing.revision + 1, updatedAt: now() };
        docs.set(updated.key, updated);
        saved.push(updated);
      }

      return jsonResponse({ serverTime: now(), documents: saved, conflicts });
    }

    return jsonResponse({ error: "desteklenmiyor" }, 405);
  };

  return {
    docs,
    fetchMock,
    advance(ms: number) { clock += ms; },
    snapshot(): FakeDoc | undefined { return docs.get("mesg-mod-v8-siparisler"); },
  };
}

const ROWS_KEY = "mesg-mod-v8-siparisler";
const LOCAL_ROWS = JSON.stringify([{ orderNo: "LOCAL-1", customer: "Yerel" }]);

describe("ortak canlı veri istemcisi", () => {
  let server: ReturnType<typeof fakeServer>;
  let client: CollabClient;

  beforeEach(() => {
    localStorage.clear();
    server = fakeServer();
    vi.stubGlobal("fetch", server.fetchMock);
    client = new CollabClient("https://api.test");
  });

  afterEach(() => {
    client.stop();
    vi.unstubAllGlobals();
  });

  it("sadece veri anahtarlarını eşitler, kişisel tercihleri yerelde bırakır", () => {
    expect(isSyncedKey("mesg-mod-v8-siparisler")).toBe(true);
    expect(isSyncedKey("mesg-data-v7")).toBe(true);
    expect(isSyncedKey("mesg-theme")).toBe(false);
    expect(isSyncedKey("mesg-role")).toBe(false);
    expect(isSyncedKey("mesg-collab-client")).toBe(false);
    expect(isSyncedKey("baska-anahtar")).toBe(false);
  });

  it("sunucu boşsa yerel başlangıç verisini yükler", async () => {
    localStorage.setItem(ROWS_KEY, LOCAL_ROWS);
    localStorage.setItem("mesg-theme", "dark");

    const status = await client.start();

    expect(status.state).toBe("live");
    expect(server.snapshot()?.value).toBe(LOCAL_ROWS);
    expect(server.docs.has("mesg-theme")).toBe(false);
  });

  it("sunucuda veri varsa açılışta onu uygular", async () => {
    const remote = JSON.stringify([{ orderNo: "REMOTE-1", customer: "Sunucu" }]);
    server.docs.set(ROWS_KEY, { key: ROWS_KEY, value: remote, revision: 4, updatedAt: new Date().toISOString() });
    localStorage.setItem(ROWS_KEY, LOCAL_ROWS);

    const status = await client.start();

    expect(status.state).toBe("live");
    expect(localStorage.getItem(ROWS_KEY)).toBe(remote);
  });

  it("yerel düzenlemeyi sunucuya yazar", async () => {
    localStorage.setItem(ROWS_KEY, LOCAL_ROWS);
    await client.start();

    const edited = JSON.stringify([{ orderNo: "LOCAL-2", customer: "Düzenlendi" }]);
    localStorage.setItem(ROWS_KEY, edited);
    const status = await client.syncNow();

    expect(status.state).toBe("live");
    expect(server.snapshot()?.value).toBe(edited);
    expect(server.snapshot()?.revision).toBe(2);
  });

  it("sunucudaki daha yeni değişikliği tarayıcıya uygular", async () => {
    localStorage.setItem(ROWS_KEY, LOCAL_ROWS);
    await client.start();

    const remote = JSON.stringify([{ orderNo: "REMOTE-2", customer: "Canlı" }]);
    server.advance(60_000);
    server.docs.set(ROWS_KEY, { key: ROWS_KEY, value: remote, revision: 2, updatedAt: new Date(Date.now() + 60_000).toISOString() });
    const status = await client.syncNow();

    expect(status.state).toBe("live");
    expect(localStorage.getItem(ROWS_KEY)).toBe(remote);
  });

  it("çakışmada sunucudaki daha yeni kaydı korur", async () => {
    localStorage.setItem(ROWS_KEY, LOCAL_ROWS);
    await client.start();

    // Kullanıcı yerelde düzenler.
    localStorage.setItem(ROWS_KEY, JSON.stringify([{ orderNo: "LOCAL-3", customer: "Benim" }]));

    // Başka biri daha sonra sunucuya yazar.
    server.advance(60_000);
    const remote = JSON.stringify([{ orderNo: "REMOTE-3", customer: "Başkası" }]);
    server.docs.set(ROWS_KEY, { key: ROWS_KEY, value: remote, revision: 2, updatedAt: new Date(Date.now() + 60_000).toISOString() });

    const status = await client.syncNow();

    expect(status.state).toBe("live");
    expect(localStorage.getItem(ROWS_KEY)).toBe(remote);
    expect(server.snapshot()?.value).toBe(remote);
  });

  it("sunucu kapalıysa hata durumuna geçer, uygulamayı kilitlemez", async () => {
    vi.stubGlobal("fetch", async () => jsonResponse({ error: "yok" }, 503));

    const status = await client.start();

    expect(status.state).toBe("error");
    expect(status.error).toContain("yok");
  });
});
