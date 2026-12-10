import { useLanguage } from '../context/LanguageContext';
import { ContentPage } from './ContentPage';

export function EventsPage() {
  const { t } = useLanguage();
  const gallery = [
    '/img/salon-2.webp',
    '/img/salon-1.webp',
    '/img/restaurante-2.webp',
  ].map((src, i) => ({ src, alt: `Eventos Casa Baquero ${i + 1}` }));

  return (
    <ContentPage
      config={{
        eyebrow: t.events.eyebrow,
        title: t.events.title,
        subtitle: t.events.subtitle,
        heroImage: '/img/salon-2.webp',
        cta: { label: t.events.cta, to: '/contacto' },
        sections: [
          {
            paragraphs: t.events.paragraphs,
          },
        ],
        gallery,
      }}
    />
  );
}
