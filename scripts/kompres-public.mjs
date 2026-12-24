import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const TARGET_DIR = path.resolve("public");
const MAX_WIDTH = 1920;
const QUALITY = 80;
const MIN_BYTES = 150 * 1024; // hanya konversi file >= 150 KB
const EXTENSIONS = new Set([".jpg", ".jpeg", ".png"]);

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walk(fullPath));
    else results.push(fullPath);
  }
  return results;
}

const files = walk(TARGET_DIR).filter((file) => {
  const ext = path.extname(file).toLowerCase();
  const base = path.basename(file).toLowerCase();
  if (!EXTENSIONS.has(ext)) return false;
  // Biarkan icon, favicon, dan gambar preview Open Graph (WhatsApp/medsos) tetap PNG/JPG
  if (/(favicon|apple-touch-icon|icon-|android-chrome|og-)/.test(base)) {
    return false;
  }
  return fs.statSync(file).size >= MIN_BYTES;
});

if (files.length === 0) {
  console.log("Tidak ada gambar besar (>= 150 KB) untuk dikonversi.");
  process.exit(0);
}

for (const inputPath of files) {
  const outputPath = inputPath.replace(/\.(jpe?g|png)$/i, ".webp");
  if (fs.existsSync(outputPath)) {
    console.log(`LEWATI (sudah ada): ${path.relative(TARGET_DIR, outputPath)}`);
    continue;
  }

  const before = fs.statSync(inputPath).size;
  await sharp(inputPath)
    .rotate() // ikuti orientasi EXIF & bersihkan metadata
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: QUALITY, effort: 5 })
    .toFile(outputPath);

  const after = fs.statSync(outputPath).size;
  const saved = (((before - after) / before) * 100).toFixed(1);
  console.log(
    `${path.relative(TARGET_DIR, inputPath)} (${(before / 1024).toFixed(0)} KB) -> ` +
      `${path.relative(TARGET_DIR, outputPath)} (${(after / 1024).toFixed(0)} KB) [hemat ${saved}%]`
  );
}