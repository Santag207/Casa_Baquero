/* Ventana emergente con el <dialog> del navegador: atrapa el foco y cierra con Escape. */
import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Ventana({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="ventana"
      aria-label={titulo}
      onClose={cerrar}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
    >
      <div className="ventana__caja">
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="boton-icono" onClick={() => ref.current?.close()} aria-label="Cerrar">
            <X size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
