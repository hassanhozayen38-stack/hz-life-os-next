export async function localImage(file: File, maxDimension = 1400): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('اختر ملف صورة');
  if (file.size > 30_000_000) throw new Error('حجم الصورة يتجاوز 30 ميغابايت');
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.88);
  } finally { image.close(); }
}
