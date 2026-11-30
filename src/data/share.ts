/**
 * Girişsiz Paylaşım Bağlantısı
 * ---------------------------
 * Mevcut tarayıcıdaki mesg-* verilerini sıkıştırıp URL'nin hash bölümüne
 * gömer. Bağlantıyı açan kişi GitHub/giriş olmadan aynı verileri görür.
 * Sunucu veya hesap gerekmez; bağlantının kendisi veriyi taşır.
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

async function pack(text: string): Promise<string> {
  if (typeof CompressionStream !== "undefined") {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
    const buffer = await new Response(stream).arrayBuffer();
    return GZIP + toBase64Url(new Uint8Array(buffer));
  }
  return RAW + toBase64Url(new TextEncoder().encode(text));
}

async function unpack(token: string): Promise<string> {
  if (token.startsWith(GZIP)) {
    if (typeof DecompressionStream === "undefined") throw new Error("Tarayıcı sıkıştırılmış bağlantıyı açamıyor.");
    const bytes = fromBase64Url(token.slice(GZIP.length));
    const stream = new Blob([bytes.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).text();
  }
  if (token.startsWith(RAW)) {
    return new TextDecoder().decode(fromBase64Url(token.slice(RAW.length)));
  }
  throw new Error("Paylaşım bağlantısı tanınmadı.");
}

/** Bağlantıyı açan kişinin göreceği URL'yi üretir. */
export async function createShareUrl(): Promise<string> {
  const payload: SharePayload = { v: 1, at: Date.now(), data: collectData() };
  const token = await pack(JSON.stringify(payload));
  if (token.length > MAX_TOKEN_LENGTH) {
    throw new Error("Veri paylaşım bağlantısı için çok büyük. Yedek dosyasını kullanın.");
  }
  const url = new URL(window.location.href);
  url.hash = `${SHARE_KEY}=${token}`;
  return url.toString();
}

/**
 * Adreste paylaşım verisi varsa içe aktarır. Başarılıysa true döner;
 * çağıran taraf sayfayı bir kez yenileyerek bellekteki verileri tazeler.
 */
export async function applyShareFromUrl(): Promise<boolean> {
  const rawHash = window.location.hash.replace(/^#/, "");
  if (!rawHash) return false;

  const token = new URLSearchParams(rawHash).get(SHARE_KEY);
  if (!token) return false;

  try {
    if (token.length > MAX_TOKEN_LENGTH) throw new Error("Bağlantı çok büyük.");
    const parsed = JSON.parse(await unpack(token)) as Partial<SharePayload>;
    if (parsed.v !== 1 || !parsed.data || typeof parsed.data !== "object") {
      throw new Error("Paylaşım verisi geçersiz.");
    }

    const clean: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed.data)) {
      if (isDataKey(key) && typeof value === "string") clean[key] = value;
    }
    if (Object.keys(clean).length === 0) throw new Error("Paylaşım verisi boş.");

    const ls = window.localStorage;
    for (const key of Object.keys(ls)) {
      if (isDataKey(key)) ls.removeItem(key);
    }
    for (const [key, value] of Object.entries(clean)) ls.setItem(key, value);

    // Eski GitHub ayarları yeni veriyle birlikte taşınmasın.
    for (const key of Object.keys(ls)) {
      if (key.startsWith("mesg-sync-")) ls.removeItem(key);
    }
    try {
      window.sessionStorage.setItem("mesg-share-applied", String(parsed.at ?? Date.now()));
    } catch { /* yoksay */ }
    return true;
  } catch {
    return false;
  } finally {
    // Başarılıysa çağıran sayfayı hash'siz yeniden açar; hata olsa da URL temiz kalır.
    try {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch { /* yoksay */ }
  }
}
