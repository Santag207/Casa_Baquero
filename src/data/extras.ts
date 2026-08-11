export type ExtraCategory = 'gastronomia' | 'decoracion' | 'servicios';

export interface ExtraItem {
  id: string;
  category: ExtraCategory;
  name: string;
  description: string;
  price: number;
  unit: 'unidad' | 'persona' | 'noche';
}

export interface ExtraSelection {
  itemId: string;
  quantity: number;
}

export const EXTRAS: ExtraItem[] = [
  // ── Gastronomía ──
  {
    id: 'desayuno-americano',
    category: 'gastronomia',
    name: 'Desayuno americano',
    description: 'Incluye huevos al gusto, arepa, pan, mantequilla y jugo natural o bebida caliente. Horario: 8:00 a.m. – 10:00 a.m.',
    price: 20000,
    unit: 'persona',
  },
  {
    id: 'almuerzo-ejecutivo',
    category: 'gastronomia',
    name: 'Almuerzo ejecutivo',
    description: 'Porción de fruta o sopa del día, proteína (carne, pollo o pescado), arroz, ensalada (tropical, verde, huerto o vegetales) y acompañante (papa, yuca, plátano al horno/asado o patacón).',
    price: 25000,
    unit: 'persona',
  },
  {
    id: 'cena-ejecutiva',
    category: 'gastronomia',
    name: 'Cena ejecutiva',
    description: 'Porción de fruta o sopa del día, proteína (carne, pollo o pescado), arroz, ensalada (tropical, verde, huerto o vegetales) y acompañante (papa, yuca, plátano al horno/asado o patacón).',
    price: 25000,
    unit: 'persona',
  },
  {
    id: 'ensalada-frutas',
    category: 'gastronomia',
    name: 'Ensalada de frutas',
    description: 'Fresca ensalada de frutas de temporada preparada en casa.',
    price: 30000,
    unit: 'unidad',
  },
  {
    id: 'jugo-natural-leche',
    category: 'gastronomia',
    name: 'Jugo natural (con leche)',
    description: 'Jugo natural de frutas preparado con leche.',
    price: 10000,
    unit: 'unidad',
  },
  {
    id: 'jugo-natural-agua',
    category: 'gastronomia',
    name: 'Jugo natural (con agua)',
    description: 'Jugo natural de frutas preparado con agua.',
    price: 8000,
    unit: 'unidad',
  },
  {
    id: 'limonada-agua',
    category: 'gastronomia',
    name: 'Limonada natural (agua)',
    description: 'Limonada natural preparada con agua.',
    price: 8000,
    unit: 'unidad',
  },
  {
    id: 'limonada-soda',
    category: 'gastronomia',
    name: 'Limonada natural (soda)',
    description: 'Limonada natural preparada con agua con gas.',
    price: 10000,
    unit: 'unidad',
  },
  // ── Decoración ──
  {
    id: 'deco-romantica',
    category: 'decoracion',
    name: 'Decoración romántica',
    description: 'Pétalos de rosa, velas, globos y detalles especiales para una velada inolvidable en pareja.',
    price: 120000,
    unit: 'unidad',
  },
  {
    id: 'deco-cumpleanos',
    category: 'decoracion',
    name: 'Decoración cumpleaños',
    description: 'Globos, confeti, pancarta y un pequeño pastel de bienvenida.',
    price: 80000,
    unit: 'unidad',
  },
  {
    id: 'deco-aniversario',
    category: 'decoracion',
    name: 'Decoración aniversario',
    description: 'Arreglo floral, cena con vino y detalles conmemorativos.',
    price: 100000,
    unit: 'unidad',
  },
  {
    id: 'deco-sorpresa',
    category: 'decoracion',
    name: 'Decoración sorpresa',
    description: 'Decoración personalizada para cualquier ocasión especial. ¡Cuéntanos tu plan!',
    price: 65000,
    unit: 'unidad',
  },
  // ── Servicios ──
  {
    id: 'nido-de-cama',
    category: 'servicios',
    name: 'Nido de cama',
    description: 'Cama adicional desplegable bajo la cama principal. Disponible en habitaciones 202, 203 y 207.',
    price: 60000,
    unit: 'noche',
  },
  {
    id: 'sofa-cama',
    category: 'servicios',
    name: 'Sofá cama',
    description: 'Sofá cama adicional. Disponible en habitación 207.',
    price: 60000,
    unit: 'noche',
  },
  {
    id: 'late-checkout',
    category: 'servicios',
    name: 'Late checkout',
    description: 'Salida extendida hasta las 5:00 p.m. para que disfrutes más de tu último día.',
    price: 50000,
    unit: 'noche',
  },
  {
    id: 'early-checkin',
    category: 'servicios',
    name: 'Early check-in',
    description: 'Ingreso anticipado desde las 10:00 a.m. (sujeto a disponibilidad).',
    price: 40000,
    unit: 'unidad',
  },
  {
    id: 'parrilla-servicio',
    category: 'servicios',
    name: 'Servicio de parrilla',
    description: 'Nuestro personal prepara la parrilla para ti. Incluye acompañamientos.',
    price: 50000,
    unit: 'unidad',
  },
];

export const CATEGORY_LABELS: Record<ExtraCategory, string> = {
  gastronomia: 'Gastronomía',
  decoracion: 'Decoración',
  servicios: 'Servicios adicionales',
};

export const CATEGORY_ICONS: Record<ExtraCategory, string> = {
  gastronomia: '🍽️',
  decoracion: '🎨',
  servicios: '🔧',
};
