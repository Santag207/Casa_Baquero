import { useLanguage } from '../context/LanguageContext';
import { ContentPage } from './ContentPage';

export function RomanticPage() {
  const { t } = useLanguage();
  const gallery = [
    '/img/salon-1.webp',
    '/img/cabana-1.webp',
    '/img/hab-103-1.webp',
    '/img/jardin-3.webp',
    '/img/hab-205-1.webp',
    '/img/restaurante-2.webp',
  ].map((src, i) => ({ src, alt: `Plan romántico Casa Baquero ${i + 1}` }));

  return (
    <ContentPage
      config={{
        eyebrow: t.romantic.eyebrow,
        title: t.romantic.title,
        subtitle: t.romantic.subtitle,
        heroImage: '/img/hab-103-1.webp',
        cta: { label: t.romantic.cta, to: '/contacto' },
        sections: [
          {
            heading: t.romantic.sectionTitle,
            paragraphs: t.romantic.paragraphs,
          },
        ],
        gallery,
      }}
    />
  );
}
