import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import Lightbox from 'yet-another-react-lightbox';
import 'yet-another-react-lightbox/styles.css';
import { ArrowRight, BedDouble, Check, Images, Users } from 'lucide-react';
import { TarjetaHabitacion, miniatura } from '../components/hotel/TarjetaHabitacion';
import { Calendario } from '../components/reserva/Calendario';
import { cuartosDe, useCatalogo } from '../context/Catalogo';
import { useTexto } from '../i18n/reserva';
import { disponibilidad } from '../lib/api';
import { pesos } from '../lib/fechas';
import type { Ocupado } from '../lib/tipos';

export function Habitacion() {
  const { id } = useParams();
  const { tx } = useTexto();
  const { habitaciones, enLinea } = useCatalogo();
  const [foto, setFoto] = useState(-1);
  const [ocupados, setOcupados] = useState<Ocupado[]>([]);
  const [fechas, setFechas] = useState({ entrada: '', salida: '' });
  const h = habitaciones.find((x) => x.id === id && x.activa);

  useEffect(() => {
    if (enLinea) disponibilidad().then(setOcupados).catch(() => {});
  }, [enLinea]);

  useEffect(() => {
    if (h) document.title = `${h.nombre} · Casa Baquero`;
    setFechas({ entrada: '', salida: '' });
  }, [h]);

  if (!h) return <Navigate to="/habitaciones" replace />;

  const cuartos = cuartosDe(h);
  const libre = (n: string) => !ocupados.some((o) => cuartos.includes(o.habitacion_id) && o.entrada <= n && n < o.salida);
  const otras = habitaciones.filter((x) => x.activa && x.id !== h.id && x.capacidad >= h.capacidad - 1).slice(0, 3);
  const reservar = `/reservar?hab=${h.id}${fechas.salida ? `&entrada=${fechas.entrada}&salida=${fechas.salida}` : ''}`;

  return (
    <article className="ficha-hab">
      <div className={`container mosaico mosaico--${Math.min(h.fotos.length, 3)}`}>
        {h.fotos.slice(0, 3).map((f, i) => (
          <button key={f} type="button" onClick={() => setFoto(i)}>
            <img src={i === 0 ? f : miniatura(f)} alt={`${h.nombre}, foto ${i + 1}`} loading={i ? 'lazy' : 'eager'} />
          </button>
        ))}
        <button type="button" className="mosaico__todas" onClick={() => setFoto(0)}>
          <Images size={16} /> {tx('verFotos')} ({h.fotos.length})
        </button>
      </div>
      <Lightbox open={foto >= 0} index={foto} close={() => setFoto(-1)} slides={h.fotos.map((src) => ({ src }))} />

      <div className="container ficha-hab__rejilla">
        <div>
          <span className="antetitulo">{h.zona}</span>
          <h1>{h.nombre}</h1>
          <p className="ficha-hab__datos">
            <span><Users size={17} aria-hidden /> {tx('hasta', { n: h.capacidad })}</span>
            <span><BedDouble size={17} aria-hidden /> {h.camas}</span>
          </p>
          <p className="ficha-hab__texto">{h.descripcion}</p>

          <h2>{tx('incluye')}</h2>
          <ul className="comodidades">
            {h.comodidades.map((c) => <li key={c}><Check size={16} aria-hidden /> {c}</li>)}
          </ul>
          <p className="suave">{tx('comunes')}</p>

          <h2>{tx('disponibilidad')}</h2>
          <Calendario
            entrada={fechas.entrada}
            salida={fechas.salida}
            libre={libre}
            onChange={(entrada, salida) => setFechas({ entrada, salida })}
          />
        </div>

        <aside className="tarjeta ficha-hab__tarifas">
          <h2>{tx('tarifas')}</h2>
          <dl className="datos">
            <div><dt>{tx('tempBaja')}</dt><dd>{pesos(h.precio_baja)}</dd></div>
            <div><dt>{tx('tempMedia')}</dt><dd>{pesos(h.precio_media)}</dd></div>
            <div><dt>{tx('tempAlta')}</dt><dd>{pesos(h.precio_alta)}</dd></div>
          </dl>
          <Link to={reservar} className="btn btn--primary btn--ancho">
            {tx('reservar')} <ArrowRight size={16} />
          </Link>
        </aside>
      </div>

      {otras.length > 0 && (
        <section className="container bloque">
          <h2>{tx('habitaciones')}</h2>
          <div className="habitaciones-rejilla">
            {otras.map((o) => <TarjetaHabitacion key={o.id} h={o} />)}
          </div>
        </section>
      )}
    </article>
  );
}
