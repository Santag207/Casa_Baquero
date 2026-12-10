/**
 * Todas las imágenes viven en la propia página (carpeta public).
 * El ancho y alto se aceptan por compatibilidad: las fotos ya vienen optimizadas.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function media(path: string, width?: number, _height?: number): string {
  if (path.startsWith('http')) return path;
  const local = path.startsWith('/') ? path : `/${path}`;
  // Para cuadros pequeños usa la versión liviana de cada foto.
  if (width && width <= 800 && local.startsWith('/img/') && !local.endsWith('-s.webp')) {
    return local.replace('.webp', '-s.webp');
  }
  return local;
}
