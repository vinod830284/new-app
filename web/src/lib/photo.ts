/** Same limits as the app's photo picker and the API: ≤ 900×1200, JPEG, ≤ 400 000 data-URI characters. */
const MAX_W = 900;
const MAX_H = 1200;
const MAX_CHARS = 400_000;

export async function fileToJpegDataUri(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) throw new Error('Choose a JPEG or PNG photo.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_W / bitmap.width, MAX_H / bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.7, 0.6, 0.5, 0.4]) {
    const uri = canvas.toDataURL('image/jpeg', quality);
    if (uri.length <= MAX_CHARS) return uri;
  }
  throw new Error('That photo is too large. Try a smaller one.');
}
