/** Descarga un archivo generado en el navegador (exportar diseño, etc.). */
export function downloadFile(name: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const isImageType = (type: string) => imageTypes.some((mime) => mime === type);
// Deja margen para base64 y JSON en el servidor web. El original se queda en el dispositivo.
const uploadBytes = 720 * 1024;

export function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No pudimos leer el archivo.'));
    reader.readAsDataURL(blob);
  });
}

async function decode(file: Blob) {
  try {
    const bitmap = await createImageBitmap(file);
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return {
        image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      };
    } catch {
      URL.revokeObjectURL(url);
      throw new Error('No se pudo abrir esta imagen. Prueba guardarla como JPG, PNG o WebP.');
    }
  }
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Reduce dimensiones y calidad cuando hace falta, manteniendo la transparencia. */
export async function optimizeImage(file: Blob, maxSide = 1200): Promise<Blob> {
  if (!isImageType(file.type)) throw new Error('Elige una imagen JPG, PNG o WebP.');
  const source = await decode(file);
  const canvas = document.createElement('canvas');
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx || !source.width || !source.height)
      throw new Error('Este dispositivo no pudo preparar la imagen.');
    const largest = Math.max(source.width, source.height);
    const shortest = Math.min(source.width, source.height);
    const start = Math.min(1, maxSide / largest);
    // Si el resultado inicial conserva 360 px por lado, la compresión tampoco los elimina.
    const floor = Math.min(start, 360 / shortest);
    let format: string = 'image/webp';
    for (const scale of new Set([
      start,
      Math.max(floor, start * 0.8),
      Math.max(floor, start * 0.6),
      floor,
    ])) {
      canvas.width = Math.max(1, Math.round(source.width * scale));
      canvas.height = Math.max(1, Math.round(source.height * scale));
      ctx.drawImage(source.image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.88, 0.73, 0.56, 0.4]) {
        const blob = await encode(canvas, format, quality);
        if (blob && isImageType(blob.type) && blob.size > 0 && blob.size <= uploadBytes)
          return blob;
        if (blob?.type === 'image/png') {
          // Algunos navegadores exportan PNG si no pueden codificar WebP. Solo usar JPEG si
          // la imagen es opaca, para conservar fondos transparentes en los logos.
          const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const opaque = !data.some((value, i) => i % 4 === 3 && value !== 255);
          format = opaque ? 'image/jpeg' : 'image/png';
          if (!opaque) break;
        }
      }
    }
    throw new Error(
      'No se pudo optimizar esta imagen en el dispositivo. Intenta exportarla como JPG o elegir otra copia.',
    );
  } finally {
    source.close();
    canvas.width = canvas.height = 1;
  }
}

export async function readImage(file: Blob): Promise<string> {
  return dataUrl(await optimizeImage(file));
}

/** Optimiza las fotos de documentos y PQRS que excederían el límite del adjunto. */
export async function prepareAttachment(file: File, maxAttachmentBytes: number) {
  if (file.type === 'application/pdf' && file.size > maxAttachmentBytes)
    throw new Error(`El PDF supera los ${maxAttachmentBytes / 1024 ** 2} MB.`);
  const optimized = isImageType(file.type) && file.size > maxAttachmentBytes;
  const blob = optimized ? await optimizeImage(file, 2000) : file;
  const extension = blob.type.split('/')[1]?.replace('jpeg', 'jpg');
  const name = optimized ? file.name.replace(/\.[^.]+$/, '') + '.' + extension : file.name;
  return { name, data: await dataUrl(blob), size: blob.size };
}
