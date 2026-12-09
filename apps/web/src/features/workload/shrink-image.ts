const MAX_EDGE = 1920;
const SKIP_BELOW_BYTES = 1_500_000;

/**
 * Foto kamera bisa melebihi batas upload, jadi diperkecil di perangkat.
 * Bila gagal, file asli dikirim dan server yang memutuskan.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (file.size <= SKIP_BELOW_BYTES) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.82),
    );
    return blob ? new File([blob], 'defect.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}
