import { useLanguage } from '../context/LanguageContext';
import { ContentPage } from './ContentPage';

export function LlanoPage() {
  const { t } = useLanguage();
  const gallery = [
    '/img/salon-1.webp',
    '/img/restaurante-1.webp',
    '/img/jardin-1.webp',
    '/img/piscina-4.webp',
    '/img/salon-2.webp',
    '/img/jardin-2.webp',
  ].map((src, i) => ({ src, alt: `Llano colombiano ${i + 1}` }));

  return (
    <ContentPage
      config={{
        eyebrow: t.llano.eyebrow,
        title: t.llano.title,
        subtitle: t.llano.subtitle,
        heroImage: '/img/jardin-1.webp',
        cta: { label: t.llano.cta, to: '/contacto' },
        sections: [
          {
            heading: t.llano.sectionTitle,
            paragraphs: t.llano.paragraphs,
          },
        ],
        gallery,
      }}
    />
  );
}
