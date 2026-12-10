export interface GalleryGroup {
  id: string;
  title: string;
  subtitle: string;
  images: { src: string; alt: string }[];
}

const hotelImages = [
  '/img/entrada-2.webp',
  '/img/piscina-1.webp',
  '/img/salon-1.webp',
  '/img/restaurante-1.webp',
  '/img/piscina-4.webp',
  '/img/salon-2.webp',
  '/img/juegos-1.webp',
  '/img/bbq-1.webp',
  '/img/jardin-2.webp',
  '/img/restaurante-3.webp',
  '/img/cabana-1.webp',
  '/img/entrada-3.webp',
  '/img/salon-3.webp',
  '/img/entrada-2.webp',
];

const llanoImages = [
  '/img/salon-1.webp',
  '/img/restaurante-1.webp',
  '/img/jardin-1.webp',
  '/img/piscina-4.webp',
  '/img/salon-2.webp',
  '/img/juegos-1.webp',
  '/img/bbq-1.webp',
  '/img/jardin-2.webp',
];

const familyImages = [
  '/img/salon-1.webp',
  '/img/restaurante-2.webp',
  '/img/hab-205-1.webp',
  '/img/jardin-3.webp',
  '/img/hab-103-1.webp',
];

function mapImages(paths: string[], prefix: string) {
  return paths.map((src, i) => ({
    src,
    alt: `${prefix} — imagen ${i + 1} | Casa Baquero Villavicencio`,
  }));
}

export const GALLERY_GROUPS: GalleryGroup[] = [
  {
    id: 'casa',
    title: 'La finca y zonas comunes',
    subtitle: 'Piscina, jardines, BBQ y áreas de descanso',
    images: mapImages(hotelImages, 'Instalaciones Casa Baquero'),
  },
  {
    id: 'llano',
    title: 'Paisaje llanero',
    subtitle: 'Cascadas, atardeceres y naturaleza del Meta',
    images: mapImages(llanoImages, 'Llano colombiano'),
  },
  {
    id: 'familia',
    title: 'Experiencias en familia',
    subtitle: 'Celebraciones, parejas y momentos especiales',
    images: mapImages(familyImages, 'Experiencias huéspedes'),
  },
];

export const HOME_GALLERY = mapImages(hotelImages.slice(0, 8), 'Galería principal');
