/**
 * Ortak Başlangıç Verisi
 * ----------------------
 * Uygulama GitHub token'ı veya giriş istemeden açılır. İlk ziyarette tüm
 * modüllerin varsayılan (sentetik demo) kayıtları tarayıcıya yazılır; böylece
 * başka bir kişi adresi açtığında pano ve modüller dolu görünür.
 *
 * - Mevcut kullanıcı verileri asla ezilmez; yalnızca eksik anahtarlar doldurulur.
 * - Eski GitHub Gist senkronizasyon ayarları ve token'ı temizlenir.
 * - Güncel verileri başka bir tarayıcıya taşımak için `share.ts` kullanılır.
 */

import { MODULES } from "./modules";
import { store } from "./store";

const SHARED_VERSION = "2026-11-30";
const K_AUDIT = "mesg-audit-log";

export interface SharedStatus {
  ready: boolean;
  seededKeys: number;
  version: string;
}

let status: SharedStatus = { ready: false, seededKeys: 0, version: SHARED_VERSION };

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Eski GitHub Gist ayarlarını kaldır; veri anahtarlarına dokunmaz. */
export function clearLegacySync(): void {
  const ls = storage();
  if (!ls) return;
  for (const key of Object.keys(ls)) {
    if (key.startsWith("mesg-sync-")) ls.removeItem(key);
  }
}

/** Bir modülün localStorage anahtarını döner (denetim kaydı farklı anahtar kullanır). */
export function moduleStorageKey(moduleKey: string): string {
  return moduleKey === "denetim-kaydi" ? K_AUDIT : "mesg-mod-v8-" + moduleKey;
}

/**
 * Eksik modül verilerini ortak başlangıç verisiyle doldurur.
 * Var olan kayıtlar korunur; işlem tekrar çalıştırılabilir.
 */
export function ensureSharedData(): SharedStatus {
  const ls = storage();
  if (!ls) return { ...status };

  clearLegacySync();

  let seededKeys = 0;
  const writeIfMissing = (key: string, value: string) => {
    if (ls.getItem(key) !== null) return;
    ls.setItem(key, value);
    seededKeys += 1;
  };

  try {
    // İş merkezleri / iş emirleri / duruş / fire verisi store tarafından yönetilir.
    store.ensureSeed();
    if (ls.getItem("mesg-data-v7") !== null) seededKeys += 1;

    for (const [key, config] of Object.entries(MODULES)) {
      if (key === "denetim-kaydi") continue;
      writeIfMissing(moduleStorageKey(key), JSON.stringify(config.rows));
    }
    writeIfMissing(K_AUDIT, "[]");
  } catch {
    // Depolama kapalı/limitli olsa bile uygulama varsayılan verilerle açılabilir.
  }

  status = { ready: true, seededKeys, version: SHARED_VERSION };
  try {
    window.dispatchEvent(new CustomEvent("mesg-shared-status"));
  } catch {
    /* yoksay */
  }
  return { ...status };
}

export function getSharedStatus(): SharedStatus {
  return { ...status };
}

/** Uygulama açılışında bir kez çağrılır. */
export function startSharedData(): SharedStatus {
  if (status.ready) return getSharedStatus();
  return ensureSharedData();
}
