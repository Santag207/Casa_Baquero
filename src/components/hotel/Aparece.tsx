/* Aparece suavemente una sola vez al entrar en pantalla. La animación es CSS. */
import { useEffect, useRef, type ReactNode } from 'react';

export function Aparece({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observador = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting || e.boundingClientRect.top < 0) {
          el.dataset.visible = 'true';
          observador.disconnect();
        }
      },
      { rootMargin: '0px 0px -60px 0px' }
    );
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  return <div ref={ref} className={`aparece ${className}`}>{children}</div>;
}
