// İsteğe bağlı backend bağlantısı.
// - VITE_API_URL tanımlıysa ayrı API adresine bağlanır (eski kurulum).
// - VITE_SHARED_MODE=true ise uygulama kendi sunucusundan yayınlanır; API aynı adrestedir.
// - İkisi de yoksa demo (localStorage) modunda çalışır.
const env = (import.meta as any).env ?? {};
const SAME_ORIGIN_SHARED = env.VITE_SHARED_MODE === "true";
export const API_BASE = env.VITE_API_URL?.replace(/\/$/, "") ?? "";

export function isApiMode(): boolean {
  return Boolean(API_BASE) || SAME_ORIGIN_SHARED;
}

export async function apiFetch(path: string, init?: RequestInit): Promise<any> {
  if (!isApiMode()) throw new Error("API modu kapalı (sunucu adresi tanımlı değil).");
  // Oturum httpOnly cookie ile taşınır; token JS tarafından okunmaz/localStorage'a yazılmaz.
  const res = await fetch(API_BASE + path, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let msg = res.statusText;
    try { const j = await res.json(); msg = j.error ?? msg; } catch { /* yoksay */ }
    throw new Error(msg);
  }
  if (res.status === 204) return null;
  return res.json();
}
