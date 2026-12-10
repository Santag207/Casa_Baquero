/* Calendario del hotel: una fila por habitación, una columna por día. */
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useCatalogo } from '../../context/Catalogo';
import { ocupacion } from '../../lib/api';
import { fechaCorta, hoyISO, noches, sumarDias } from '../../lib/fechas';
import { NOMBRE_CANAL, type Bloque } from '../../lib/tipos';
import { NuevaReserva } from '../NuevaReserva';

const DIAS = 21;

export function Calendario() {
  const { habitaciones } = useCatalogo();
  const navegar = useNavigate();
  const hoy = hoyISO();
  const [desde, setDesde] = useState(sumarDias(hoy, -2));
  const [bloques, setBloques] = useState<Bloque[]>([]);
  const [error, setError] = useState('');
  const [nueva, setNueva] = useState<{ habitacion?: string; entrada?: string } | null>(null);
  const hasta = sumarDias(desde, DIAS);
  const dias = Array.from({ length: DIAS }, (_, i) => sumarDias(desde, i));
  const cuartos = habitaciones.filter((h) => h.activa && !h.componentes.length);

  const cargar = useCallback(async () => {
    try {
      setBloques(await ocupacion(desde, sumarDias(desde, DIAS)));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar.');
    }
  }, [desde]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <div>
      <div className="titulo-fila">
        <h2>{fechaCorta(desde)} – {fechaCorta(sumarDias(hasta, -1))}</h2>
        <div className="botones">
          <button type="button" className="boton-icono" onClick={() => setDesde(sumarDias(desde, -14))} aria-label="Dos semanas antes"><ChevronLeft size={18} /></button>
          <button type="button" className="btn btn--outline btn--chico" onClick={() => setDesde(sumarDias(hoy, -2))}>Hoy</button>
          <button type="button" className="boton-icono" onClick={() => setDesde(sumarDias(desde, 14))} aria-label="Dos semanas después"><ChevronRight size={18} /></button>
          <button type="button" className="btn btn--primary btn--chico" onClick={() => setNueva({})}><Plus size={16} /> Reserva o bloqueo</button>
        </div>
      </div>
      {error && <p className="aviso aviso--error">{error}</p>}

      <div className="linea-tiempo" style={{ '--dias': DIAS } as React.CSSProperties}>
        <div className="lt__fila lt__fila--cabeza">
          <span className="lt__nombre" />
          {dias.map((d) => (
            <span key={d} className={d === hoy ? 'lt__dia lt__dia--hoy' : 'lt__dia'}>
              <small>{new Intl.DateTimeFormat('es-CO', { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))}</small>
              {Number(d.slice(8))}
            </span>
          ))}
        </div>
        {cuartos.map((h) => (
          <div key={h.id} className="lt__fila">
            <span className="lt__nombre">{h.nombre.replace('Habitación ', '').replace('Cabaña · habitación ', 'Cabaña ')}</span>
            {dias.map((d, i) => (
              <button
                key={d}
                type="button"
                className={d === hoy ? 'lt__celda lt__celda--hoy' : 'lt__celda'}
                style={{ gridColumn: i + 2 }}
                aria-label={`Reservar ${h.nombre} el ${d}`}
                onClick={() => setNueva({ habitacion: h.id, entrada: d })}
                disabled={d < sumarDias(hoy, -1)}
              />
            ))}
            {bloques.filter((b) => b.habitacion_id === h.id).map((b) => {
              const inicio = Math.max(0, noches(desde, b.entrada));
              const fin = Math.min(DIAS, noches(desde, b.salida));
              if (fin <= inicio) return null;
              return (
                <button
                  key={b.id}
                  type="button"
                  className={`lt__barra canal--${b.es_bloqueo ? 'bloqueo' : b.canal} ${b.estado === 'pendiente' || b.estado === 'en_revision' ? 'lt__barra--pendiente' : ''}`}
                  style={{ gridColumn: `${inicio + 2} / ${fin + 2}` }}
                  title={`${b.nombre} · ${fechaCorta(b.entrada)} → ${fechaCorta(b.salida)} · ${b.es_bloqueo ? 'Bloqueo' : NOMBRE_CANAL[b.canal]}`}
                  onClick={() => !b.es_bloqueo && navegar(`/recepcion/${b.qr}`)}
                >
                  {b.nombre}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <ul className="leyenda">
        {(['web', 'whatsapp', 'presencial', 'booking', 'airbnb'] as const).map((c) => (
          <li key={c}><i className={`canal--${c}`} /> {NOMBRE_CANAL[c]}</li>
        ))}
        <li><i className="canal--bloqueo" /> Bloqueo</li>
        <li><i className="lt__barra--pendiente canal--web" /> Sin confirmar</li>
      </ul>

      {nueva && <NuevaReserva admin inicial={nueva} cerrar={() => setNueva(null)} hecho={() => void cargar()} />}
    </div>
  );
}
