const maxMb = Number(import.meta.env?.VITE_MAX_UPLOAD_MB) || 0;

async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  return blob && blob.size < file.size
    ? new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' })
    : file;
}

// Vercel refuses request bodies over 4.5 MB. Originals are kept whenever they fit.
export async function fitUpload(body, limitMb = maxMb, shrinkFile = shrink) {
  const limit = limitMb * 1024 * 1024;
  const size = (data) => [...data.values()].reduce((sum, value) => sum + (value instanceof Blob ? value.size : new Blob([value]).size), 0);
  if (!limit || size(body) <= limit) return body;
  const smaller = new FormData();
  for (const [key, value] of body.entries()) {
    const isPhoto = value instanceof Blob && value.type.startsWith('image/');
    smaller.append(key, isPhoto ? await shrinkFile(value).catch(() => value) : value);
  }
  if (size(smaller) > limit) throw new Error(`Jumlah saiz lampiran melebihi ${limitMb} MB. Kurangkan bilangan atau saiz fail.`);
  return smaller;
}
