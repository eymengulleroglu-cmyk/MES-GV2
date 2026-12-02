/**
 * Girişsiz Paylaşım Bağlantısı
 * ---------------------------
 * Mevcut tarayıcıdaki mesg-* verilerini sıkıştırıp URL'nin hash bölümüne
 * gömer. Bağlantıyı açan kişi GitHub/giriş olmadan aynı verileri görür.
 * Sunucu veya hesap gerekmez; bağlantının kendisi veriyi taşır.
 *
 * Önemli: Bağlantı her zaman sitenin KÖK adresine (#paylasim=...) işaret eder.
 * Böylece /ayarlar, /uretim/uretim-girisi gibi derin yolların sunucuda
 * karşılanmasına gerek kalmaz; statik barındırmada "NOT FOUND" oluşmaz.
 */

const SHARE_KEY = "paylasim";
const GZIP = "gz.";
const RAW = "raw.";
const MAX_TOKEN_LENGTH = 1_500_000;

interface SharePayload {
  v: 1;
  at: number;
  data: Record<string, string>;
}

export type ShareImportResult =
  | { status: "none" }
  | { status: "ok"; at: number }
  | { status: "error"; message: string };

let lastShareError: string | null = null;

/** Açılışta okunamayan paylaşım bağlantısının nedenini arayüze taşır. */
export function getLastShareError(): string | null {
  return lastShareError;
}

export function clearLastShareError(): void {
  lastShareError = null;
}

function fail(message: string): ShareImportResult {
  lastShareError = message;
  return { status: "error", message };
}

function isDataKey(key: string): boolean {
  return key.startsWith("mesg-") && !key.startsWith("mesg-sync-");
}

function collectData(): Record<string, string> {
  const out: Record<string, string> = {};
  const ls = window.localStorage;
  for (const key of Object.keys(ls).filter(isDataKey).sort()) {
    const value = ls.getItem(key);
    if (value !== null) out[key] = value;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Sohbet uygulamaları `_` karakterini italik işareti sayabildiği için
 * base64url alfabesindeki `-` ve `_` karakterlerini `.` ve `!` ile değiştiririz.
 * Eski bağlantılar (`-`/`_`) da okunmaya devam eder.
 */
function encodeToken(bytes: Uint8Array): string {
  return toBase64Url(bytes).replace(/-/g, ".").replace(/_/g, "!");
}

function decodeToken(token: string): Uint8Array {
  return fromBase64Url(token.replace(/\./g, "-").replace(/!/g, "_"));
}

async function pack(text: string): Promise<string> {
  const canStream = typeof Blob !== "undefined" && typeof Blob.prototype.stream === "function";
  if (typeof CompressionStream !== "undefined" && canStream) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
    const buffer = await new Response(stream).arrayBuffer();
    return GZIP + encodeToken(new Uint8Array(buffer));
  }
  return RAW + encodeToken(new TextEncoder().encode(text));
}

async function unpack(token: string): Promise<string> {
  if (token.startsWith(GZIP)) {
    const canStream = typeof Blob !== "undefined" && typeof Blob.prototype.stream === "function";
    if (typeof DecompressionStream === "undefined" || !canStream) {
      throw new Error("Bu tarayıcı sıkıştırılmış paylaşım bağlantısını açamıyor. Güncel bir tarayıcı deneyin.");
    }
    const bytes = decodeToken(token.slice(GZIP.length));
    const stream = new Blob([bytes.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).text();
  }
  if (token.startsWith(RAW)) {
    return new TextDecoder().decode(decodeToken(token.slice(RAW.length)));
  }
  throw new Error("Paylaşım bağlantısı tanınmadı.");
}

/** Uygulamanın kök adresi: alt yol varsa onu korur, derin rotaları dışarıda bırakır. */
function appRootUrl(): URL {
  const base = import.meta.env.BASE_URL || "/";
  return new URL(base, window.location.origin);
}

/**
 * Yerel/özel ağ adresleri yalnızca aynı bilgisayardan açılabilir.
 * Ayarlar ekranı bu durumda kullanıcıyı uyarır.
 */
export function isLocalOnlyHost(hostname: string = window.location.hostname): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "0.0.0.0") return true;
  if (host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (/^10\./.test(host) || /^192\.168\./.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
  if (host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return true;
  return false;
}

/** Bağlantıyı açan kişinin göreceği URL'yi üretir (her zaman site kökü). */
export async function createShareUrl(): Promise<string> {
  const payload: SharePayload = { v: 1, at: Date.now(), data: collectData() };
  const token = await pack(JSON.stringify(payload));
  if (token.length > MAX_TOKEN_LENGTH) {
    throw new Error("Veri paylaşım bağlantısı için çok büyük. Yedek dosyasını kullanın.");
  }
  const url = appRootUrl();
  url.hash = `${SHARE_KEY}=${token}`;
  return url.toString();
}

async function applyShareToken(token: string): Promise<ShareImportResult> {
  if (!token) return fail("Paylaşım bağlantısında veri bulunamadı.");
  if (token.length > MAX_TOKEN_LENGTH) {
    return fail("Paylaşım bağlantısı çok büyük. Yedek dosyasını kullanın.");
  }

  let text: string;
  try {
    text = await unpack(token);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    if (reason.includes("sıkıştırılmış")) return fail(reason);
    return fail(
      "Paylaşım bağlantısı eksik veya bozulmuş. Bağlantının tamamını kopyaladığınızdan emin olun " +
      "(mesaj uygulamaları çok uzun bağlantıları bölebilir).",
    );
  }

  let parsed: Partial<SharePayload>;
  try {
    parsed = JSON.parse(text) as Partial<SharePayload>;
  } catch {
    return fail("Paylaşım verisi okunamadı. Bağlantı eksik veya bozulmuş olabilir.");
  }

  if (parsed.v !== 1 || !parsed.data || typeof parsed.data !== "object") {
    return fail("Paylaşım verisi geçersiz veya eski biçimde.");
  }

  const clean: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed.data)) {
    if (isDataKey(key) && typeof value === "string") clean[key] = value;
  }
  if (Object.keys(clean).length === 0) return fail("Paylaşım bağlantısı veri içermiyor.");

  const ls = window.localStorage;
  for (const key of Object.keys(ls)) {
    if (isDataKey(key)) ls.removeItem(key);
  }
  for (const [key, value] of Object.entries(clean)) ls.setItem(key, value);

  // Eski GitHub ayarları yeni veriyle birlikte taşınmasın.
  for (const key of Object.keys(ls)) {
    if (key.startsWith("mesg-sync-")) ls.removeItem(key);
  }

  const at = typeof parsed.at === "number" ? parsed.at : Date.now();
  try {
    window.sessionStorage.setItem("mesg-share-applied", String(at));
  } catch { /* yoksay */ }

  lastShareError = null;
  return { status: "ok", at };
}

/** Adreste (hash, sorgu veya yol içinde) paylaşım belirtecini bulur. */
function locateToken(): string | null {
  const rawHash = window.location.hash.replace(/^#/, "");
  if (rawHash) {
    try {
      const fromHash = new URLSearchParams(rawHash).get(SHARE_KEY);
      if (fromHash) return fromHash;
    } catch { /* yoksay */ }
  }

  // Bazı uygulamalar # karakterini %23 yapabilir; sorgu ve yol içinde de ara.
  for (const source of [window.location.search, window.location.pathname]) {
    let decoded = source;
    try { decoded = decodeURIComponent(source); } catch { /* yoksay */ }
    const index = decoded.indexOf(`${SHARE_KEY}=`);
    if (index < 0) continue;
    const candidate = decoded.slice(index + SHARE_KEY.length + 1);
    const match = candidate.match(/^[A-Za-z0-9.!_-]+/);
    if (match) return match[0];
  }
  return null;
}

/** Adreste #paylasim=... varsa içe aktarır. */
export async function applyShareFromUrl(): Promise<ShareImportResult> {
  const token = locateToken();
  if (!token) return { status: "none" };

  const result = await applyShareToken(token);

  // Başarılıysa çağıran sayfayı hash'siz yeniden açar; hatada da dev URL temizlenir
  // ve neden arayüzde gösterilir. Belirteç yol/sorgu içindeyse kök adrese dönülür.
  try {
    const clean = appRootUrl();
    window.history.replaceState(null, "", clean.pathname + clean.search);
  } catch { /* yoksay */ }

  return result;
}

/** Tam bağlantıdan, #paylasim=... parçasından veya çıplak belirteçten veri çıkarır. */
export function extractShareToken(text: string): string | null {
  const value = text.trim();
  if (!value) return null;

  const hashIndex = value.indexOf("#");
  const hash = hashIndex >= 0 ? value.slice(hashIndex + 1) : value;
  try {
    const fromHash = new URLSearchParams(hash).get(SHARE_KEY);
    if (fromHash) return fromHash;
  } catch { /* yoksay */ }

  const marker = `${SHARE_KEY}=`;
  const markerIndex = value.indexOf(marker);
  if (markerIndex >= 0) {
    const rest = value.slice(markerIndex + marker.length).trim();
    if (rest) return rest;
  }

  if (value.startsWith(GZIP) || value.startsWith(RAW)) return value;
  return null;
}

/**
 * Ayarlar ekranındaki "yapıştır ve yükle" alanı için: bağlantı tarayıcıda
 * açılamasa bile veriyi doğrudan içe aktarır.
 */
export async function importShareText(text: string): Promise<ShareImportResult> {
  const token = extractShareToken(text);
  if (!token) {
    return fail("Yapıştırılan metinde paylaşım bağlantısı bulunamadı. Bağlantının tamamını yapıştırın.");
  }
  return applyShareToken(token);
}
