/**
 * Foto de perfil del jugador.
 *
 * La imagen que elige el jugador se recorta a un cuadrado, se reduce a 256 px
 * y se guarda como data URL en `localStorage` junto al resto de ajustes.
 *
 * Por qué se procesa en vez de guardar el archivo tal cual: una foto de móvil
 * ronda los 4 MB, y `localStorage` suele tener un límite de 5 MB para TODO el
 * sitio. Guardarla sin tocar reventaría la cuota y, de paso, se perderían los
 * récords. Reducida a 256 px ocupa unos 20 KB.
 */

/** Lado del cuadrado final, en píxeles. */
const LADO = 256;
/** Tamaño máximo razonable del archivo de entrada: 12 MB. */
const MAX_BYTES = 12 * 1024 * 1024;

export class ErrorAvatar extends Error {}

/**
 * Convierte el archivo elegido en una data URL cuadrada y ligera.
 * El recorte es centrado: se queda con el cuadrado del medio de la foto.
 */
export async function procesarAvatar(archivo: File): Promise<string> {
  if (!archivo.type.startsWith('image/')) {
    throw new ErrorAvatar('Ese archivo no es una imagen.');
  }
  if (archivo.size > MAX_BYTES) {
    throw new ErrorAvatar('La imagen pesa demasiado. Prueba con una más pequeña.');
  }

  const url = URL.createObjectURL(archivo);
  try {
    const img = await cargarImagen(url);

    const lienzo = document.createElement('canvas');
    lienzo.width = LADO;
    lienzo.height = LADO;
    const ctx = lienzo.getContext('2d');
    if (!ctx) throw new ErrorAvatar('No se pudo procesar la imagen.');

    // Recorte centrado: tomamos el cuadrado más grande que cabe en la foto.
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - lado) / 2;
    const sy = (img.naturalHeight - lado) / 2;

    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, lado, lado, 0, 0, LADO, LADO);

    // WebP si el navegador lo soporta (pesa menos); si no, JPEG.
    const webp = lienzo.toDataURL('image/webp', 0.85);
    return webp.startsWith('data:image/webp') ? webp : lienzo.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function cargarImagen(url: string): Promise<HTMLImageElement> {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    img.onload = () => resolver(img);
    img.onerror = () => rechazar(new ErrorAvatar('No se pudo leer la imagen.'));
    img.src = url;
  });
}
