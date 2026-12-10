/* El día de un vistazo: quién llega, quién sale y cómo está cada cuarto. */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { marcarLimpieza, tablero } from '../../lib/api';
import { fechaCorta, fechaLarga, pesos } from '../../lib/fechas';
import { NOMBRE_CANAL, NOMBRE_LIMPIEZA, type Limpieza, type Tablero, type Turno } from '../../lib/tipos';
import { NuevaReserva } from '../NuevaReserva';

export function Hoy({ admin }: { admin: boolean }) {
  const [t, setT] = useState<Tablero | null>(null);
  const [error, setError] = useState('');
  const [nueva, setNueva] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setT(await tablero());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar.');
    }
  }, []);

  useEffect(() => {
    void cargar();
    const cada = window.setInterval(() => void cargar(), 60_000);
    const alVolver = () => document.visibilityState === 'visible' && void cargar();
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.clearInterval(cada);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [cargar]);

  const limpiar = async (id: string, estado: Limpieza) => {
    try {
      await marcarLimpieza(id, estado);
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
  };

  if (!t) return error ? <p className="aviso aviso--error">{error}</p> : <p className="suave">Cargando…</p>;

  const ocupados = t.cuartos.filter((c) => c.huesped).length;

  return (
    <div className="hoy">
      <div className="titulo-fila">
        <h2 className="mayuscula">{fechaLarga(t.hoy)}</h2>
        <button type="button" className="btn btn--primary btn--chico" onClick={() => setNueva(true)}>
          <Plus size={16} /> Nueva reserva
        </button>
      </div>
      {error && <p className="aviso aviso--error">{error}</p>}

      <ul className="cifras">
        <li><strong>{t.llegan.length}</strong> llegan hoy</li>
        <li><strong>{t.salen.length}</strong> salen hoy</li>
        <li><strong>{ocupados}/{t.cuartos.length}</strong> cuartos ocupados</li>
        <li className={t.por_revisar.length ? 'cifras--alerta' : ''}><strong>{t.por_revisar.length}</strong> pagos por revisar</li>
        <li><strong>{t.cuartos.filter((c) => c.limpieza === 'sucia').length}</strong> por asear</li>
      </ul>

      <div className="hoy__columnas">
        <div>
          <Lista titulo="Llegan hoy" turnos={t.llegan} vacio="Nadie llega hoy." />
          <Lista titulo="Salen hoy" turnos={t.salen} vacio="Nadie sale hoy." />
          <Lista titulo="En el hotel" turnos={t.en_casa} />
          <Lista titulo="Pagos por revisar" turnos={t.por_revisar} />
          <Lista titulo="Llegan mañana" turnos={t.manana} />
          <Lista titulo="Próximos 30 días" turnos={t.proximas} />
          {admin && <Lista titulo="Apartados sin pagar" turnos={t.sin_pagar} />}
        </div>

        <section>
          <h3>Habitaciones</h3>
          <ul className="cuartos">
            {t.cuartos.map((c) => (
              <li key={c.id} className={`cuarto cuarto--${c.bloqueado ? 'mantenimiento' : c.limpieza}`}>
                <strong>{c.nombre.replace('Habitación ', '').replace('Cabaña · habitación ', 'Cabaña ')}</strong>
                <span>{c.huesped ?? (c.bloqueado ? 'Bloqueada' : 'Libre')}</span>
                <select
                  value={c.limpieza}
                  aria-label={`Estado de ${c.nombre}`}
                  onChange={(e) => void limpiar(c.id, e.target.value as Limpieza)}
                >
                  {(Object.keys(NOMBRE_LIMPIEZA) as Limpieza[]).map((k) => <option key={k} value={k}>{NOMBRE_LIMPIEZA[k]}</option>)}
                </select>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {nueva && <NuevaReserva admin={admin} cerrar={() => setNueva(false)} hecho={() => void cargar()} />}
    </div>
  );
}

function Lista({ titulo, turnos, vacio }: { titulo: string; turnos: Turno[]; vacio?: string }) {
  if (!turnos.length && !vacio) return null;
  return (
    <section className="turnos">
      <h3>{titulo} {turnos.length > 0 && <span>{turnos.length}</span>}</h3>
      {!turnos.length && <p className="suave">{vacio}</p>}
      <ul>
        {turnos.map((x) => (
          <li key={x.qr}>
            <Link to={`/recepcion/${x.qr}`}>
              <strong>{x.nombre}</strong>
              <span>
                {x.habitaciones.join(', ').replace(/Habitación /g, '')} · {fechaCorta(x.entrada)} → {fechaCorta(x.salida)}
                {x.personas > 0 && ` · ${x.personas} pers.`}
              </span>
              <span>
                {x.canal !== 'web' && <em className={`canal canal--${x.canal}`}>{NOMBRE_CANAL[x.canal]}</em>}
                {x.saldo > 0 && <em className="debe">Debe {pesos(x.saldo)}</em>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
