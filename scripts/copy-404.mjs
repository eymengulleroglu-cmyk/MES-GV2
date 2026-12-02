/**
 * Statik barındırma SPA geri dönüşü
 * --------------------------------
 * GitHub Pages gibi sunucu tarafı yönlendirme yapamayan ortamlarda derin
 * bağlantılar (/ayarlar, /ai-asistan ...) 404 yerine uygulamayı açsın diye
 * derlenmiş index.html dosyasını 404.html olarak da kopyalar.
 *
 * Express sunucusu bu dosyaya ihtiyaç duymaz; zararsızdır.
 */
import { access, copyFile } from "node:fs/promises";
import path from "node:path";

const distDir = path.resolve("dist");
const indexFile = path.join(distDir, "index.html");
const fallbackFile = path.join(distDir, "404.html");

try {
  await access(indexFile);
  await copyFile(indexFile, fallbackFile);
  console.log("404.html oluşturuldu (statik SPA geri dönüşü).");
} catch {
  console.warn("dist/index.html bulunamadı; 404.html oluşturulmadı.");
}
