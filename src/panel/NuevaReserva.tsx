/* Registrar una reserva que llegó por WhatsApp, teléfono, en la puerta u otra app. */
import { useEffect, useState, type FormEvent } from 'react';
import { useCatalogo } from '../context/Catalogo';
import { cotizar, crearBloqueo, registrarManual } from '../lib/api';
import { hoyISO, normalizarTelefono, pesos, sumarDias } from '../lib/fechas';
import { NOMBRE_CANAL, type Canal, type Cotizacion } from '../lib/tipos';
import { Ventana } from './Ventana';

const CANALES: Canal[] = ['presencial', 'whatsapp', 'telefono', 'booking', 'airbnb', 'expedia', 'otro'];

type Props = {
  cerrar: () => void;
  hecho: () => void;
  admin: boolean;
  inicial?: { habitacion?: string; entrada?: string };
};

export function NuevaReserva({ cerrar, hecho, admin, inicial }: Props) {
  const { habitaciones } = useCatalogo();
  const [modo, setModo] = useState<'reserva' | 'bloqueo'>('reserva');
  const [f, setF] = useState({
    entrada: inicial?.entrada ?? hoyISO(),
    salida: sumarDias(inicial?.entrada ?? hoyISO(), 1),
    habitaciones: inicial?.habitacion ? [inicial.habitacion] : ([] as string[]),
    canal: 'presencial',
    nombre: '',
    telefono: '',
    adultos: 2,
    ninos: 0,
    total: '',
    pagado: '',
    notas: '',
  });
  const [calculo, setCalculo] = useState<Cotizacion | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const poner = (cambios: Partial<typeof f>) => setF((antes) => ({ ...antes, ...cambios }));
  const pedido = JSON.stringify({ habitaciones: f.habitaciones, entrada: f.entrada, salida: f.salida, extras: [] });

  useEffect(() => {
    const p = JSON.parse(pedido);
    setCalculo(null);
    setError('');
    if (!p.habitaciones.length || p.salida <= p.entrada) return;
    let vigente = true;
    cotizar(p).then((c) => vigente && setCalculo(c)).catch((e: Error) => vigente && setError(e.message));
    return () => {
      vigente = false;
    };
  }, [pedido]);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!f.habitaciones.length) return setError('Elige al menos una habitación.');
    setGuardando(true);
    setError('');
    try {
      if (modo === 'bloqueo') {
        await crearBloqueo(f.habitaciones, f.entrada, f.salida, f.notas);
      } else {
        await registrarManual({
          habitaciones: f.habitaciones,
          entrada: f.entrada,
          salida: f.salida,
          extras: [],
          canal: f.canal,
          nombre: f.nombre,
          telefono: normalizarTelefono(f.telefono),
          email: '',
          adultos: f.adultos,
          ninos: f.ninos,
          total: f.total,
          pagado: Number(f.pagado) || 0,
          notas: f.notas,
        });
      }
      hecho();
      cerrar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      setGuardando(false);
    }
  };

  return (
    <Ventana titulo={modo === 'bloqueo' ? 'Bloquear fechas' : 'Nueva reserva'} cerrar={cerrar}>
      <form onSubmit={guardar} className="formulario">
        {admin && (
          <div className="filtros">
            <button type="button" className={modo === 'reserva' ? 'filtro filtro--activo' : 'filtro'} onClick={() => setModo('reserva')}>Reserva</button>
            <button type="button" className={modo === 'bloqueo' ? 'filtro filtro--activo' : 'filtro'} onClick={() => setModo('bloqueo')}>Bloqueo (arreglos)</button>
          </div>
        )}
        <div className="fila">
          <label className="campo">
            <span>Llegada</span>
            <input type="date" required value={f.entrada} onChange={(e) => poner({ entrada: e.target.value, salida: f.salida <= e.target.value ? sumarDias(e.target.value, 1) : f.salida })} />
          </label>
          <label className="campo">
            <span>Salida</span>
            <input type="date" required min={sumarDias(f.entrada, 1)} value={f.salida} onChange={(e) => poner({ salida: e.target.value })} />
          </label>
        </div>
        <fieldset className="campo">
          <span>Habitaciones</span>
          <div className="casillas">
            {habitaciones.filter((h) => h.activa).map((h) => (
              <label key={h.id} className="casilla">
                <input
                  type="checkbox"
                  checked={f.habitaciones.includes(h.id)}
                  onChange={(e) => poner({ habitaciones: e.target.checked ? [...f.habitaciones, h.id] : f.habitaciones.filter((x) => x !== h.id) })}
                />
                {h.nombre.replace('Habitación ', '')}
              </label>
            ))}
          </div>
        </fieldset>

        {modo === 'reserva' && (
          <>
            <div className="fila">
              <label className="campo">
                <span>Nombre del huésped</span>
                <input required maxLength={80} value={f.nombre} onChange={(e) => poner({ nombre: e.target.value })} />
              </label>
              <label className="campo">
                <span>Celular</span>
                <input inputMode="tel" maxLength={20} value={f.telefono} onChange={(e) => poner({ telefono: e.target.value })} />
              </label>
            </div>
            <div className="fila">
              <label className="campo">
                <span>Por dónde llegó</span>
                <select value={f.canal} onChange={(e) => poner({ canal: e.target.value })}>
                  {CANALES.map((c) => <option key={c} value={c}>{NOMBRE_CANAL[c]}</option>)}
                </select>
              </label>
              <label className="campo">
                <span>Personas</span>
                <input type="number" min={1} max={60} value={f.adultos} onChange={(e) => poner({ adultos: Number(e.target.value) })} />
              </label>
            </div>
            <div className="fila">
              <label className="campo">
                <span>Total a cobrar</span>
                <input type="number" min={0} disabled={!admin} placeholder={calculo ? String(calculo.total) : ''} value={f.total} onChange={(e) => poner({ total: e.target.value })} />
                <small>{calculo ? `Tarifa: ${pesos(calculo.total)} con IVA` : 'Elige fechas y habitación'}</small>
              </label>
              <label className="campo">
                <span>Ya pagó</span>
                <input type="number" min={0} value={f.pagado} onChange={(e) => poner({ pagado: e.target.value })} />
              </label>
            </div>
          </>
        )}
        <label className="campo">
          <span>Notas</span>
          <input maxLength={300} value={f.notas} onChange={(e) => poner({ notas: e.target.value })} />
        </label>
        {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        <button className="btn btn--primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </form>
    </Ventana>
  );
}
