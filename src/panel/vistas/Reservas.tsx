import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, MessageCircle, Plus, Search } from 'lucide-react';
import { cambiarReserva, enlaceArchivo, enviarAviso, listarReservas } from '../../lib/api';
import { enlaceWhatsApp, fechaCorta, hoyISO, noches, pesos } from '../../lib/fechas';
import { NOMBRE_CANAL, NOMBRE_ESTADO, type Reserva } from '../../lib/tipos';
import { NuevaReserva } from '../NuevaReserva';
import { Ventana } from '../Ventana';

const FILTROS = [
  ['atender', 'Por atender', (r: Reserva) => r.estado === 'pendiente' || r.estado === 'en_revision'],
  ['proximas', 'Confirmadas', (r: Reserva) => r.estado === 'confirmada' && r.salida >= hoyISO()],
  ['historial', 'Historial', (r: Reserva) => r.estado === 'completada' || r.estado === 'cancelada' || r.estado === 'vencida' || (r.estado === 'confirmada' && r.salida < hoyISO())],
] as const;

const cuartos = (r: Reserva) => r.reserva_habitaciones.map((x) => x.habitacion_id).sort().join(', ');

export function Reservas() {
  const [reservas, setReservas] = useState<Reserva[] | null>(null);
  const [filtro, setFiltro] = useState<string>('atender');
  const [texto, setTexto] = useState('');
  const [abierta, setAbierta] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try {
      setReservas((await listarReservas()).filter((r) => !r.es_bloqueo || r.estado === 'confirmada'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar.');
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const busca = texto.trim().toLowerCase();
  const del = FILTROS.find((f) => f[0] === filtro)![2];
  const lista = (reservas ?? [])
    .filter((r) => (busca ? `${r.nombre} ${r.codigo} ${r.telefono}`.toLowerCase().includes(busca) : del(r)))
    .sort((a, b) => (filtro === 'historial' ? b.entrada.localeCompare(a.entrada) : a.entrada.localeCompare(b.entrada)));
  const seleccionada = reservas?.find((r) => r.id === abierta);

  return (
    <div>
      <div className="titulo-fila">
        <div className="filtros">
          {FILTROS.map(([id, nombre, cual]) => (
            <button key={id} type="button" className={filtro === id ? 'filtro filtro--activo' : 'filtro'} onClick={() => setFiltro(id)}>
              {nombre} {reservas && id !== 'historial' ? `(${reservas.filter(cual).length})` : ''}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--primary btn--chico" onClick={() => setNueva(true)}><Plus size={16} /> Nueva</button>
      </div>
      <label className="buscar-campo">
        <Search size={17} aria-hidden />
        <input type="search" placeholder="Buscar por nombre, código o celular" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      {error && <p className="aviso aviso--error">{error}</p>}
      {!reservas && !error && <p className="suave">Cargando…</p>}
      {reservas && !lista.length && <p className="suave">No hay reservas aquí.</p>}

      <ul className="filas">
        {lista.map((r) => (
          <li key={r.id}>
            <button type="button" className="fila-reserva" onClick={() => setAbierta(r.id)}>
              <span>
                <strong>{r.nombre || 'Sin nombre'}</strong>
                <small>{r.codigo} · {r.es_bloqueo ? 'Bloqueo' : NOMBRE_CANAL[r.canal]}</small>
              </span>
              <span>
                {fechaCorta(r.entrada)} → {fechaCorta(r.salida)}
                <small>Hab. {cuartos(r) || '—'} · {noches(r.entrada, r.salida)} n.</small>
              </span>
              <span>
                {r.total ? pesos(r.total) : '—'}
                <small>{r.total ? `Pagado ${pesos(r.pagado)}` : ''}</small>
              </span>
              <span className={`estado estado--${r.estado}`}>{NOMBRE_ESTADO[r.estado]}</span>
            </button>
          </li>
        ))}
      </ul>

      {seleccionada && <Detalle r={seleccionada} cerrar={() => setAbierta(null)} cargar={cargar} />}
      {nueva && <NuevaReserva admin cerrar={() => setNueva(false)} hecho={() => void cargar()} />}
    </div>
  );
}

function Detalle({ r, cerrar, cargar }: { r: Reserva; cerrar: () => void; cargar: () => Promise<void> }) {
  const [comprobante, setComprobante] = useState('');
  const [notas, setNotas] = useState(r.notas);
  const [pagado, setPagado] = useState(String(r.pagado));
  const [confirmarCancelar, setConfirmarCancelar] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (r.comprobante) enlaceArchivo('comprobantes', r.comprobante).then(setComprobante).catch(() => {});
  }, [r.comprobante]);

  const hacer = async (accion: () => Promise<unknown>, listo = 'Guardado.') => {
    setOcupado(true);
    setMensaje('');
    try {
      await accion();
      await cargar();
      setMensaje(listo);
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
    setOcupado(false);
  };

  const confirmar = () =>
    hacer(async () => {
      const valor = Math.max(r.pagado, r.anticipo);
      await cambiarReserva(r.id, { estado: 'confirmada', pagado: valor, vence_en: null, confirmado_en: new Date().toISOString() });
      setPagado(String(valor));
      void enviarAviso(r.token);
    }, 'Confirmada. Se le avisa al huésped por correo.');

  const activa = r.estado === 'pendiente' || r.estado === 'en_revision';

  return (
    <Ventana titulo={`${r.nombre || 'Reserva'} · ${r.codigo}`} cerrar={cerrar}>
      <p><span className={`estado estado--${r.estado}`}>{NOMBRE_ESTADO[r.estado]}</span></p>
      <dl className="datos">
        <div><dt>Llegada</dt><dd>{fechaCorta(r.entrada)}</dd></div>
        <div><dt>Salida</dt><dd>{fechaCorta(r.salida)}</dd></div>
        <div><dt>Habitaciones</dt><dd>{cuartos(r) || '—'}</dd></div>
        <div><dt>Llegó por</dt><dd>{NOMBRE_CANAL[r.canal]}</dd></div>
        {r.telefono && <div><dt>Celular</dt><dd><a href={`tel:${r.telefono}`}>{r.telefono}</a></dd></div>}
        {r.email && <div><dt>Correo</dt><dd>{r.email}</dd></div>}
        {r.adultos + r.ninos > 0 && <div><dt>Personas</dt><dd>{r.adultos} adultos, {r.ninos} niños</dd></div>}
        {r.desglose.extras?.length ? <div><dt>Extras</dt><dd>{r.desglose.extras.map((x) => `${x.cantidad} × ${x.nombre}`).join(', ')}</dd></div> : null}
        {r.mensaje && <div><dt>Mensaje</dt><dd>{r.mensaje}</dd></div>}
        <div><dt>Total</dt><dd><strong>{pesos(r.total)}</strong></dd></div>
        {activa && <div><dt>Anticipo pedido</dt><dd>{pesos(r.anticipo)}</dd></div>}
      </dl>

      {comprobante && (
        <p><a className="btn btn--outline btn--chico" href={comprobante} target="_blank" rel="noreferrer">Ver comprobante de pago</a></p>
      )}

      {!r.es_bloqueo && (
        <div className="fila">
          <label className="campo">
            <span>Pagado hasta ahora</span>
            <input type="number" min={0} value={pagado} onChange={(e) => setPagado(e.target.value)} />
          </label>
          <label className="campo">
            <span>Notas internas</span>
            <input maxLength={1000} value={notas} onChange={(e) => setNotas(e.target.value)} />
          </label>
        </div>
      )}

      {mensaje && <p className="aviso aviso--bien" role="status">{mensaje}</p>}

      <div className="botones">
        {activa && (
          <button type="button" className="btn btn--primary btn--chico" disabled={ocupado} onClick={() => void confirmar()}>
            <Check size={16} /> Confirmar pago
          </button>
        )}
        {!r.es_bloqueo && (
          <button type="button" className="btn btn--outline btn--chico" disabled={ocupado} onClick={() => void hacer(() => cambiarReserva(r.id, { pagado: Math.max(0, Number(pagado) || 0), notas }))}>
            Guardar
          </button>
        )}
        {!r.es_bloqueo && <Link className="btn btn--outline btn--chico" to={`/recepcion/${r.qr}`}>Entrada / salida</Link>}
        {r.telefono && (
          <a
            className="btn btn--outline btn--chico"
            href={enlaceWhatsApp(r.telefono.length === 10 ? `57${r.telefono}` : r.telefono, `Hola ${r.nombre}, te escribimos de Casa Baquero sobre tu reserva ${r.codigo}.`)}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={16} /> WhatsApp
          </a>
        )}
        {r.email && (
          <button
            type="button"
            className="btn btn--outline btn--chico"
            disabled={ocupado}
            onClick={() => void hacer(async () => {
              const res = await enviarAviso(r.token, true);
              if (res === 'sin_configurar') throw new Error('El correo todavía no está configurado.');
              if (res === 'error') throw new Error('No se pudo enviar el correo.');
            }, 'Correo enviado.')}
          >
            Reenviar correo
          </button>
        )}
        {['pendiente', 'en_revision', 'confirmada'].includes(r.estado) &&
          (confirmarCancelar ? (
            <button type="button" className="btn btn--peligro btn--chico" disabled={ocupado} onClick={() => void hacer(() => cambiarReserva(r.id, { estado: 'cancelada' }), 'Cancelada. Las fechas quedaron libres.')}>
              Sí, {r.es_bloqueo ? 'quitar el bloqueo' : 'cancelar'}
            </button>
          ) : (
            <button type="button" className="btn btn--ghost btn--chico" onClick={() => setConfirmarCancelar(true)}>
              {r.es_bloqueo ? 'Quitar bloqueo' : 'Cancelar reserva'}
            </button>
          ))}
      </div>
    </Ventana>
  );
}
