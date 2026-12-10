/* La reserva en recepción: ¿puede entrar?, cuánto falta, entrada y salida. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Camera, Check, MessageCircle, X } from 'lucide-react';
import { buscarFicha, enlaceArchivo, itemsRevision, registrarEntrega, subirFotoEntrega } from '../lib/api';
import { enlaceWhatsApp, fechaCorta, pesos } from '../lib/fechas';
import { NOMBRE_CANAL, NOMBRE_ESTADO, type Entrega, type Ficha as TipoFicha, type PuntoRevisado } from '../lib/tipos';

export function Ficha({ qr }: { qr: string }) {
  const [f, setF] = useState<TipoFicha | null | undefined>(undefined);
  const [error, setError] = useState('');

  const cargar = useCallback(() => {
    buscarFicha({ qr })
      .then(setF)
      .catch((e: Error) => {
        setError(e.message);
        setF(null);
      });
  }, [qr]);

  useEffect(cargar, [cargar]);

  const volver = <Link to="/recepcion" className="enlace"><ArrowLeft size={16} /> Volver</Link>;
  if (f === undefined) return <p className="suave">Cargando…</p>;
  if (!f) return <>{volver}<p className="aviso aviso--error">{error || 'No encontramos esa reserva.'}</p></>;

  const saldo = Math.max(f.total - f.pagado, 0);
  const [tono, veredicto] =
    f.estado === 'completada' ? ['gris', 'Estadía terminada']
    : f.estado !== 'confirmada' ? ['mal', `No puede ingresar: ${NOMBRE_ESTADO[f.estado].toLowerCase()}`]
    : f.llegada_en ? ['bien', 'Está en el hotel']
    : f.hoy < f.entrada ? ['aviso', `Llega el ${fechaCorta(f.entrada)}`]
    : f.hoy >= f.salida ? ['mal', 'Las fechas ya pasaron']
    : ['bien', 'Puede ingresar'];

  return (
    <div className="ficha">
      {volver}
      <div className={`veredicto veredicto--${tono}`}>
        <strong>{veredicto}</strong>
        <span>{f.nombre}</span>
      </div>

      <section className="tarjeta">
        <dl className="datos">
          <div><dt>Habitación</dt><dd>{f.habitaciones.join(', ')}</dd></div>
          <div><dt>Fechas</dt><dd>{fechaCorta(f.entrada)} → {fechaCorta(f.salida)}</dd></div>
          {f.adultos + f.ninos > 0 && <div><dt>Personas</dt><dd>{f.adultos + f.ninos}</dd></div>}
          <div><dt>Código</dt><dd>{f.codigo} · {NOMBRE_CANAL[f.canal]}</dd></div>
          {f.extras.length > 0 && <div><dt>Extras</dt><dd>{f.extras.map((x) => `${x.cantidad} × ${x.nombre}`).join(', ')}</dd></div>}
          {f.mensaje && <div><dt>Mensaje</dt><dd>{f.mensaje}</dd></div>}
          {f.notas && <div><dt>Notas</dt><dd>{f.notas}</dd></div>}
          <div><dt>Falta por cobrar</dt><dd><strong className={saldo ? 'debe' : ''}>{saldo ? pesos(saldo) : 'Nada'}</strong></dd></div>
        </dl>
        {f.telefono && (
          <a className="btn btn--outline btn--chico" href={enlaceWhatsApp(f.telefono.length === 10 ? `57${f.telefono}` : f.telefono, `Hola ${f.nombre}, te escribimos de Casa Baquero.`)} target="_blank" rel="noreferrer">
            <MessageCircle size={16} /> WhatsApp
          </a>
        )}
      </section>

      {f.checkin && <Resumen titulo="Entrada" e={f.checkin} />}
      {f.checkout && <Resumen titulo="Salida" e={f.checkout} />}

      {f.estado === 'confirmada' && !f.llegada_en && f.hoy >= f.entrada && f.hoy < f.salida && (
        <Revision ficha={f} tipo="checkin" saldo={saldo} listo={setF} />
      )}
      {f.estado === 'confirmada' && f.llegada_en && <Revision ficha={f} tipo="checkout" saldo={saldo} listo={setF} />}
    </div>
  );
}

function Resumen({ titulo, e }: { titulo: string; e: Entrega }) {
  const [fotos, setFotos] = useState<string[]>([]);
  const problemas = e.lista.filter((p) => !p.ok);

  useEffect(() => {
    Promise.all(e.fotos.map((f) => enlaceArchivo('entregas', f))).then(setFotos).catch(() => {});
  }, [e.fotos]);

  return (
    <section className="tarjeta">
      <h2>{titulo}</h2>
      <p className="suave">
        {new Date(e.hecho_en).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })} · {e.hecho_por_correo}
        {e.saldo_recibido > 0 && ` · recibió ${pesos(e.saldo_recibido)}`}
      </p>
      <p>{problemas.length ? `Novedades: ${problemas.map((p) => `${p.nombre}${p.nota ? ` (${p.nota})` : ''}`).join(', ')}` : 'Todo en orden.'}</p>
      {e.notas && <p>{e.notas}</p>}
      {fotos.length > 0 && (
        <div className="fotos">
          {fotos.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={`Foto ${i + 1}`} /></a>)}
        </div>
      )}
    </section>
  );
}

function Revision({ ficha, tipo, saldo, listo }: { ficha: TipoFicha; tipo: 'checkin' | 'checkout'; saldo: number; listo: (f: TipoFicha) => void }) {
  const [lista, setLista] = useState<(PuntoRevisado & { visto: boolean })[]>([]);
  const [fotos, setFotos] = useState<{ ruta: string; vista: string }[]>([]);
  const [personas, setPersonas] = useState(ficha.adultos + ficha.ninos);
  const [recibido, setRecibido] = useState(saldo);
  const [notas, setNotas] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    itemsRevision()
      .then((items) => setLista(items.map((i) => ({ area: i.area, nombre: i.nombre, ok: true, nota: '', visto: false }))))
      .catch((e: Error) => setError(e.message));
  }, []);

  const marcar = (i: number, cambios: Partial<PuntoRevisado & { visto: boolean }>) =>
    setLista((l) => l.map((p, n) => (n === i ? { ...p, ...cambios } : p)));

  const foto = async (archivos: FileList | null) => {
    if (!archivos?.length) return;
    setSubiendo(true);
    setError('');
    try {
      for (const a of Array.from(archivos).slice(0, 20 - fotos.length)) {
        const ruta = await subirFotoEntrega(ficha.id, tipo, a);
        setFotos((f) => [...f, { ruta, vista: URL.createObjectURL(a) }]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir la foto.');
    }
    setSubiendo(false);
  };

  const faltan = lista.filter((p) => !p.visto).length;

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (faltan) return setError(`Faltan ${faltan} puntos por revisar.`);
    setGuardando(true);
    setError('');
    try {
      listo(await registrarEntrega(ficha.id, tipo, {
        personas,
        lista: lista.map(({ area, nombre, ok, nota }) => ({ area, nombre, ok, nota })),
        fotos: fotos.map((f) => f.ruta),
        notas,
        saldo_recibido: recibido,
      }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={guardar} className="tarjeta formulario">
      <h2>{tipo === 'checkin' ? 'Registrar entrada' : 'Registrar salida'}</h2>
      <button type="button" className="btn btn--outline btn--chico" onClick={() => setLista((l) => l.map((p) => ({ ...p, ok: true, visto: true })))}>
        <Check size={15} /> Todo está bien
      </button>
      <ul className="revision">
        {lista.map((p, i) => (
          <li key={`${p.area}-${p.nombre}`}>
            <span><strong>{p.nombre}</strong><small>{p.area}</small></span>
            <span className="revision__botones">
              <button type="button" className={p.visto && p.ok ? 'si activo' : 'si'} aria-label={`${p.nombre}: bien`} aria-pressed={p.visto && p.ok} onClick={() => marcar(i, { ok: true, visto: true })}><Check size={18} /></button>
              <button type="button" className={p.visto && !p.ok ? 'no activo' : 'no'} aria-label={`${p.nombre}: con problema`} aria-pressed={p.visto && !p.ok} onClick={() => marcar(i, { ok: false, visto: true })}><X size={18} /></button>
            </span>
            {p.visto && !p.ok && (
              <input maxLength={300} placeholder="¿Qué pasó?" aria-label={`Nota de ${p.nombre}`} value={p.nota} onChange={(e) => marcar(i, { nota: e.target.value })} />
            )}
          </li>
        ))}
      </ul>

      <div className="fila">
        <label className="campo"><span>Personas</span><input type="number" min={0} max={80} value={personas} onChange={(e) => setPersonas(Number(e.target.value))} /></label>
        {saldo > 0 && (
          <label className="campo"><span>Dinero recibido ahora</span><input type="number" min={0} max={saldo} value={recibido} onChange={(e) => setRecibido(Number(e.target.value))} /><small>Debe {pesos(saldo)}</small></label>
        )}
      </div>
      <label className="campo"><span>Notas</span><textarea rows={2} maxLength={1000} value={notas} onChange={(e) => setNotas(e.target.value)} /></label>

      <label className="btn btn--outline btn--chico subir">
        <Camera size={16} /> {subiendo ? 'Subiendo…' : 'Tomar fotos'}
        <input type="file" accept="image/*" capture="environment" multiple disabled={subiendo} onChange={(e) => void foto(e.target.files)} />
      </label>
      {fotos.length > 0 && (
        <div className="fotos">
          {fotos.map((f) => <img key={f.ruta} src={f.vista} alt="Foto tomada" />)}
        </div>
      )}

      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      <button className="btn btn--primary" disabled={guardando || subiendo}>
        {guardando ? 'Guardando…' : tipo === 'checkin' ? 'Confirmar entrada' : 'Confirmar salida'}
      </button>
    </form>
  );
}
