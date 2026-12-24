export interface CompressImageOptions {
  /** Sisi terpanjang maksimum dalam piksel (default: 1600) */
  maxDimension?: number;
  /** Kualitas WebP dari 0 sampai 1 (default: 0.8) */
  quality?: number;
  /** Lewati kompresi ulang bila file sudah WebP dan <= ukuran ini (default: 100 KB) */
  skipIfSmallerThan?: number;
}

function replaceExtension(filename: string, newExt: string): string {
  const dotIndex = filename.lastIndexOf(".");
  const baseName = dotIndex > 0 ? filename.slice(0, dotIndex) : filename;
  return `${baseName}.${newExt}`;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Gagal membaca file gambar."));
    };

    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function compressImageToWebP(
  file: File,
  options: CompressImageOptions = {}
): Promise<File> {
  const {
    maxDimension = 1600,
    quality = 0.8,
    skipIfSmallerThan = 100 * 1024,
  } = options;

  // Jangan sentuh file non-gambar, GIF animasi, atau SVG
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    file.type === "image/svg+xml"
  ) {
    return file;
  }

  // Jika sudah WebP dan sudah kecil, kembalikan apa adanya
  if (file.type === "image/webp" && file.size <= skipIfSmallerThan) {
    return file;
  }

  const img = await loadImage(file);
  const srcWidth = img.naturalWidth;
  const srcHeight = img.naturalHeight;

  if (!srcWidth || !srcHeight) {
    return file;
  }

  // Pertahankan rasio aspek; jangan perbesar gambar yang sudah kecil
  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  // Jika sudah WebP, dimensi tidak mengecil, dan ukuran wajar, lewati
  if (
    file.type === "image/webp" &&
    scale === 1 &&
    file.size <= skipIfSmallerThan * 2
  ) {
    return file;
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return file;
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await canvasToBlob(canvas, "image/webp", quality);

  // Lepaskan memori canvas
  canvas.width = 0;
  canvas.height = 0;

  // Fallback jika browser lama gagal encode WebP
  if (!blob || blob.type !== "image/webp") {
    return file;
  }

  // Jika tidak diperkecil dan hasil kompresi justru lebih besar, pakai file asli
  if (scale === 1 && blob.size >= file.size) {
    return file;
  }

  return new File([blob], replaceExtension(file.name, "webp"), {
    type: "image/webp",
    lastModified: Date.now(),
  });
}