/* La reserva del huésped: estado, pago, comprobante y QR.
   Se abre con el enlace secreto, o buscando con código y celular. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarPlus, Check, CircleCheckBig, CircleX, Clock, Copy, Download, Heart, Hourglass, MessageCircle, Upload } from 'lucide-react';
import { CodigoQR } from '../components/reserva/CodigoQR';
import { useCatalogo } from '../context/Catalogo';
import { useTexto } from '../i18n/reserva';
import { cancelarApartado, consultarReserva, reservaPorToken, subirComprobante } from '../lib/api';
import { crearComprobante, descargar } from '../lib/comprobante';
import { enlaceGoogleCalendar, enlaceWhatsApp, fechaLarga, pesos } from '../lib/fechas';
import type { ReservaHuesped } from '../lib/tipos';

const SELLO = {
  pendiente: Clock,
  en_revision: Hourglass,
  confirmada: CircleCheckBig,
  completada: Heart,
  cancelada: CircleX,
  vencida: CircleX,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function MiReserva() {
  const { token } = useParams();
  const { tx } = useTexto();
  const [reserva, setReserva] = useState<ReservaHuesped | null>(null);
  const [codigo, setCodigo] = useState('');
  const [celular, setCelular] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [buscando, setBuscando] = useState(Boolean(token));

  const traer = useCallback(async () => {
    if (!token) return;
    try {
      const r = UUID.test(token) ? await reservaPorToken(token) : null;
      setReserva(r);
      if (!r) setMensaje(tx('noEncontrada'));
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : '');
    } finally {
      setBuscando(false);
    }
  }, [token, tx]);

  useEffect(() => {
    document.title = `${tx('miReserva')} · Casa Baquero`;
    void traer();
  }, [traer, tx]);

  const buscar = async (e: FormEvent) => {
    e.preventDefault();
    setBuscando(true);
    setMensaje('');
    try {
      const r = await consultarReserva(codigo, celular);
      setReserva(r);
      if (!r) setMensaje(tx('noEncontrada'));
    } catch (err) {
      setMensaje(err instanceof Error ? err.message : '');
    } finally {
      setBuscando(false);
    }
  };

  if (reserva) {
    return (
      <Vista
        reserva={reserva}
        actualizar={async () => setReserva(await reservaPorToken(reserva.token))}
        cerrar={token ? undefined : () => setReserva(null)}
      />
    );
  }

  return (
    <div className="reserva-fondo">
    <div className="angosto">
      <h1>{tx('miReserva')}</h1>
      <p className="suave">{tx('miReservaSub')}</p>
      <form onSubmit={buscar} className="tarjeta formulario">
        <label className="campo">
          <span>{tx('codigo')}</span>
          <input required maxLength={20} placeholder="CB-XXXXXX" autoCapitalize="characters" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
        </label>
        <label className="campo">
          <span>{tx('celular')}</span>
          <input required type="tel" inputMode="tel" maxLength={20} value={celular} onChange={(e) => setCelular(e.target.value)} />
        </label>
        {mensaje && <p className="aviso aviso--error" role="alert">{mensaje}</p>}
        <button className="btn btn--primary" disabled={buscando}>{tx('buscar')}</button>
      </form>
    </div>
    </div>
  );
}

function Vista({ reserva: r, actualizar, cerrar }: { reserva: ReservaHuesped; actualizar: () => Promise<void>; cerrar?: () => void }) {
  const { tx, lang } = useTexto();
  const { ajustes } = useCatalogo();
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [porCancelar, setPorCancelar] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [creando, setCreando] = useState(false);
  const [falloPDF, setFalloPDF] = useState(false);
  const Sello = SELLO[r.estado];
  /** Por dónde va: apartado, pago y confirmación. */
  const etapa = r.estado === 'pendiente' ? 1 : r.estado === 'en_revision' ? 2 : 3;

  const copiar = () =>
    navigator.clipboard.writeText(r.instrucciones_pago).then(() => {
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    }).catch(() => {});
  const activa = ['pendiente', 'en_revision', 'confirmada'].includes(r.estado);
  const sitio = ajustes.url_sitio || window.location.origin;

  const bajarPDF = async () => {
    setCreando(true);
    setFalloPDF(false);
    try {
      descargar(await crearComprobante(r, { tx, lang, ajustes, sitio }), `Casa-Baquero-${r.codigo}.pdf`);
    } catch (e) {
      console.error(e);
      setFalloPDF(true);
    } finally {
      setCreando(false);
    }
  };

  const subir = async (archivo?: File) => {
    if (!archivo) return;
    setSubiendo(true);
    setError('');
    try {
      await subirComprobante(r.token, archivo);
      await actualizar();
    } catch (e) {
      setError(e instanceof Error ? e.message : '');
    } finally {
      setSubiendo(false);
    }
  };

  const cancelar = async () => {
    setError('');
    try {
      await cancelarApartado(r.token);
      await actualizar();
    } catch (e) {
      setError(e instanceof Error ? e.message : '');
    }
    setPorCancelar(false);
  };

  const hablar = enlaceWhatsApp(ajustes.whatsapp, `Hola Casa Baquero, sobre mi reserva ${r.codigo} a nombre de ${r.nombre}.`);

  return (
    <div className="reserva-fondo">
    <div className="angosto reserva-vista">
      <header className={`reserva-vista__estado reserva-vista__estado--${r.estado}`}>
        <Sello aria-hidden />
        <h1>{tx(`est_${r.estado}`)}</h1>
        <p>{r.nombre}</p>
        {activa && (
          <ol className="avance">
            {(['avanceApartado', 'avancePago', 'avanceConfirmada'] as const).map((clave, i) => (
              <li key={clave} className={i < etapa ? 'avance--hecho' : i === etapa ? 'avance--actual' : ''} aria-current={i === etapa ? 'step' : undefined}>
                <i aria-hidden />
                {tx(clave)}
              </li>
            ))}
          </ol>
        )}
      </header>

      {r.estado === 'pendiente' && (
        <section className="tarjeta reserva-vista__pago">
          <h2>{tx('paga', { v: pesos(r.anticipo) })}</h2>
          {r.vence_en && (
            <p className="plazo">
              <Clock size={15} aria-hidden />
              {tx('antesDe', { f: new Date(r.vence_en).toLocaleString(lang === 'es' ? 'es-CO' : lang, { dateStyle: 'medium', timeStyle: 'short' }) })}
            </p>
          )}
          <p className="reserva-vista__instrucciones">{r.instrucciones_pago || tx('sinInstrucciones')}</p>
          {r.instrucciones_pago && (
            <button type="button" className="enlace-boton copiar" onClick={() => void copiar()}>
              {copiado ? <Check size={16} /> : <Copy size={16} />} {tx(copiado ? 'copiado' : 'copiarPago')}
            </button>
          )}
          <label className="btn btn--primary subir">
            <Upload size={17} /> {subiendo ? tx('subiendo') : tx('subirComprobante')}
            <input type="file" accept="image/jpeg,image/png,application/pdf" disabled={subiendo} onChange={(e) => void subir(e.target.files?.[0])} />
          </label>
          {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        </section>
      )}
      {r.estado === 'en_revision' && <p className="aviso aviso--bien">{tx('recibido')}</p>}

      <section className="tarjeta reserva-vista__codigo">
        <span className="suave">{tx('tuCodigo')}</span>
        <strong>{r.codigo}</strong>
        <p className="suave">{tx('guarda')}</p>
        {activa && (
          <>
            <div className="boleta__corte" aria-hidden />
            <CodigoQR texto={`${sitio}/verificar/${r.qr}`} alt={`QR ${r.codigo}`} />
            <p className="suave">{tx('muestraQR')}</p>
          </>
        )}
        {(activa || r.estado === 'completada') && (
          <button type="button" className="btn btn--primary btn--ancho reserva-vista__pdf" disabled={creando} onClick={() => void bajarPDF()}>
            <Download size={18} /> {tx(creando ? 'creandoPDF' : 'descargarPDF')}
          </button>
        )}
        {falloPDF && <p className="aviso aviso--error" role="alert">{tx('falloPDF')}</p>}
      </section>

      <section className="tarjeta">
        <dl className="datos">
          <div><dt>{tx('llegada')}</dt><dd>{fechaLarga(r.entrada, lang)} · {ajustes.hora_entrada}</dd></div>
          <div><dt>{tx('salida')}</dt><dd>{fechaLarga(r.salida, lang)} · {ajustes.hora_salida}</dd></div>
          <div><dt>{tx('pasoCuartos')}</dt><dd>{r.habitaciones.join(', ')}</dd></div>
          <div><dt>{tx('cuantos')}</dt><dd>{r.adultos + r.ninos}</dd></div>
          {r.desglose.extras?.length > 0 && (
            <div><dt>{tx('pasoExtras')}</dt><dd>{r.desglose.extras.map((x) => `${x.cantidad} × ${x.nombre}`).join(', ')}</dd></div>
          )}
          <div><dt>{tx('total')}</dt><dd><strong>{pesos(r.total)}</strong></dd></div>
          {r.pagado > 0 && <div><dt>{tx('pagado')}</dt><dd>{pesos(r.pagado)}</dd></div>}
          {r.estado === 'confirmada' && r.total > r.pagado && (
            <div><dt>{tx('saldo')}</dt><dd>{pesos(r.total - r.pagado)}</dd></div>
          )}
        </dl>
      </section>

      {r.estado === 'pendiente' && (
        <div className="cancelar">
          {porCancelar ? (
            <div className="aviso aviso--alerta">
              <p>{tx('seguroCancelar')}</p>
              <div className="cancelar__botones">
                <button type="button" className="btn btn--peligro btn--chico" onClick={() => void cancelar()}>{tx('siCancelar')}</button>
                <button type="button" className="btn btn--outline btn--chico" onClick={() => setPorCancelar(false)}>{tx('noCancelar')}</button>
              </div>
            </div>
          ) : (
            <button type="button" className="enlace-boton" onClick={() => setPorCancelar(true)}>{tx('cancelarApartado')}</button>
          )}
        </div>
      )}
      {!activa && <Link className="btn btn--primary" to="/reservar">{tx('reservarOtras')}</Link>}

      <div className="reserva-vista__acciones">
        {activa && (
          <a
            className="btn btn--outline"
            href={enlaceGoogleCalendar(`Casa Baquero (${r.codigo})`, r.entrada, r.salida, `${r.habitaciones.join(', ')} · ${sitio}/reserva/${r.token}`)}
            target="_blank"
            rel="noreferrer"
          >
            <CalendarPlus size={17} /> {tx('agregarCalendario')}
          </a>
        )}
        <a className="btn btn--outline" href={hablar} target="_blank" rel="noreferrer">
          <MessageCircle size={17} /> {tx('escribirnos')}
        </a>
        {cerrar ? (
          <button type="button" className="btn btn--ghost" onClick={cerrar}>{tx('otraReserva')}</button>
        ) : (
          <Link className="btn btn--ghost" to="/mi-reserva">{tx('otraReserva')}</Link>
        )}
      </div>
    </div>
    </div>
  );
}
