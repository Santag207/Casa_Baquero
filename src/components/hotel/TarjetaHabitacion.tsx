import { Link } from 'react-router-dom';
import { ArrowRight, BedDouble, Fan, Snowflake, Users } from 'lucide-react';
import { useTexto } from '../../i18n/reserva';
import { pesos } from '../../lib/fechas';
import type { Habitacion } from '../../lib/tipos';

// eslint-disable-next-line react-refresh/only-export-components
export const miniatura =(foto = '') => (foto.startsWith('/img/') ? foto.replace('.webp', '-s.webp') : foto);

export function TarjetaHabitacion({ h }: { h: Habitacion }) {
  const { tx } = useTexto();
  const aire = h.comodidades.includes('Aire acondicionado');
  return (
    <article className="habitacion">
      <Link to={`/habitaciones/${h.id}`} className="habitacion__foto" tabIndex={-1} aria-hidden>
        <img src={miniatura(h.fotos[0])} alt="" loading="lazy" width={800} height={560} />
        <span className="habitacion__zona">{h.zona}</span>
      </Link>
      <div className="habitacion__cuerpo">
        <h3><Link to={`/habitaciones/${h.id}`}>{h.nombre}</Link></h3>
        <p className="habitacion__resumen">{h.resumen}</p>
        <ul className="habitacion__datos">
          <li><Users size={15} aria-hidden /> {tx('hasta', { n: h.capacidad })}</li>
          <li><BedDouble size={15} aria-hidden /> {h.camas}</li>
          <li>
            {aire ? <Snowflake size={15} aria-hidden /> : <Fan size={15} aria-hidden />}
            {aire ? 'Aire acondicionado' : 'Ventilador'}
          </li>
        </ul>
        <div className="habitacion__pie">
          <p>
            <small>{tx('desde')}</small>
            <strong>{pesos(h.precio_baja)}</strong>
            <small>/ {tx('noche')}</small>
          </p>
          <Link to={`/reservar?hab=${h.id}`} className="btn btn--primary btn--chico">
            {tx('reservar')} <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </article>
  );
}
