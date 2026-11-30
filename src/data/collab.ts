/**
 * Ortak Canlı Veri (isteğe bağlı sunucu)
 * --------------------------------------
 * VITE_API_URL tanımlıysa tarayıcıdaki "mesg-*" verileri sunucuyla eşitlenir.
 * Böylece farklı kişiler aynı demo verisini görür ve düzenleyebilir.
 *
 * - Sunucu yoksa uygulama eskisi gibi yerel (demo) modda çalışır.
 * - Değişiklikler ~3 saniyede bir yazılır/okunur; giriş veya token gerekmez.
 * - Çakışmada son değişiklik kazanır; kaybolan veri olursa sunucudaki
 *   güncel belge tarayıcıya uygulanır.
 *
 * Yalnızca sentetik demo verisi eşitlenir. Kişisel tercihler (tema, rol,
 * pano düzeni) bu tarayıcıda kalır.
 */

import { API_BASE, isApiMode } from "./api";
import { queryClient } from "./queryClient";
import { notifyExternalChange } from "./simulation";
import { store } from "./store";
import { useEffect, useState } from "react";

export type CollabState = "off" | "connecting" | "live" | "error";

export interface CollabStatus {
  enabled: boolean;
  state: CollabState;
  lastSync: number;
  error: string;
  pending: number;
  docs: number;
}

interface RemoteDoc {
  key: string;
  value: string;
  revision: number;
  updatedAt: string;
}

interface DocInput {
  key: string;
  value: string;
  baseRevision: number;
}

interface PutResponse {
  serverTime?: string;
  documents?: RemoteDoc[];
  conflicts?: { key: string; current: RemoteDoc | null }[];
}

const CLIENT_KEY = "mesg-collab-client";
const LOCAL_ONLY = new Set([
  "mesg-collab-client",
  "mesg-theme",
  "mesg-role",
  "mesg-sidebar-collapsed",
  "mesg-dashboard-layout",
  "mesg-alarm-acks",
]);
const PUSH_MS = 3000;
const RETRY_MS = 12000;
const REQUEST_TIMEOUT = 8000;
// Ücretsiz Render servisi uykudan uyanırken ilk istek uzun sürebilir.
const START_TIMEOUT = 45000;

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isSyncedKey(key: string): boolean {
  return key.startsWith("mesg-") && !key.startsWith("mesg-sync-") && !LOCAL_ONLY.has(key);
}

function makeClientId(): string {
  try {
    return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  } catch {
    return `c-${Date.now().toString(36)}`;
  }
}

function readClientId(): string {
  const ls = storage();
  if (!ls) return makeClientId();
  const existing = ls.getItem(CLIENT_KEY);
  if (existing) return existing;
  const id = makeClientId();
  try { ls.setItem(CLIENT_KEY, id); } catch { /* yoksay */ }
  return id;
}

let currentStatus: CollabStatus = {
  enabled: false,
  state: "off",
  lastSync: 0,
  error: "",
  pending: 0,
  docs: 0,
};
const statusListeners = new Set<(s: CollabStatus) => void>();

function emitStatus(): void {
  const snapshot = { ...currentStatus };
  statusListeners.forEach((fn) => {
    try { fn(snapshot); } catch { /* yoksay */ }
  });
  try {
    window.dispatchEvent(new CustomEvent("mesg-collab-status"));
  } catch { /* yoksay */ }
}

export function getCollabStatus(): CollabStatus {
  return { ...currentStatus };
}

export function subscribeCollabStatus(fn: (s: CollabStatus) => void): () => void {
  statusListeners.add(fn);
  return () => statusListeners.delete(fn);
}

export class CollabClient {
  private baseUrl: string;
  private clientId: string;
  private remote = new Map<string, RemoteDoc>();
  private lastSent = new Map<string, string>();
  private pendingAt = new Map<string, number>();
  private since = "";
  private running = false;
  private busy = false;
  private timer: number | null = null;

  constructor(baseUrl: string, clientId?: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, "").replace(/\/api$/, "");
    this.clientId = clientId ?? readClientId();
  }

  getStatus(): CollabStatus {
    return { ...currentStatus };
  }

  private setStatus(patch: Partial<CollabStatus>): void {
    currentStatus = { ...currentStatus, ...patch };
    emitStatus();
  }

  /** Sorgu ile yanıt arasındaki yarışı kaçırmamak için 5 sn geriden başlat. */
  private setSince(serverTime: unknown): void {
    if (typeof serverTime !== "string") return;
    const ms = Date.parse(serverTime);
    this.since = Number.isFinite(ms) ? new Date(ms - 5000).toISOString() : serverTime;
  }

  private lsGet(key: string): string | null {
    const ls = storage();
    if (!ls) return null;
    try { return ls.getItem(key); } catch { return null; }
  }

  private lsSet(key: string, value: string): void {
    const ls = storage();
    if (!ls) return;
    try { ls.setItem(key, value); } catch { /* yoksay */ }
  }

  private async request(path: string, init?: RequestInit, timeoutMs = REQUEST_TIMEOUT): Promise<any> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(this.baseUrl + path, {
        ...init,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(init?.headers ?? {}),
        },
      });
      const text = await res.text();
      let body: any = null;
      try { body = text ? JSON.parse(text) : null; } catch { body = null; }
      if (!res.ok) {
        const error = new Error(body?.error ?? `Sunucu hatası (${res.status})`);
        (error as Error & { status?: number }).status = res.status;
        throw error;
      }
      return body;
    } finally {
      window.clearTimeout(timer);
    }
  }

  private collectLocal(): { key: string; value: string }[] {
    const ls = storage();
    if (!ls) return [];
    const out: { key: string; value: string }[] = [];
    try {
      for (const key of Object.keys(ls)) {
        if (!isSyncedKey(key)) continue;
        const value = ls.getItem(key);
        if (value !== null) out.push({ key, value });
      }
    } catch { /* yoksay */ }
    return out;
  }

  private collectPending(): DocInput[] {
    const out: DocInput[] = [];
    for (const { key, value } of this.collectLocal()) {
      const known = this.remote.get(key);
      if (this.lastSent.get(key) === value || known?.value === value) {
        this.lastSent.set(key, value);
        this.pendingAt.delete(key);
        continue;
      }
      if (!this.pendingAt.has(key)) this.pendingAt.set(key, Date.now());
      out.push({ key, value, baseRevision: known?.revision ?? 0 });
    }
    this.setStatus({ pending: out.length });
    return out;
  }

  private acceptDoc(doc: RemoteDoc): void {
    this.remote.set(doc.key, doc);
    this.lastSent.set(doc.key, doc.value);
    this.pendingAt.delete(doc.key);
  }

  private afterRemoteApply(keys: string[]): void {
    if (!keys.length) return;
    store.reloadFromStorage();
    notifyExternalChange(keys);
    queryClient.invalidateQueries();
    try {
      window.dispatchEvent(new CustomEvent("mesg-remote-updated", { detail: keys }));
    } catch { /* yoksay */ }
  }

  /** Sunucudaki belgeleri uygular; yerelde daha yeni bekleyen değişiklik varsa onu korur. */
  private applyRemote(docs: RemoteDoc[]): string[] {
    const changed: string[] = [];
    for (const doc of docs) {
      if (!doc || !isSyncedKey(doc.key) || typeof doc.value !== "string") continue;
      this.remote.set(doc.key, doc);

      const local = this.lsGet(doc.key);
      if (local === doc.value) {
        this.acceptDoc(doc);
        continue;
      }

      const detectedAt = this.pendingAt.get(doc.key);
      const remoteAt = Date.parse(doc.updatedAt);
      if (detectedAt && Number.isFinite(remoteAt) && detectedAt > remoteAt) {
        // Yerel değişiklik daha yeni: yazma sırasında kazanacak, şimdilik dokunma.
        continue;
      }

      this.lsSet(doc.key, doc.value);
      this.acceptDoc(doc);
      changed.push(doc.key);
    }

    this.setStatus({ docs: this.remote.size });
    this.afterRemoteApply(changed);
    return changed;
  }

  private async pushDocs(inputs: DocInput[]): Promise<void> {
    let queue = inputs;
    let changed: string[] = [];

    for (let attempt = 0; attempt < 2 && queue.length > 0; attempt += 1) {
      const res = (await this.request("/api/shared", {
        method: "PUT",
        body: JSON.stringify({ clientId: this.clientId, documents: queue }),
      })) as PutResponse;

      for (const doc of res.documents ?? []) this.acceptDoc(doc);

      const conflicts = res.conflicts ?? [];
      if (conflicts.length === 0) break;

      const retry: DocInput[] = [];
      for (const conflict of conflicts) {
        const submitted = queue.find((d) => d.key === conflict.key);
        if (!submitted) continue;
        const current = conflict.current;

        if (!current) {
          retry.push({ key: submitted.key, value: submitted.value, baseRevision: 0 });
          continue;
        }

        this.remote.set(current.key, current);
        if (current.value === submitted.value) {
          this.acceptDoc(current);
          continue;
        }

        const submittedAt = this.pendingAt.get(submitted.key) ?? Date.now();
        const currentAt = Date.parse(current.updatedAt);
        if (Number.isFinite(currentAt) && submittedAt <= currentAt) {
          // Sunucudaki değişiklik daha yeni: onu uygula.
          this.lsSet(current.key, current.value);
          this.acceptDoc(current);
          changed.push(current.key);
        } else {
          retry.push({ key: submitted.key, value: submitted.value, baseRevision: current.revision });
        }
      }
      queue = retry;
    }

    this.afterRemoteApply(changed);
    this.setStatus({ docs: this.remote.size, pending: queue.length });
  }

  async start(): Promise<CollabStatus> {
    // Ayrı API adresi yoksa aynı adresteki /api/shared kullanılır (tek servis modu).
    if (!this.baseUrl && !isApiMode()) {
      this.setStatus({ enabled: false, state: "off" });
      return this.getStatus();
    }
    if (this.running) return this.getStatus();

    this.running = true;
    this.setStatus({ enabled: true, state: "connecting", error: "" });

    try {
      const res = await this.request("/api/shared", { method: "GET" }, START_TIMEOUT);
      const docs = (res?.documents ?? []) as RemoteDoc[];
      this.setSince(res?.serverTime);
      this.setStatus({ docs: docs.length });

      if (docs.length === 0) {
        // Sunucu boş: bu tarayıcıdaki ortak başlangıç verisini yükle.
        const initial = this.collectLocal()
          .slice(0, 50)
          .map((d) => ({ key: d.key, value: d.value, baseRevision: 0 }));
        if (initial.length > 0) await this.pushDocs(initial);
      } else {
        this.applyRemote(docs);
        const remoteKeys = new Set(docs.map((d) => d.key));
        const extras = this.collectLocal()
          .filter((d) => !remoteKeys.has(d.key))
          .slice(0, 50)
          .map((d) => ({ key: d.key, value: d.value, baseRevision: 0 }));
        if (extras.length > 0) await this.pushDocs(extras);
      }

      this.setStatus({ state: "live", lastSync: Date.now(), error: "" });
      this.schedule(PUSH_MS);
    } catch (e) {
      this.fail(e);
    }

    return this.getStatus();
  }

  private fail(e: unknown): void {
    const aborted = e instanceof Error && (e.name === "AbortError" || /abort/i.test(e.message));
    const message = aborted
      ? "Sunucu yanıt vermedi — ücretsiz sunucu uykuda olabilir, yeniden deneniyor."
      : e instanceof Error
        ? e.message
        : "Ortak veri sunucusuna ulaşılamadı.";
    this.setStatus({ state: "error", error: message, lastSync: Date.now() });
    this.schedule(RETRY_MS);
  }

  private schedule(ms: number): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = null;
      if (!this.running) return;
      void this.syncNow();
    }, ms);
  }

  async syncNow(): Promise<CollabStatus> {
    if ((!this.baseUrl && !isApiMode()) || this.busy) return this.getStatus();
    this.busy = true;

    try {
      const pending = this.collectPending();
      if (pending.length > 0) await this.pushDocs(pending.slice(0, 50));

      const query = this.since ? `?since=${encodeURIComponent(this.since)}` : "";
      const res = await this.request(`/api/shared${query}`, { method: "GET" });
      const docs = (res?.documents ?? []) as RemoteDoc[];
      this.applyRemote(docs);
      this.setSince(res?.serverTime);

      this.setStatus({ state: "live", lastSync: Date.now(), error: "" });
      this.schedule(PUSH_MS);
    } catch (e) {
      this.fail(e);
    } finally {
      this.busy = false;
    }

    return this.getStatus();
  }

  stop(): void {
    this.running = false;
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.setStatus({ state: "off" });
  }

  /** Ortak çalışma alanındaki tüm belgeleri siler (sıfırlama). */
  async resetRemote(): Promise<void> {
    if (!this.baseUrl && !isApiMode()) return;
    try {
      await this.request("/api/shared", { method: "DELETE" });
      this.remote.clear();
      this.lastSent.clear();
      this.pendingAt.clear();
      this.since = "";
      this.setStatus({ docs: 0, pending: 0, lastSync: Date.now() });
    } catch (e) {
      this.fail(e);
      throw e;
    }
  }
}

export const collab = new CollabClient(API_BASE);

export async function startCollab(): Promise<CollabStatus> {
  if (!isApiMode()) {
    currentStatus = { ...currentStatus, enabled: false, state: "off" };
    return getCollabStatus();
  }
  return collab.start();
}

export async function syncCollabNow(): Promise<CollabStatus> {
  if (!isApiMode()) return getCollabStatus();
  return collab.syncNow();
}

/** Ayarlar → Verileri Sıfırla: sunucudaki ortak kopyayı da temizler. */
export async function resetCollab(): Promise<void> {
  if (!isApiMode()) return;
  await collab.resetRemote();
}

/** Ayarlar ekranındaki canlı durum rozeti için. */
export function useCollabStatus(): CollabStatus {
  const [status, setStatus] = useState<CollabStatus>(getCollabStatus);
  useEffect(() => subscribeCollabStatus(setStatus), []);
  return status;
}

/**
 * Store'u doğrudan okuyan sayfaların ortak veri değişince yeniden çizilmesi için.
 * Değer kullanılmaz; bileşen her uzak güncellemede yeniden render edilir.
 */
export function useRemoteVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const handler = () => setVersion((v) => v + 1);
    window.addEventListener("mesg-remote-updated", handler);
    return () => window.removeEventListener("mesg-remote-updated", handler);
  }, []);
  return version;
}
