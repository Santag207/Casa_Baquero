import { useEffect, useState } from 'react';
import { TarjetaHabitacion } from '../components/hotel/TarjetaHabitacion';
import { useCatalogo } from '../context/Catalogo';
import { useTexto, type Clave } from '../i18n/reserva';

const FILTROS: [Clave, string][] = [
  ['todas', ''],
  ['primerPiso', 'Primer piso'],
  ['segundoPiso', 'Segundo piso'],
  ['cabana', 'Cabaña'],
];

export function Habitaciones() {
  const { tx } = useTexto();
  const { habitaciones } = useCatalogo();
  const [zona, setZona] = useState('');
  const lista = habitaciones.filter((h) => h.activa && (!zona || h.zona === zona));

  useEffect(() => {
    document.title = `${tx('habitaciones')} · Casa Baquero`;
  }, [tx]);

  return (
    <>
      <header className="portada" style={{ backgroundImage: 'url(/img/piscina-2.webp)' }}>
        <div className="container">
          <h1>{tx('habitaciones')}</h1>
          <p>{tx('habitacionesSub')}</p>
        </div>
      </header>
      <section className="container bloque">
        <div className="filtros" role="group">
          {FILTROS.map(([clave, valor]) => (
            <button key={clave} type="button" className={zona === valor ? 'filtro filtro--activo' : 'filtro'} aria-pressed={zona === valor} onClick={() => setZona(valor)}>
              {tx(clave)}
            </button>
          ))}
        </div>
        <div className="habitaciones-rejilla" key={zona}>
          {lista.map((h) => <TarjetaHabitacion key={h.id} h={h} />)}
        </div>
        <p className="suave centrado"><strong>{tx('paraTodos')}:</strong> {tx('comunes')}</p>
      </section>
    </>
  );
}
