export type RoomSlug =
  | 'hab-101'
  | 'hab-102'
  | 'hab-103'
  | 'hab-201'
  | 'hab-202'
  | 'hab-203'
  | 'hab-204'
  | 'hab-205'
  | 'hab-206'
  | 'hab-207'
  | 'cabana';

export interface Room {
  slug: RoomSlug;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  summary: string;
  /** Precio temporada baja (base) */
  basePrice: number;
  /** Precio temporada media */
  midPrice: number;
  /** Precio temporada alta */
  highPrice: number;
  maxGuests: number;
  includesBreakfast?: boolean;
  extraGuestNote?: string;
  amenities: string[];
  images: string[];
  heroImage: string;
}

export const ROOMS: Room[] = [
  // ── Planta 1 ──────────────────────────────────────────────────
  {
    slug: 'hab-101',
    name: 'Habitación 101',
    shortName: 'Hab. 101',
    tagline: 'Comodidad para dos',
    summary: 'Habitación doble para 1-2 personas con cama doble, baño privado y ventilador.',
    description:
      'Habitación acogedora en planta baja con cama doble, baño privado, televisión satelital y ventilador. Perfecta para parejas o viajeros individuales que buscan confort a la mejor tarifa.',
    basePrice: 120000,
    midPrice: 130000,
    highPrice: 140000,
    maxGuests: 2,
    amenities: ['Cama doble', 'Baño privado', 'TV satelital', 'Ventilador', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/7507/finca-hotel-casa-baquero-villavicencio-room-standard-1.jpg',
    images: [
      '/media/7507/finca-hotel-casa-baquero-villavicencio-room-standard-1.jpg',
      '/media/14937/finca-hotel-casa-baquero-habitación-doble-standard-2.jpg',
      '/media/14936/finca-hotel-casa-baquero-habitación-doble-standard-1.jpg',
    ],
  },
  {
    slug: 'hab-102',
    name: 'Habitación 102',
    shortName: 'Hab. 102',
    tagline: 'Ideal para grupos de 3',
    summary: 'Habitación triple con cama doble, cama sencilla y baño privado para hasta 3 personas.',
    description:
      'Espaciosa habitación con cama doble y cama sencilla adicional, perfecta para familias pequeñas o grupos de amigos. Cuenta con televisión satelital, ventilador y baño privado.',
    basePrice: 190000,
    midPrice: 200000,
    highPrice: 210000,
    maxGuests: 3,
    amenities: ['Cama doble', 'Cama sencilla', 'Baño privado', 'TV satelital', 'Ventilador', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/29087/finca-hotel-casa-baquero-villavicencio-b16.jpg',
    images: ['/media/29087/finca-hotel-casa-baquero-villavicencio-b16.jpg'],
  },
  {
    slug: 'hab-103',
    name: 'Habitación 103',
    shortName: 'Hab. 103',
    tagline: 'Cama king de 1.60 m',
    summary: 'Habitación doble con cama king de 1.60 m, baño privado y televisión satelital para 1-2 personas.',
    description:
      'Habitación con cama king de 1.60 m, ideal para parejas que buscan mayor amplitud y comodidad. Incluye televisión satelital, ventilador y baño privado con todos los amenities.',
    basePrice: 140000,
    midPrice: 150000,
    highPrice: 160000,
    maxGuests: 2,
    amenities: ['Cama king 1.60 m', 'Baño privado', 'TV satelital', 'Ventilador', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/14938/finca-hotel-casa-baquero-habitación-doble-premiun-galeria-1.jpg',
    images: [
      '/media/14938/finca-hotel-casa-baquero-habitación-doble-premiun-galeria-1.jpg',
      '/media/29082/finca-hotel-casa-baquero-villavicencio-b13.jpg',
    ],
  },
  // ── Planta 2 ──────────────────────────────────────────────────
  {
    slug: 'hab-201',
    name: 'Habitación 201',
    shortName: 'Hab. 201',
    tagline: 'Cuádruple con aire acondicionado',
    summary: 'Habitación para 1-4 personas con 1 cama doble y 2 camas semi-dobles, aire acondicionado y baño privado.',
    description:
      'Amplia habitación en planta alta con 1 cama doble y 2 camas semi-dobles, perfecta para familias de hasta 4 personas. Cuenta con televisión satelital, aire acondicionado y baño privado.',
    basePrice: 300000,
    midPrice: 320000,
    highPrice: 340000,
    maxGuests: 4,
    amenities: ['1 Cama doble', '2 Camas semi-dobles', 'Baño privado', 'TV satelital', 'Aire acondicionado', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/29092/finca-hotel-casa-baquero-villavicencio-b20.jpg',
    images: ['/media/29092/finca-hotel-casa-baquero-villavicencio-b20.jpg'],
  },
  {
    slug: 'hab-202',
    name: 'Habitación 202',
    shortName: 'Hab. 202',
    tagline: 'Con nido de cama opcional',
    summary: 'Habitación para 1-4 personas con cama doble, cama semi-doble, aire acondicionado y nido de cama opcional (+$60.000).',
    description:
      'Confortable habitación con cama doble y cama semi-doble, aire acondicionado, televisión satelital y baño privado. Incluye nido de cama opcional (cama desplegable bajo la cama principal) con costo adicional de $60.000 por noche.',
    basePrice: 230000,
    midPrice: 240000,
    highPrice: 260000,
    maxGuests: 4,
    extraGuestNote: 'Nido de cama opcional: $60.000 adicionales por noche.',
    amenities: ['Cama doble', 'Cama semi-doble', 'Baño privado', 'TV satelital', 'Aire acondicionado', 'Nido de cama opcional', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/29082/finca-hotel-casa-baquero-villavicencio-b13.jpg',
    images: ['/media/29082/finca-hotel-casa-baquero-villavicencio-b13.jpg'],
  },
  {
    slug: 'hab-203',
    name: 'Habitación 203',
    shortName: 'Hab. 203',
    tagline: 'Con nido de cama opcional',
    summary: 'Habitación para 1-4 personas con cama doble, cama semi-doble, aire acondicionado y nido de cama opcional (+$60.000).',
    description:
      'Confortable habitación con cama doble y cama semi-doble, aire acondicionado, televisión satelital y baño privado. Incluye nido de cama opcional (cama desplegable bajo la cama principal) con costo adicional de $60.000 por noche.',
    basePrice: 230000,
    midPrice: 240000,
    highPrice: 260000,
    maxGuests: 4,
    extraGuestNote: 'Nido de cama opcional: $60.000 adicionales por noche.',
    amenities: ['Cama doble', 'Cama semi-doble', 'Baño privado', 'TV satelital', 'Aire acondicionado', 'Nido de cama opcional', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/29081/finca-hotel-casa-baquero-villavicencio-a1.jpg',
    images: ['/media/29081/finca-hotel-casa-baquero-villavicencio-a1.jpg'],
  },
  {
    slug: 'hab-204',
    name: 'Habitación 204',
    shortName: 'Hab. 204',
    tagline: 'Cuádruple con camas 1.20 m',
    summary: 'Habitación para 1-4 personas con 1 cama doble y 2 camas semi-dobles de 1.20 m, aire acondicionado.',
    description:
      'Amplia habitación con 1 cama doble y 2 camas semi-dobles de 1.20 m, televisión satelital, aire acondicionado y baño privado. Perfecta para familias de hasta 4 personas.',
    basePrice: 300000,
    midPrice: 320000,
    highPrice: 340000,
    maxGuests: 4,
    amenities: ['1 Cama doble', '2 Camas semi-dobles 1.20 m', 'Baño privado', 'TV satelital', 'Aire acondicionado', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/29092/finca-hotel-casa-baquero-villavicencio-b20.jpg',
    images: ['/media/29092/finca-hotel-casa-baquero-villavicencio-b20.jpg'],
  },
  {
    slug: 'hab-205',
    name: 'Habitación 205',
    shortName: 'Hab. 205',
    tagline: 'Suite con cama king',
    summary: 'Habitación doble con cama king, aire acondicionado, TV satelital y baño privado para 1-2 personas.',
    description:
      'Habitación premium con cama king, aire acondicionado, televisión satelital y baño privado. La opción más exclusiva para parejas en planta alta.',
    basePrice: 180000,
    midPrice: 190000,
    highPrice: 200000,
    maxGuests: 2,
    amenities: ['Cama king', 'Baño privado', 'TV satelital', 'Aire acondicionado', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/29082/finca-hotel-casa-baquero-villavicencio-b13.jpg',
    images: ['/media/29082/finca-hotel-casa-baquero-villavicencio-b13.jpg'],
  },
  {
    slug: 'hab-206',
    name: 'Habitación 206',
    shortName: 'Hab. 206',
    tagline: 'Familiar para 5',
    summary: 'Habitación para 1-5 personas con cama doble y 3 camas sencillas, aire acondicionado y baño privado.',
    description:
      'La habitación más amplia de la planta alta. Con 1 cama doble y 3 camas sencillas individuales, aire acondicionado, televisión satelital y baño privado. Ideal para familias numerosas o grupos.',
    basePrice: 360000,
    midPrice: 380000,
    highPrice: 400000,
    maxGuests: 5,
    amenities: ['1 Cama doble', '3 Camas sencillas', 'Baño privado', 'TV satelital', 'Aire acondicionado', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/29101/finca-hotel-casa-baquero-villavicencio-b26.jpg',
    images: ['/media/29101/finca-hotel-casa-baquero-villavicencio-b26.jpg'],
  },
  {
    slug: 'hab-207',
    name: 'Habitación 207',
    shortName: 'Hab. 207',
    tagline: 'Suite para 6 con extras opcionales',
    summary: 'Habitación para 1-6 personas con 2 camas dobles, 2 camas sencillas y extras opcionales (nido + sofá cama).',
    description:
      'La habitación más grande de la finca. Cuenta con 2 camas dobles y 2 camas sencillas. Con costo adicional de $60.000 por noche se puede agregar nido de cama (cama bajo la cama principal) y/o sofá cama.',
    basePrice: 460000,
    midPrice: 480000,
    highPrice: 520000,
    maxGuests: 6,
    extraGuestNote: 'Nido de cama y sofá cama opcionales: $60.000 adicionales por noche cada uno.',
    amenities: ['2 Camas dobles', '2 Camas sencillas', 'Nido de cama opcional', 'Sofá cama opcional', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/29101/finca-hotel-casa-baquero-villavicencio-b26.jpg',
    images: ['/media/29101/finca-hotel-casa-baquero-villavicencio-b26.jpg'],
  },
  // ── Cabaña ──────────────────────────────────────────────────
  {
    slug: 'cabana',
    name: 'Cabaña Familiar',
    shortName: 'Cabaña',
    tagline: 'Cabaña independiente para 6',
    summary: 'Cabaña independiente de 2 habitaciones para hasta 6 personas. Cada habitación con cama king y cama de 1 m. Se puede alquilar por habitación o completa.',
    description:
      'La Cabaña Familiar es una edificación independiente con 2 habitaciones, cada una con cama king y cama de 1 metro, televisión satelital, ventilador y baño privado. Se puede alquilar por habitación (hasta 3 personas c/u) o la cabaña completa (hasta 6 personas). Cabaña completa: $360.000 / $380.000 / $400.000. Por habitación: $190.000 / $210.000 / $240.000.',
    basePrice: 360000,
    midPrice: 380000,
    highPrice: 400000,
    maxGuests: 6,
    extraGuestNote: 'Disponible por habitación (hasta 3 pax): $190.000 / $210.000 / $240.000 (baja/media/alta).',
    amenities: ['2 Habitaciones independientes', 'Cama king + cama 1 m por habitación', 'Baño privado por habitación', 'TV satelital', 'Ventilador', 'Wi-Fi', 'Acceso a piscina'],
    heroImage: '/media/46433/finca-hotel-aeropuerto-villavicencio.jpg',
    images: ['/media/46433/finca-hotel-aeropuerto-villavicencio.jpg'],
  },
];

export function getRoom(slug: string): Room | undefined {
  return ROOMS.find((r) => r.slug === slug);
}
