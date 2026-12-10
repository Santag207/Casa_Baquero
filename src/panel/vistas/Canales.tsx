/* Conexión con Booking, Airbnb y Google Calendar por enlaces de calendario. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Copy, RefreshCw, Trash2, TriangleAlert } from 'lucide-react';
import { useCatalogo } from '../../context/Catalogo';
import {
  agregarCanal, listarCalendarios, listarCanales, listarConflictos, quitarCanal,
  resolverConflicto, sincronizarCanales, urlCalendario,
} from '../../lib/api';
import { fechaCorta } from '../../lib/fechas';
import { NOMBRE_CANAL, type CanalExterno, type Conflicto } from '../../lib/tipos';

const DOMINIOS: Record<CanalExterno['canal'], string> = {
  booking: 'ical.booking.com o admin.booking.com',
  airbnb: 'airbnb.com',
  expedia: 'expedia.com',
  google: 'calendar.google.com',
  otro: 'vrbo.com u otro servicio conocido',
};

export function Canales() {
  const { habitaciones } = useCatalogo();
  const [canales, setCanales] = useState<CanalExterno[]>([]);
  const [llaves, setLlaves] = useState<Record<string, string>>({});
  const [conflictos, setConflictos] = useState<Conflicto[]>([]);
  const [nuevo, setNuevo] = useState({ habitacion_id: '101', canal: 'booking' as CanalExterno['canal'], url: '' });
  const [copiado, setCopiado] = useState('');
  const [estado, setEstado] = useState('');
  const [error, setError] = useState('');

  const nombre = (id: string) => habitaciones.find((h) => h.id === id)?.nombre ?? id;

  const cargar = useCallback(async () => {
    try {
      const [c, k, x] = await Promise.all([listarCanales(), listarCalendarios(), listarConflictos()]);
      setCanales(c);
      setLlaves(Object.fromEntries(k.map((v) => [v.id, v.token])));
      setConflictos(x);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar.');
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const copiar = async (id: string) => {
    await navigator.clipboard.writeText(urlCalendario(llaves[id]));
    setCopiado(id);
    window.setTimeout(() => setCopiado(''), 2000);
  };

  const agregar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await agregarCanal({ ...nuevo, url: nuevo.url.trim().replace(/^webcal:/, 'https:') });
      setNuevo({ ...nuevo, url: '' });
      await cargar();
      void sincronizar();
    } catch {
      setError('No se pudo agregar. La dirección debe empezar por https://');
    }
  };

  const sincronizar = async () => {
    setEstado('Sincronizando…');
    setError('');
    try {
      const r = await sincronizarCanales();
      setEstado(`Listo: ${r.canales} calendarios, ${r.nuevas} reservas nuevas, ${r.canceladas} canceladas${r.cruces ? `, ${r.cruces} cruces` : ''}${r.errores ? `, ${r.errores} con error` : ''}.`);
      await cargar();
    } catch (e) {
      setEstado('');
      setError(e instanceof Error ? e.message : 'No se pudo sincronizar.');
    }
  };

  return (
    <div className="canales">
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      {conflictos.length > 0 && (
        <section className="tarjeta conflictos">
          <h2><TriangleAlert size={20} /> Reservas cruzadas: revísalas hoy</h2>
          <ul className="filas">
            {conflictos.map((c) => (
              <li key={c.id} className="conflicto">
                <span>
                  <strong>{nombre(c.habitacion_id)}</strong>
                  <small>{fechaCorta(c.entrada)} → {fechaCorta(c.salida)} · {c.detalle}</small>
                </span>
                <button type="button" className="btn btn--outline btn--chico" onClick={() => void resolverConflicto(c.id).then(cargar)}>Ya lo resolví</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="tarjeta">
        <div className="titulo-fila">
          <h2>1. Traer reservas de otras páginas</h2>
          <button type="button" className="btn btn--outline btn--chico" onClick={() => void sincronizar()} disabled={estado === 'Sincronizando…'}>
            <RefreshCw size={15} /> Sincronizar ahora
          </button>
        </div>
        <p className="suave">
          En Booking o Airbnb busca <strong>“Sincronizar calendarios” → “Exportar”</strong>, copia el enlace y pégalo aquí.
          Se revisa solo cada 15 minutos.
        </p>
        {estado && <p className="aviso aviso--bien" role="status">{estado}</p>}
        <form onSubmit={agregar} className="formulario">
          <div className="fila">
            <label className="campo">
              <span>Habitación</span>
              <select value={nuevo.habitacion_id} onChange={(e) => setNuevo({ ...nuevo, habitacion_id: e.target.value })}>
                {habitaciones.filter((h) => h.activa).map((h) => <option key={h.id} value={h.id}>{h.nombre}</option>)}
              </select>
            </label>
            <label className="campo">
              <span>De dónde</span>
              <select value={nuevo.canal} onChange={(e) => setNuevo({ ...nuevo, canal: e.target.value as CanalExterno['canal'] })}>
                {(Object.keys(DOMINIOS) as CanalExterno['canal'][]).map((c) => <option key={c} value={c}>{NOMBRE_CANAL[c]}</option>)}
              </select>
            </label>
          </div>
          <label className="campo">
            <span>Enlace del calendario</span>
            <input required type="url" maxLength={500} placeholder="https://…" value={nuevo.url} onChange={(e) => setNuevo({ ...nuevo, url: e.target.value })} />
            <small>Debe ser de {DOMINIOS[nuevo.canal]}.</small>
          </label>
          <button className="btn btn--primary btn--chico">Conectar</button>
        </form>
        <ul className="filas">
          {canales.map((c) => (
            <li key={c.id} className="conflicto">
              <span>
                <strong>{nombre(c.habitacion_id)} · {NOMBRE_CANAL[c.canal]}</strong>
                <small>
                  {c.ultimo_error
                    ? `⚠ ${c.ultimo_error}`
                    : c.ultima_sync
                      ? `Al día: ${new Date(c.ultima_sync).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' })} · ${c.eventos} fechas`
                      : 'Sin sincronizar todavía'}
                </small>
              </span>
              <button type="button" className="boton-icono" aria-label={`Quitar ${NOMBRE_CANAL[c.canal]} de ${nombre(c.habitacion_id)}`} onClick={() => void quitarCanal(c.id).then(cargar)}>
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="tarjeta">
        <h2>2. Avisarles qué está ocupado</h2>
        <p className="suave">
          Copia el enlace de cada habitación y pégalo en Booking o Airbnb en <strong>“Importar calendario”</strong>.
          Así no venden una noche que ya vendiste tú. Solo comparte fechas, ningún dato del huésped.
        </p>
        <ul className="enlaces">
          {habitaciones.filter((h) => h.activa && llaves[h.id]).map((h) => (
            <li key={h.id}>
              <span>{h.nombre}</span>
              <button type="button" className="btn btn--outline btn--chico" onClick={() => void copiar(h.id)}>
                <Copy size={14} /> {copiado === h.id ? '¡Copiado!' : 'Copiar enlace'}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="tarjeta">
        <h2>3. Ver todo en tu Google Calendar</h2>
        <p className="suave">
          En Google Calendar (desde un computador): <strong>Otros calendarios → + → Desde URL</strong> y pega este enlace.
          Aparecen todas las reservas con nombre y habitación. Google lo actualiza cada pocas horas.
          Este enlace es privado: no lo compartas.
        </p>
        {llaves.todas && (
          <button type="button" className="btn btn--primary btn--chico" onClick={() => void copiar('todas')}>
            <Copy size={14} /> {copiado === 'todas' ? '¡Copiado!' : 'Copiar mi calendario privado'}
          </button>
        )}
        <p className="suave">
          Para que lo que anotes en Google Calendar cierre una habitación, copia la “Dirección secreta en formato iCal”
          de ese calendario y agrégala arriba como “Google Calendar”.
        </p>
      </section>
    </div>
  );
}
