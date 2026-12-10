/* Reservar en cuatro pasos cortos: personas, fechas, habitación y tus datos.
   Lo que se va eligiendo se guarda mientras la pestaña esté abierta y cada
   paso queda en el historial: devolverse nunca borra nada. */
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Baby, BedDouble, CalendarDays, Check, ChevronDown, ChevronRight, Clock, Fan, MessageCircle,
  ShowerHead, Snowflake, Sparkles, Trees, Tv, User, Users, UtensilsCrossed, Wifi,
} from 'lucide-react';
import { Calendario } from '../components/reserva/Calendario';
import { Contador } from '../components/reserva/Contador';
import { cuartosDe, useCatalogo, valorEstadia } from '../context/Catalogo';
import { useTexto, type Clave } from '../i18n/reserva';
import { cotizar, crearReserva, disponibilidad, enviarAviso } from '../lib/api';
import { enlaceWhatsApp, fechaCorta, hoyISO, noches, nochesDe, pesos, sumarDias } from '../lib/fechas';
import type { Cotizacion, Extra, Habitacion, Ocupado } from '../lib/tipos';

const PASOS: Clave[] = ['personasTitulo', 'pasoFechas', 'pasoCuartos', 'pasoDatos'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const GUARDADO = 'cb-reserva';

const ICONOS: [RegExp, typeof Wifi][] = [
  [/aire/i, Snowflake], [/ventilador/i, Fan], [/baño/i, ShowerHead], [/tv|televi/i, Tv],
  [/wi-?fi/i, Wifi], [/terraza|jard/i, Trees], [/habitaci/i, BedDouble],
];

function Comodidad({ nombre }: { nombre: string }) {
  const Icono = ICONOS.find(([patron]) => patron.test(nombre))?.[1] ?? Check;
  return <span><Icono size={13} aria-hidden /> {nombre}</span>;
}

type Borrador = {
  entrada: string;
  salida: string;
  adultos: number;
  ninos: number;
  elegidas: string[];
  cantidades: Record<string, number>;
  varias: boolean;
  datos: { nombre: string; telefono: string; email: string; mensaje: string };
};

/** Lo que venga en el enlace (buscador o página de una habitación) manda sobre lo guardado. */
function borradorInicial(params: URLSearchParams): Borrador {
  let g: Partial<Borrador> = {};
  try {
    g = JSON.parse(sessionStorage.getItem(GUARDADO) ?? '{}') ?? {};
  } catch {
    /* guardado dañado: se empieza de cero */
  }
  const fecha = (k: string) => (FECHA.test(params.get(k) ?? '') ? params.get(k)! : '');
  let entrada = fecha('entrada') || g.entrada || '';
  let salida = fecha('entrada') ? fecha('salida') : g.salida ?? '';
  if (entrada < hoyISO()) entrada = salida = '';
  if (salida && salida <= entrada) salida = '';
  const personas = Math.min(Math.max(Number(params.get('personas')) || 0, 0), 40);
  const habitacion = params.get('hab');
  return {
    entrada,
    salida,
    adultos: personas || g.adultos || 2,
    ninos: personas ? 0 : g.ninos ?? 0,
    elegidas: habitacion ? [habitacion] : g.elegidas ?? [],
    cantidades: g.cantidades ?? {},
    varias: g.varias ?? false,
    datos: { nombre: '', telefono: '', email: '', mensaje: '', ...g.datos },
  };
}

/** El fin de semana que viene: de viernes a domingo (si hoy es sábado, hasta mañana). */
function finesDeSemana(hoy: string): [Clave, string, string][] {
  const dia = new Date(`${hoy}T00:00:00Z`).getUTCDay();
  const este = dia === 6 ? hoy : sumarDias(hoy, (5 - dia + 7) % 7);
  const otro = sumarDias(hoy, ((5 - dia + 7) % 7) + (dia === 6 ? 0 : 7));
  return [
    ['esteFinde', este, sumarDias(este, dia === 6 ? 1 : 2)],
    ['otroFinde', otro, sumarDias(otro, 2)],
  ];
}

export function Reservar() {
  const { tx, lang } = useTexto();
  const { habitaciones, extras, temporadas, ajustes, enLinea, cargando } = useCatalogo();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [params, setParams] = useSearchParams();

  const [b, setB] = useState<Borrador>(() => borradorInicial(params));
  const cambiar = (c: Partial<Borrador>) => setB((antes) => ({ ...antes, ...c }));
  const [ocupados, setOcupados] = useState<Ocupado[]>([]);
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [verExtras, setVerExtras] = useState(false);
  const avisoError = useRef<HTMLParagraphElement>(null);

  const { entrada, salida, adultos, ninos, datos } = b;

  useEffect(() => {
    document.title = `${tx('reservaTitulo')} · Casa Baquero`;
  }, [tx]);

  useEffect(() => {
    sessionStorage.setItem(GUARDADO, JSON.stringify(b));
  }, [b]);

  // Lo que venía en el enlace ya se leyó: se quita para que no vuelva a pisar los cambios.
  useEffect(() => {
    if (!['entrada', 'salida', 'personas', 'hab'].some((k) => params.has(k))) return;
    // Quien ya escribió personas y fechas en la portada pasa directo a las habitaciones.
    setParams(params.get('entrada') && params.get('salida') ? { paso: '3' } : {}, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (enLinea) disponibilidad().then(setOcupados).catch(() => {});
  }, [enLinea]);

  // ---------- Qué está libre y qué lleva elegido ----------
  const activas = habitaciones.filter((h) => h.activa);
  const fechasListas = Boolean(entrada && salida);
  const personas = adultos + ninos;

  const nocheOcupada = (h: Habitacion, noche: string) =>
    ocupados.some((o) => cuartosDe(h).includes(o.habitacion_id) && o.entrada <= noche && noche < o.salida);
  const libreEnFechas = (h: Habitacion) => !fechasListas || nochesDe(entrada, salida).every((n) => !nocheOcupada(h, n));
  const libres = activas.filter(libreEnFechas);
  const seleccion = libres.filter((h) => b.elegidas.includes(h.id));

  /** En el calendario: si ya eligió habitación, la de ella; si no, que quede alguna libre. */
  const preferidas = activas.filter((h) => b.elegidas.includes(h.id));
  const nocheLibre = (noche: string) =>
    preferidas.length
      ? preferidas.every((h) => !nocheOcupada(h, noche))
      : activas.some((h) => !nocheOcupada(h, noche));

  const extrasDisponibles = extras.filter(
    (x) => x.activo && (!x.habitaciones.length || x.habitaciones.some((id) => seleccion.some((h) => h.id === id)))
  );
  const camas = extrasDisponibles.filter((x) => x.cupo > 0);
  const otrosExtras = extrasDisponibles.filter((x) => x.cupo === 0);
  const cantidadDe = (x: Extra) => Math.min(b.cantidades[x.id] ?? 0, x.maximo);
  const extrasElegidos = extrasDisponibles.filter((x) => cantidadDe(x) > 0).map((x) => ({ id: x.id, cantidad: cantidadDe(x) }));
  const cupo =
    seleccion.reduce((s, h) => s + h.capacidad, 0) + camas.reduce((s, x) => s + x.cupo * cantidadDe(x), 0);

  // ---------- Qué recomendar ----------
  const valor = (h: Habitacion) => (fechasListas ? valorEstadia(h, entrada, salida, temporadas) : h.precio_baja);
  const solas = libres.filter((h) => h.capacidad >= personas).sort((x, y) => valor(x) - valor(y));
  const ordenadas = [
    ...solas,
    ...libres.filter((h) => h.capacidad < personas).sort((x, y) => y.capacidad - x.capacidad || valor(x) - valor(y)),
  ];
  const seCruzan = (x: Habitacion, y: Habitacion) => cuartosDe(x).some((c) => cuartosDe(y).includes(c));
  /** Si no caben en una, la menor cantidad de habitaciones donde sí caben. */
  const grupo: Habitacion[] = [];
  if (!solas.length) {
    for (const h of ordenadas) {
      if (grupo.reduce((s, x) => s + x.capacidad, 0) >= personas) break;
      if (!grupo.some((x) => seCruzan(x, h))) grupo.push(h);
    }
    if (grupo.reduce((s, x) => s + x.capacidad, 0) < personas) grupo.length = 0;
  }

  /** Tocar otra habitación cambia la elegida; solo suma si faltan cupos o pidió varias. */
  const tocarHabitacion = (h: Habitacion) => {
    const ids = seleccion.map((x) => x.id);
    if (ids.includes(h.id)) return cambiar({ elegidas: ids.filter((id) => id !== h.id) });
    const sumar = b.varias || (ids.length > 0 && cupo < personas);
    cambiar({ elegidas: sumar ? [...seleccion.filter((x) => !seCruzan(x, h)).map((x) => x.id), h.id] : [h.id] });
  };
  const ponerCantidad = (id: string, n: number) => cambiar({ cantidades: { ...b.cantidades, [id]: n } });

  // ---------- Pasos ----------
  // Hasta qué paso se puede llegar: 0 personas, 1 fechas, 2 habitación, 3 datos.
  const maximo = !fechasListas ? 1 : !(seleccion.length && cupo >= personas) ? 2 : 3;
  const pedidoPaso = (Number(params.get('paso')) || 1) - 1;
  const paso = Math.min(Math.max(pedidoPaso, 0), maximo);
  const enlacePaso = (n: number) => ({ search: n ? `?paso=${n + 1}` : '' });

  const ir = (n: number) => {
    setError('');
    navegar(enlacePaso(n), { state: { desde: paso } });
  };
  const atras = () => {
    setError('');
    if ((ubicacion.state as { desde?: number } | null)?.desde === paso - 1) navegar(-1);
    else navegar(enlacePaso(paso - 1), { replace: true });
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [paso]);

  // ---------- Precio ----------
  const pedido = JSON.stringify({ habitaciones: seleccion.map((h) => h.id), entrada, salida, extras: extrasElegidos });

  useEffect(() => {
    const p = JSON.parse(pedido);
    if (!enLinea || !p.entrada || !p.salida || !p.habitaciones.length) {
      setCotizacion(null);
      return;
    }
    let vigente = true;
    const espera = window.setTimeout(() => {
      cotizar(p)
        .then((c) => vigente && (setCotizacion(c), setError('')))
        .catch((e: Error) => vigente && (setCotizacion(null), setError(e.message)));
    }, 250);
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
  }, [pedido, enLinea]);

  useEffect(() => {
    if (error) avisoError.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [error]);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError('');
    try {
      const r = await crearReserva({ ...JSON.parse(pedido), adultos, ninos, ...datos });
      sessionStorage.removeItem(GUARDADO);
      void enviarAviso(r.token);
      navegar(`/reserva/${r.token}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
      setEnviando(false);
      disponibilidad().then(setOcupados).catch(() => {});
    }
  };

  const mensajeWhatsApp = [
    'Hola Casa Baquero, quiero reservar.',
    fechasListas ? `Llegada: ${entrada}\nSalida: ${salida}` : '',
    `Personas: ${personas}`,
    seleccion.length ? `Habitación: ${seleccion.map((h) => h.nombre).join(', ')}` : '',
  ].filter(Boolean).join('\n');

  const textoNoches = (n: number) => `${n} ${tx(n === 1 ? 'noche' : 'noches')}`;
  const textoPersonas = `${personas} ${tx(personas === 1 ? 'persona' : 'personas')}`;

  /** Lo que falta para poder seguir; vacío si ya se puede. */
  const falta =
    paso === 1
      ? !entrada ? tx('tocaLlegada') : !salida ? tx('tocaSalida') : ''
      : paso === 2
        ? !seleccion.length ? tx('eligeHabitacion') : cupo < personas ? tx('faltanCupos', { n: personas - cupo }) : ''
        : '';

  const botonSeguir =
    paso < 3 ? (
      <button type="button" className="btn btn--primary" disabled={Boolean(falta)} onClick={() => ir(paso + 1)}>
        {tx('continuar')} <ArrowRight size={16} />
      </button>
    ) : (
      <button type="submit" form="datos" className="btn btn--primary" disabled={enviando || !enLinea || !cotizacion}>
        {enviando ? tx('apartando') : tx('apartarCorto')}
      </button>
    );

  const listaExtras = (lista: Extra[]) => (
    <ul className="extras">
      {lista.map((x) => (
        <li key={x.id} className={cantidadDe(x) ? 'extra extra--marcado' : 'extra'}>
          <div>
            <strong>{x.nombre}</strong>
            <p>{x.descripcion}</p>
            <span className="extra__precio">
              {pesos(x.precio)}
              {x.unidad === 'persona' ? ` ${tx('porPersona')}` : x.unidad === 'noche' ? ` ${tx('porNoche')}` : ''}
            </span>
          </div>
          <Contador valor={cantidadDe(x)} max={x.maximo} nombre={x.nombre} onChange={(n) => ponerCantidad(x.id, n)} />
        </li>
      ))}
    </ul>
  );

  return (
    <div className="reservar">
      <header className={`cabecera${paso ? ' cabecera--corta' : ''}`}>
        <img className="cabecera__foto" src="/img/piscina-1.webp" alt="" />
        <div className="container">
          <span className="antetitulo">Finca Hotel Casa Baquero · Villavicencio</span>
          <h1>{tx('reservaTitulo')}</h1>
          <p>{tx('reservaSub')}</p>
          <ol className="pasos">
            {PASOS.map((p, i) => (
              <li key={p} className={i === paso ? 'pasos__actual' : i < paso ? 'pasos__hecho' : ''}>
                <button type="button" disabled={i === paso || i > maximo} onClick={() => ir(i)} aria-current={i === paso ? 'step' : undefined}>
                  <span>{i < paso ? <Check size={14} /> : i + 1}</span> <em className="pasos__nombre">{tx(p)}</em>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </header>

      {!cargando && !enLinea && (
        <p className="aviso aviso--alerta container">
          {tx('sinConexion')}{' '}
          <a href={enlaceWhatsApp(ajustes.whatsapp, mensajeWhatsApp)} target="_blank" rel="noreferrer">{tx('porWhatsApp')}</a>
        </p>
      )}

      <div className="container reservar__rejilla">
        <div className="reservar__paso" key={paso}>
          {paso === 0 && (
            <section className="caja">
              <h2>{tx('cuantos')}</h2>
              <p className="suave caja__ayuda">{tx('cuantosSub')}</p>
              <div className="personas">
                <div>
                  <span className="personas__quien"><i><User size={20} aria-hidden /></i>{tx('adultos')}</span>
                  <Contador valor={adultos} min={1} max={40} onChange={(n) => cambiar({ adultos: n })} nombre={tx('adultos')} />
                </div>
                <div>
                  <span className="personas__quien"><i><Baby size={20} aria-hidden /></i>{tx('ninos')}</span>
                  <Contador valor={ninos} max={30} onChange={(n) => cambiar({ ninos: n })} nombre={tx('ninos')} />
                </div>
              </div>
            </section>
          )}

          {paso === 1 && (
            <>
              <section className="caja">
              <h2>{tx('cuando')}</h2>
              <div className="atajos">
                {finesDeSemana(hoyISO()).map(([clave, a, s]) => (
                  <button
                    key={clave}
                    type="button"
                    className={`filtro${entrada === a && salida === s ? ' filtro--activo' : ''}`}
                    disabled={!nochesDe(a, s).every(nocheLibre)}
                    onClick={() => cambiar({ entrada: a, salida: s })}
                  >
                    <CalendarDays size={16} aria-hidden /> {tx(clave)}
                  </button>
                ))}
              </div>
              {preferidas.length > 0 && (
                <p className="suave">
                  {tx('soloViendo', { n: preferidas.map((h) => h.nombre).join(', ') })}{' '}
                  <button type="button" className="enlace-boton" onClick={() => cambiar({ elegidas: [] })}>{tx('verTodas')}</button>
                </p>
              )}
              <p className={`guia${fechasListas ? ' guia--lista' : ''}`} role="status">
                {fechasListas ? (
                  <>
                    <Check size={18} aria-hidden />
                    <span>
                      <strong>{textoNoches(noches(entrada, salida))}</strong> · {fechaCorta(entrada, lang)} → {fechaCorta(salida, lang)}
                    </span>
                  </>
                ) : (
                  <span>{falta}</span>
                )}
                {entrada && (
                  <button type="button" className="enlace-boton" onClick={() => cambiar({ entrada: '', salida: '' })}>{tx('borrarFechas')}</button>
                )}
              </p>
              {/* La clave hace que el calendario salte al mes elegido con un atajo. */}
              <Calendario
                key={entrada && salida ? entrada.slice(0, 7) : 'libre'}
                entrada={entrada}
                salida={salida}
                libre={nocheLibre}
                onChange={(a, s) => cambiar({ entrada: a, salida: s })}
              />
              </section>
            </>
          )}

          {paso === 2 && (
            <>
              <div className="caja caja--titulo">
                <div>
                  <h2>{tx('libres')}</h2>
                  <p className="suave">{textoPersonas} · {textoNoches(noches(entrada, salida))}</p>
                </div>
                <label className="interruptor">
                  <input type="checkbox" checked={b.varias} onChange={(e) => cambiar({ varias: e.target.checked })} />
                  {tx('variasHab')}
                </label>
              </div>
              {!libres.length && <p className="aviso aviso--alerta">{tx('sinCupo')}</p>}

              {grupo.length > 1 && !seleccion.length && (
                <div className="sugerencia">
                  <p>
                    <span><Sparkles size={13} aria-hidden /> {tx('sugerencia', { n: personas })}</span>
                    <strong>{grupo.map((h) => h.nombre).join(' + ')}</strong>
                    <small>{pesos(grupo.reduce((s, h) => s + valor(h), 0))}</small>
                  </p>
                  <button type="button" className="btn btn--primary btn--chico" onClick={() => cambiar({ elegidas: grupo.map((h) => h.id), varias: true })}>
                    {tx('elegirEstas')}
                  </button>
                </div>
              )}

              {seleccion.length > 0 && (cupo < personas || camas.some((x) => cantidadDe(x) > 0)) && (
                <div className="camas">
                  {cupo < personas && (
                    <p className="aviso aviso--alerta">
                      {tx('caben', { n: cupo, t: personas })}. {tx('agregaCama')}
                    </p>
                  )}
                  {camas.length > 0 && (
                    <>
                      <h3 className="extras__titulo">{tx('camasExtra')}</h3>
                      {listaExtras(camas)}
                    </>
                  )}
                </div>
              )}

              <ul className="opciones">
                {ordenadas.map((h, i) => {
                  const marcada = seleccion.some((s) => s.id === h.id);
                  return (
                    <li key={h.id} className={`opcion${marcada ? ' opcion--marcada' : ''}`} style={{ '--i': Math.min(i, 6) } as CSSProperties}>
                      <label>
                        <input type="checkbox" className="opcion__casilla" checked={marcada} onChange={() => tocarHabitacion(h)} />
                        <span className="opcion__foto">
                          <img src={h.fotos[0]?.replace('.webp', '-s.webp')} alt="" loading="lazy" width={800} height={536} />
                          <span className="opcion__check" aria-hidden><Check size={16} strokeWidth={3} /></span>
                        </span>
                        <span className="opcion__texto">
                          {h.id === solas[0]?.id && <em className="opcion__ideal"><Sparkles size={12} aria-hidden /> {tx('recomendada')}</em>}
                          <span className="opcion__nombre">{h.nombre}</span>
                          <span className="opcion__camas">
                            <Users size={15} aria-hidden /> {tx('hasta', { n: h.capacidad })} · {h.camas}
                          </span>
                          <span className="opcion__resumen">{h.resumen}</span>
                          <span className="opcion__chips">
                            {h.comodidades.slice(0, 3).map((c) => <Comodidad key={c} nombre={c} />)}
                          </span>
                          <span className="opcion__pie">
                            <span>
                              <strong>{pesos(valor(h))}</strong>
                              <small>{tx(ajustes.iva_porcentaje ? 'porEstadia' : 'porEstadiaTotal', { n: textoNoches(noches(entrada, salida)) })}</small>
                            </span>
                            <span className="opcion__boton" aria-hidden>
                              {marcada ? <><Check size={16} /> {tx('elegida')}</> : tx('elegir')}
                            </span>
                          </span>
                        </span>
                      </label>
                      <Link to={`/habitaciones/${h.id}`} className="opcion__ver">{tx('verFotosDetalles')} <ChevronRight size={15} aria-hidden /></Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {paso === 3 && (
            <>
              <section className="caja">
              <form id="datos" onSubmit={enviar} className="formulario">
                <h2>{tx('pasoDatos')}</h2>
                <label className="campo">
                  <span>{tx('nombre')}</span>
                  <input required minLength={3} maxLength={80} autoComplete="name" enterKeyHint="next" value={datos.nombre} onChange={(e) => cambiar({ datos: { ...datos, nombre: e.target.value } })} />
                </label>
                <div className="fila">
                  <label className="campo">
                    <span>{tx('whatsapp')}</span>
                    <input required type="tel" inputMode="tel" maxLength={20} autoComplete="tel" placeholder="300 123 4567" enterKeyHint="next" value={datos.telefono} onChange={(e) => cambiar({ datos: { ...datos, telefono: e.target.value } })} />
                  </label>
                  <label className="campo">
                    <span>{tx('correo')}</span>
                    <input required type="email" maxLength={120} autoComplete="email" value={datos.email} onChange={(e) => cambiar({ datos: { ...datos, email: e.target.value } })} />
                    <small>{tx('correoAyuda')}</small>
                  </label>
                </div>
                <label className="campo">
                  <span>{tx('mensaje')}</span>
                  <textarea rows={2} maxLength={500} value={datos.mensaje} onChange={(e) => cambiar({ datos: { ...datos, mensaje: e.target.value } })} />
                </label>
              </form>
              </section>

              {otrosExtras.length > 0 && (
                <section className="agregar">
                  <button type="button" className="agregar__boton" aria-expanded={verExtras} onClick={() => setVerExtras(!verExtras)}>
                    <UtensilsCrossed aria-hidden />
                    <span>
                      <strong>{tx('quieresAgregar')}</strong>
                      <small>
                        {otrosExtras.some((x) => cantidadDe(x))
                          ? otrosExtras.filter((x) => cantidadDe(x)).map((x) => `${cantidadDe(x)} × ${x.nombre}`).join(', ')
                          : tx('agregarDetalle')}
                      </small>
                    </span>
                    <ChevronDown size={20} aria-hidden />
                  </button>
                  {verExtras &&
                    (['comida', 'decoracion', 'servicio'] as const).map((categoria) => {
                      const lista = otrosExtras.filter((x) => x.categoria === categoria);
                      if (!lista.length) return null;
                      return (
                        <div key={categoria} className="agregar__grupo">
                          <h3 className="extras__titulo">{tx(categoria)}</h3>
                          {listaExtras(lista)}
                        </div>
                      );
                    })}
                </section>
              )}
              <p className="suave condiciones"><Clock size={17} aria-hidden /> {tx('condiciones', { h: ajustes.horas_apartado, p: ajustes.anticipo_porcentaje })}</p>
            </>
          )}

          {error && <p className="aviso aviso--error" role="alert" ref={avisoError}>{error}</p>}
        </div>

        <aside className="resumen" id="resumen">
          <h2>{tx('resumen')}</h2>
          <dl>
            <div>
              <dt>
                {tx('pasoFechas')}
                {paso > 1 && <button type="button" className="enlace-boton" onClick={() => ir(1)}>{tx('cambiar')}</button>}
              </dt>
              <dd>{fechasListas ? `${fechaCorta(entrada, lang)} → ${fechaCorta(salida, lang)}` : tx('eligeFecha')}</dd>
            </div>
            <div>
              <dt>
                {tx('personasTitulo')}
                {paso > 0 && <button type="button" className="enlace-boton" onClick={() => ir(0)}>{tx('cambiar')}</button>}
              </dt>
              <dd>{personas}{fechasListas ? ` · ${textoNoches(noches(entrada, salida))}` : ''}</dd>
            </div>
            {seleccion.length > 0 && paso === 3 && (
              <div>
                <dt>
                  {tx('pasoCuartos')}
                  <button type="button" className="enlace-boton" onClick={() => ir(2)}>{tx('cambiar')}</button>
                </dt>
                <dd>{seleccion.map((h) => h.nombre).join(', ')}</dd>
              </div>
            )}
          </dl>

          {seleccion.length > 0 && (
            <>
              <ul className="resumen__lineas">
                {seleccion.map((h) => (
                  <li key={h.id}>
                    <span>{h.nombre}</span>
                    <span>{cotizacion ? pesos(cotizacion.habitaciones.find((x) => x.id === h.id)?.subtotal ?? 0) : ''}</span>
                  </li>
                ))}
                {cotizacion?.extras.map((x) => (
                  <li key={x.id}>
                    <span>{x.cantidad} × {x.nombre}</span>
                    <span>{pesos(x.valor)}</span>
                  </li>
                ))}
                {cotizacion && cotizacion.iva > 0 && (
                  <li className="suave">
                    <span>{tx('iva', { p: cotizacion.iva_porcentaje })}</span>
                    <span>{pesos(cotizacion.iva)}</span>
                  </li>
                )}
              </ul>
              {cotizacion && (
                <div className="resumen__total">
                  <p><span>{tx('total')}</span> <strong>{pesos(cotizacion.total)}</strong></p>
                  <p className="suave"><span>{tx('anticipo')}</span> <span>{pesos(cotizacion.anticipo)}</span></p>
                </div>
              )}
            </>
          )}

          <a className="resumen__ayuda" href={enlaceWhatsApp(ajustes.whatsapp, mensajeWhatsApp)} target="_blank" rel="noreferrer">
            <MessageCircle size={16} /> {tx('porWhatsApp')}
          </a>
        </aside>
      </div>

      {/* Siempre abajo: seguir nunca obliga a bajar toda la página. */}
      <div className={`barra-reserva${falta ? '' : ' barra-reserva--lista'}`}>
        {paso > 0 && (
          <button type="button" className="barra-reserva__atras" onClick={atras}>
            <ArrowLeft size={20} aria-hidden /> <span>{tx('atras')}</span>
          </button>
        )}
        <div className="barra-reserva__info" aria-live="polite">
          {falta ? (
            <span>{falta}</span>
          ) : (
            <button type="button" onClick={() => document.getElementById('resumen')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
              <small>
                {paso === 0
                  ? textoPersonas
                  : paso > 1 && seleccion.length
                    ? seleccion.map((h) => h.nombre).join(', ')
                    : `${textoNoches(noches(entrada, salida))} · ${textoPersonas}`}
              </small>
              {cotizacion && paso > 1 && <strong>{pesos(cotizacion.total)}</strong>}
            </button>
          )}
        </div>
        {botonSeguir}
      </div>
    </div>
  );
}
