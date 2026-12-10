/* Reservar en cuatro pasos: fechas, habitación, extras y datos. */
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, MessageCircle, Users } from 'lucide-react';
import { Calendario } from '../components/reserva/Calendario';
import { Contador } from '../components/reserva/Contador';
import { cuartosDe, useCatalogo, valorEstadia } from '../context/Catalogo';
import { useTexto, type Clave } from '../i18n/reserva';
import { cotizar, crearReserva, disponibilidad, enviarAviso } from '../lib/api';
import { enlaceWhatsApp, fechaCorta, noches, pesos } from '../lib/fechas';
import type { Cotizacion, Habitacion, Ocupado } from '../lib/tipos';

const PASOS: Clave[] = ['pasoFechas', 'pasoCuartos', 'pasoExtras', 'pasoDatos'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export function Reservar() {
  const { tx, lang } = useTexto();
  const { habitaciones, extras, temporadas, ajustes, enLinea, cargando } = useCatalogo();
  const navegar = useNavigate();
  const [params] = useSearchParams();
  const inicial = (k: string) => (FECHA.test(params.get(k) ?? '') ? params.get(k)! : '');

  const [paso, setPaso] = useState(0);
  const [entrada, setEntrada] = useState(() => inicial('entrada'));
  const [salida, setSalida] = useState(() => inicial('salida'));
  const [adultos, setAdultos] = useState(() => Math.min(Math.max(Number(params.get('personas')) || 2, 1), 40));
  const [ninos, setNinos] = useState(0);
  const [elegidas, setElegidas] = useState<string[]>(() => (params.get('hab') ? [params.get('hab')!] : []));
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [datos, setDatos] = useState({ nombre: '', telefono: '', email: '', mensaje: '' });
  const [ocupados, setOcupados] = useState<Ocupado[]>([]);
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = `${tx('reservaTitulo')} · Casa Baquero`;
  }, [tx]);

  useEffect(() => {
    if (enLinea) disponibilidad().then(setOcupados).catch(() => {});
  }, [enLinea]);

  const activas = habitaciones.filter((h) => h.activa);
  const fechasListas = Boolean(entrada && salida);
  const personas = adultos + ninos;

  const nocheOcupada = (h: Habitacion, noche: string) =>
    ocupados.some((o) => cuartosDe(h).includes(o.habitacion_id) && o.entrada <= noche && noche < o.salida);

  const libreEnFechas = (h: Habitacion) =>
    !fechasListas || !ocupados.some((o) => cuartosDe(h).includes(o.habitacion_id) && o.entrada < salida && o.salida > entrada);

  const seleccion = activas.filter((h) => elegidas.includes(h.id) && libreEnFechas(h));

  /** En el calendario: si ya eligió habitación, la de ella; si no, que quede alguna libre. */
  const preferidas = activas.filter((h) => elegidas.includes(h.id));
  const nocheLibre = (noche: string) =>
    preferidas.length
      ? preferidas.every((h) => !nocheOcupada(h, noche))
      : activas.some((h) => !nocheOcupada(h, noche));

  // La cabaña completa y sus mitades no se pueden elegir a la vez.
  const chocaConElegida = (h: Habitacion) =>
    seleccion.some((s) => s.id !== h.id && cuartosDe(s).some((c) => cuartosDe(h).includes(c)));

  const extrasDisponibles = extras.filter(
    (x) => x.activo && (!x.habitaciones.length || x.habitaciones.some((id) => seleccion.some((h) => h.id === id)))
  );
  const extrasElegidos = extrasDisponibles
    .filter((x) => cantidades[x.id] > 0)
    .map((x) => ({ id: x.id, cantidad: Math.min(cantidades[x.id], x.maximo) }));

  const cupo =
    seleccion.reduce((s, h) => s + h.capacidad, 0) +
    extrasElegidos.reduce((s, e) => s + (extras.find((x) => x.id === e.id)?.cupo ?? 0) * e.cantidad, 0);
  // Las camas extra se pueden agregar en el paso siguiente.
  const cupoPosible =
    cupo +
    extrasDisponibles.filter((x) => x.cupo > 0 && !cantidades[x.id]).reduce((s, x) => s + x.cupo * x.maximo, 0);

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

  const alternar = (id: string) =>
    setElegidas((antes) => (antes.includes(id) ? antes.filter((x) => x !== id) : [...antes, id]));

  const puedeSeguir = [
    fechasListas,
    seleccion.length > 0 && cupoPosible >= personas,
    cupo >= personas,
    true,
  ][paso];

  const ir = (n: number) => {
    setPaso(n);
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError('');
    try {
      const r = await crearReserva({ ...JSON.parse(pedido), adultos, ninos, ...datos });
      void enviarAviso(r.token);
      navegar(`/reserva/${r.token}`);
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

  return (
    <div className="reservar">
      <header className="cabecera">
        <div className="container">
          <h1>{tx('reservaTitulo')}</h1>
          <p>{tx('reservaSub')}</p>
          <ol className="pasos">
            {PASOS.map((p, i) => (
              <li key={p} className={i === paso ? 'pasos__actual' : i < paso ? 'pasos__hecho' : ''}>
                <button type="button" disabled={i >= paso} onClick={() => ir(i)} aria-current={i === paso ? 'step' : undefined}>
                  <span>{i < paso ? <Check size={14} /> : i + 1}</span> {tx(p)}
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
            <>
              <h2>{tx('cuando')}</h2>
              <Calendario
                entrada={entrada}
                salida={salida}
                libre={nocheLibre}
                onChange={(a, b) => {
                  setEntrada(a);
                  setSalida(b);
                }}
              />
              <h2>{tx('cuantos')}</h2>
              <div className="personas">
                <div>
                  <span>{tx('adultos')}</span>
                  <Contador valor={adultos} min={1} max={40} onChange={setAdultos} nombre={tx('adultos')} />
                </div>
                <div>
                  <span>{tx('ninos')}</span>
                  <Contador valor={ninos} max={30} onChange={setNinos} nombre={tx('ninos')} />
                </div>
              </div>
            </>
          )}

          {paso === 1 && (
            <>
              <h2>{tx('libres')}</h2>
              <p className="suave">{tx('puedesVarias')}</p>
              {!activas.some(libreEnFechas) && <p className="aviso aviso--alerta">{tx('sinCupo')}</p>}
              <ul className="opciones">
                {activas.filter(libreEnFechas).map((h) => {
                  const marcada = seleccion.some((s) => s.id === h.id);
                  const bloqueada = !marcada && chocaConElegida(h);
                  return (
                    <li key={h.id} className={`opcion${marcada ? ' opcion--marcada' : ''}`}>
                      <img src={h.fotos[0]?.replace('.webp', '-s.webp')} alt={h.nombre} loading="lazy" width={320} height={220} />
                      <div className="opcion__texto">
                        <h3>{h.nombre}</h3>
                        <p className="opcion__camas">
                          <Users size={15} aria-hidden /> {tx('hasta', { n: h.capacidad })} · {h.camas}
                        </p>
                        <p className="suave">{h.resumen}</p>
                        <div className="opcion__pie">
                          <p>
                            <strong>{pesos(valorEstadia(h, entrada, salida, temporadas))}</strong>
                            <small>{tx('porEstadia', { n: textoNoches(noches(entrada, salida)) })}</small>
                          </p>
                          <button
                            type="button"
                            className={`btn ${marcada ? 'btn--primary' : 'btn--outline'} btn--chico`}
                            disabled={bloqueada}
                            aria-pressed={marcada}
                            onClick={() => alternar(h.id)}
                          >
                            {marcada ? <><Check size={16} /> {tx('elegida')}</> : tx('elegir')}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {paso === 2 && (
            <>
              <h2>{tx('extrasTitulo')}</h2>
              <p className="suave">{tx('extrasSub')}</p>
              {cupo < personas && (
                <p className="aviso aviso--alerta">{tx('caben', { n: cupo, t: personas })}</p>
              )}
              {(['servicio', 'comida', 'decoracion'] as const).map((categoria) => {
                const lista = extrasDisponibles.filter((x) => x.categoria === categoria);
                if (!lista.length) return null;
                return (
                  <section key={categoria}>
                    <h3 className="extras__titulo">{tx(categoria)}</h3>
                    <ul className="extras">
                      {lista.map((x) => (
                        <li key={x.id} className={cantidades[x.id] ? 'extra extra--marcado' : 'extra'}>
                          <div>
                            <strong>{x.nombre}</strong>
                            <p>{x.descripcion}</p>
                            <span className="extra__precio">
                              {pesos(x.precio)}
                              {x.unidad === 'persona' ? ` ${tx('porPersona')}` : x.unidad === 'noche' ? ` ${tx('porNoche')}` : ''}
                            </span>
                          </div>
                          <Contador
                            valor={Math.min(cantidades[x.id] ?? 0, x.maximo)}
                            max={x.maximo}
                            nombre={x.nombre}
                            onChange={(n) => setCantidades({ ...cantidades, [x.id]: n })}
                          />
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </>
          )}

          {paso === 3 && (
            <form id="datos" onSubmit={enviar} className="formulario">
              <h2>{tx('pasoDatos')}</h2>
              <label className="campo">
                <span>{tx('nombre')}</span>
                <input required minLength={3} maxLength={80} autoComplete="name" value={datos.nombre} onChange={(e) => setDatos({ ...datos, nombre: e.target.value })} />
              </label>
              <div className="fila">
                <label className="campo">
                  <span>{tx('whatsapp')}</span>
                  <input required type="tel" inputMode="tel" maxLength={20} autoComplete="tel" placeholder="300 123 4567" value={datos.telefono} onChange={(e) => setDatos({ ...datos, telefono: e.target.value })} />
                </label>
                <label className="campo">
                  <span>{tx('correo')}</span>
                  <input required type="email" maxLength={120} autoComplete="email" value={datos.email} onChange={(e) => setDatos({ ...datos, email: e.target.value })} />
                  <small>{tx('correoAyuda')}</small>
                </label>
              </div>
              <label className="campo">
                <span>{tx('mensaje')}</span>
                <textarea rows={3} maxLength={500} value={datos.mensaje} onChange={(e) => setDatos({ ...datos, mensaje: e.target.value })} />
              </label>
              <p className="suave">{tx('condiciones', { h: ajustes.horas_apartado, p: ajustes.anticipo_porcentaje })}</p>
            </form>
          )}
        </div>

        <aside className="resumen">
          <h2>{tx('resumen')}</h2>
          <dl>
            <div>
              <dt>{tx('llegada')}</dt>
              <dd>{entrada ? fechaCorta(entrada, lang) : tx('eligeFecha')}</dd>
            </div>
            <div>
              <dt>{tx('salida')}</dt>
              <dd>{salida ? fechaCorta(salida, lang) : tx('eligeFecha')}</dd>
            </div>
            <div>
              <dt>{tx(personas === 1 ? 'persona' : 'personas')}</dt>
              <dd>{personas}{fechasListas ? ` · ${textoNoches(noches(entrada, salida))}` : ''}</dd>
            </div>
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
                {cotizacion && (
                  <li className="suave">
                    <span>{tx('iva', { p: cotizacion.iva_porcentaje })}</span>
                    <span>{pesos(cotizacion.iva)}</span>
                  </li>
                )}
              </ul>
              {cupo < personas && <p className="aviso aviso--alerta">{tx('caben', { n: cupo, t: personas })}</p>}
              {cotizacion && (
                <div className="resumen__total">
                  <p><span>{tx('total')}</span> <strong>{pesos(cotizacion.total)}</strong></p>
                  <p className="suave"><span>{tx('anticipo')}</span> <span>{pesos(cotizacion.anticipo)}</span></p>
                </div>
              )}
            </>
          )}

          {error && <p className="aviso aviso--error" role="alert">{error}</p>}

          <div className="resumen__acciones">
            {paso > 0 && (
              <button type="button" className="btn btn--outline" onClick={() => ir(paso - 1)}>
                <ArrowLeft size={16} /> {tx('atras')}
              </button>
            )}
            {paso < 3 ? (
              <button type="button" className="btn btn--primary" disabled={!puedeSeguir} onClick={() => ir(paso + 1)}>
                {tx('continuar')} <ArrowRight size={16} />
              </button>
            ) : (
              <button type="submit" form="datos" className="btn btn--primary" disabled={enviando || !enLinea || !cotizacion}>
                {enviando ? tx('apartando') : tx('apartar')}
              </button>
            )}
          </div>
          <a className="resumen__ayuda" href={enlaceWhatsApp(ajustes.whatsapp, mensajeWhatsApp)} target="_blank" rel="noreferrer">
            <MessageCircle size={16} /> {tx('porWhatsApp')}
          </a>
        </aside>
      </div>
    </div>
  );
}
