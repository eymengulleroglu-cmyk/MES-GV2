/**
 * Çevrim Süresi (Cycle Time)
 * --------------------------
 * Simülasyondaki her parçanın gerçek üretim süresini tanımlar. Üretim adetleri
 * artık rastgele "20, 34, 36" gibi sıçramaz; her parça çevrim süresi dolunca
 * tek tek tamamlanır.
 *
 * Çevrim süreleri gerçek üretim süreleridir (saniye/parça). Demo izlenebilir
 * kalsın diye zaman DEMO_TIME_SCALE kat hızlandırılır: 1x hızda 1 gerçek
 * saniye ≈ 20 üretim saniyesi demektir.
 */

/** Demo zaman ölçeği: 1x hızda 1 gerçek saniye = 20 üretim saniyesi. */
export const DEMO_TIME_SCALE = 20;

/** Ürünü tanımayan eski kayıtlar için güvenli varsayılan (sn/parça). */
export const DEFAULT_CYCLE_SECONDS = 75;

const CYCLE_BY_PRODUCT: { match: RegExp; seconds: number }[] = [
  { match: /flanş/i, seconds: 75 },
  { match: /çelik mil/i, seconds: 90 },
  { match: /braket/i, seconds: 45 },
  { match: /alüminyum/i, seconds: 120 },
  { match: /rulman/i, seconds: 60 },
];

/** Ürün adından gerçekçi çevrim süresini (sn/parça) döner. */
export function cycleSecondsFor(product: string, explicit?: unknown): number {
  const value = Number(explicit);
  if (Number.isFinite(value) && value > 0) return value;
  const text = String(product ?? "");
  return CYCLE_BY_PRODUCT.find((c) => c.match.test(text))?.seconds ?? DEFAULT_CYCLE_SECONDS;
}

/** Bir tikte (varsayılan 1 sn) tamamlanan parça sayısı (kesirli birikir). */
export function partsPerTick(cycleSeconds: number, speed: number, tickMs = 1000): number {
  const cycle = cycleSeconds > 0 ? cycleSeconds : DEFAULT_CYCLE_SECONDS;
  const safeSpeed = Math.max(1, speed);
  return (tickMs / 1000) * safeSpeed * DEMO_TIME_SCALE / cycle;
}

/** Kalan adetlerin kaç gerçek saniyede biteceğini hesaplar (demo hızıyla). */
export function remainingSeconds(remaining: number, cycleSeconds: number, speed: number): number {
  const cycle = cycleSeconds > 0 ? cycleSeconds : DEFAULT_CYCLE_SECONDS;
  const safeSpeed = Math.max(1, speed);
  return Math.max(0, remaining) * cycle / (DEMO_TIME_SCALE * safeSpeed);
}

/** "~3 sa 12 dk" gibi okunabilir süre metni. */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `~${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `~${hours} sa ${rest} dk` : `~${hours} sa`;
}
