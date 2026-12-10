/* Las tareas del equipo. El administrador las reparte; cada trabajador ve las
   suyas y las marca con un toque. El aseo de un cuarto se anota solo cuando
   el huésped sale. */
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import {
  BedDouble, Check, ClipboardList, Coffee, DoorOpen, MessageCircle, PartyPopper, Plus, Sparkles, Trash2, Waves, Wrench, X,
} from 'lucide-react';
import { useCatalogo } from '../../context/Catalogo';
import { asignarTarea, avisarTarea, borrarTarea, equipo, guardarTarea, listarTareas, marcarTarea } from '../../lib/api';
import { enlaceWhatsApp, fechaCorta, sumarDias } from '../../lib/fechas';
import type { ListaTareas, Persona, Tarea } from '../../lib/tipos';

const ATAJOS = ['Asear', 'Cambiar sábanas y toallas', 'Limpiar la piscina', 'Preparar desayunos', 'Recibir huéspedes', 'Arreglar un daño'];
/** Un dibujo y un color por tipo de tarea, para reconocerlas de un vistazo. */
const TIPOS: [RegExp, typeof Check, string][] = [
  [/^ase(ar|o)/i, Sparkles, '#1b8a6a'],
  [/piscina/i, Waves, '#1f78a8'],
  [/desayun|comida|almuerzo|cena|cocin/i, Coffee, '#b06b16'],
  [/s[aá]bana|toalla|cama/i, BedDouble, '#7a62c4'],
  [/recib|hu[eé]sped|llegada/i, DoorOpen, '#a68b5c'],
  [/arregl|daño|bombill|repar|revis/i, Wrench, '#c0552f'],
];
const tipoDe = (titulo: string) => TIPOS.find(([patron]) => patron.test(titulo)) ?? [null, ClipboardList, '#5f7a72'] as const;

const VACIA = { titulo: '', nota: '', habitacion_id: '', asignada_a: '', fecha: '', diaria: false };

export function Tareas({ admin, para }: { admin: boolean; para?: string }) {
  const { habitaciones } = useCatalogo();
  const cuartos = habitaciones.filter((h) => !h.componentes.length);
  const [datos, setDatos] = useState<ListaTareas | null>(null);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [abierta, setAbierta] = useState(Boolean(para));
  const [nueva, setNueva] = useState({ ...VACIA, asignada_a: para ?? '' });
  const [avisar, setAvisar] = useState<{ persona: Persona; titulo: string } | null>(null);
  const [porBorrar, setPorBorrar] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try {
      setDatos(await listarTareas());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las tareas.');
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

  useEffect(() => {
    if (admin) equipo().then(setPersonas).catch(() => {});
  }, [admin]);

  const intentar = async (accion: () => Promise<unknown>) => {
    setError('');
    try {
      await accion();
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
  };

  const nombreDe = (p: Persona) => p.nombre || p.correo.split('@')[0];
  const esAseo = nueva.titulo === 'Asear';

  const crear = (e: FormEvent) => {
    e.preventDefault();
    const cuarto = cuartos.find((c) => c.id === nueva.habitacion_id);
    if (esAseo && !cuarto) return setError('Elige cuál habitación hay que asear.');
    if (!nueva.titulo.trim()) return setError('Toca una opción o escribe qué hay que hacer.');
    const titulo = esAseo ? `Asear ${cuarto!.nombre}` : nueva.titulo.trim();
    setGuardando(true);
    setAvisar(null);
    void intentar(async () => {
      const id = await guardarTarea({ ...nueva, titulo, es_aseo: esAseo });
      const persona = personas.find((p) => p.user_id === nueva.asignada_a);
      if (persona) {
        void avisarTarea(id);
        if (persona.telefono) setAvisar({ persona, titulo });
      }
      setNueva(VACIA);
      setAbierta(false);
    }).finally(() => setGuardando(false));
  };

  const hoy = datos?.hoy ?? '';
  const tareas = datos?.tareas ?? [];
  const pendientes = tareas.filter((t) => !t.hecha);
  const grupos: [string, Tarea[]][] = [
    ['Atrasadas', pendientes.filter((t) => t.fecha < hoy)],
    ['Para hoy', pendientes.filter((t) => t.fecha === hoy)],
    ['Próximas', pendientes.filter((t) => t.fecha > hoy)],
    ['Hechas hoy', tareas.filter((t) => t.hecha)],
  ];

  const hechas = tareas.length - pendientes.length;
  const dibujo = (titulo: string) => {
    const [, Icono, color] = tipoDe(titulo);
    return <i className="tarea__icono" style={{ '--c': color } as CSSProperties} aria-hidden><Icono size={21} /></i>;
  };

  const fila = (t: Tarea) => (
    <li key={t.id} className={`tarea${t.hecha ? ' tarea--hecha' : ''}${!t.hecha && t.fecha < hoy ? ' tarea--atrasada' : ''}`}>
      {dibujo(t.titulo)}
      <span className="tarea__texto">
        <strong>{t.titulo}</strong>
        <small>
          {[
            t.habitacion && !t.titulo.includes(t.habitacion) ? t.habitacion : '',
            t.fecha !== hoy && !t.hecha ? fechaCorta(t.fecha) : '',
            t.diaria ? 'Todos los días' : '',
            t.nota,
            t.hecha && t.hecha_por ? `La hizo ${t.hecha_por}` : '',
            !admin && !t.hecha ? (t.mia ? 'Para ti' : 'Para quien pueda') : '',
          ].filter(Boolean).join(' · ')}
        </small>
      </span>
      <button
        type="button"
        className="tarea__marca"
        aria-pressed={t.hecha}
        aria-label={t.hecha ? `Desmarcar: ${t.titulo}` : `Marcar como hecha: ${t.titulo}`}
        onClick={() => void intentar(() => marcarTarea(t.id, !t.hecha))}
      >
        <Check size={22} strokeWidth={3} />
      </button>
      {admin && !t.hecha && (
        <span className="tarea__acciones">
          <select
            aria-label={`Quién hace: ${t.titulo}`}
            className={t.asignada_a ? '' : 'tarea__sin-nadie'}
            value={t.asignada_a ?? ''}
            onChange={(e) => {
              const quien = e.target.value;
              void intentar(async () => {
                await asignarTarea(t.id, quien || null);
                if (quien) void avisarTarea(t.id);
              });
            }}
          >
            <option value="">Cualquiera</option>
            {personas.map((p) => <option key={p.user_id} value={p.user_id}>{nombreDe(p)}</option>)}
          </select>
          {porBorrar === t.id ? (
            <button type="button" className="btn btn--peligro btn--chico" onClick={() => void intentar(() => borrarTarea(t.id))}>Borrar</button>
          ) : (
            <button type="button" className="boton-icono" aria-label={`Borrar: ${t.titulo}`} onClick={() => setPorBorrar(t.id)}><Trash2 size={15} /></button>
          )}
        </span>
      )}
    </li>
  );

  const opcion = (activa: boolean, texto: string, elegir: () => void, conDibujo = false) => {
    const Icono = tipoDe(texto)[1];
    return (
      <button key={texto} type="button" className={`filtro${activa ? ' filtro--activo' : ''}`} aria-pressed={activa} onClick={elegir}>
        {conDibujo && <Icono size={16} aria-hidden />} {texto}
      </button>
    );
  };

  return (
    <section className="tareas">
      <div className="titulo-fila">
        <h2>{admin ? 'Tareas del equipo' : 'Tus tareas'} {pendientes.length > 0 && <span className="cuenta">{pendientes.length}</span>}</h2>
        {admin && (
          <button type="button" className="btn btn--primary btn--chico" aria-expanded={abierta} onClick={() => setAbierta(!abierta)}>
            {abierta ? <><X size={16} /> Cerrar</> : <><Plus size={16} /> Nueva tarea</>}
          </button>
        )}
      </div>

      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      {avisar && (
        <p className="aviso aviso--bien" role="status">
          Listo, {nombreDe(avisar.persona)} ya la ve en su app.{' '}
          <a href={enlaceWhatsApp(avisar.persona.telefono, `Hola ${nombreDe(avisar.persona)}, te dejé una tarea: ${avisar.titulo}.\n${window.location.origin}/app`)} target="_blank" rel="noreferrer">
            <MessageCircle size={15} /> Avisarle también por WhatsApp
          </a>
        </p>
      )}

      {admin && abierta && (
        <form onSubmit={crear} className="tarjeta formulario tareas__nueva">
          <fieldset className="campo">
            <legend>1. ¿Qué hay que hacer?</legend>
            <div className="elegir">{ATAJOS.map((a) => opcion(nueva.titulo === a, a, () => setNueva({ ...nueva, titulo: a }), true))}</div>
            <input aria-label="Otra cosa" placeholder="o escríbelo aquí" maxLength={120} value={ATAJOS.includes(nueva.titulo) ? '' : nueva.titulo} onChange={(e) => setNueva({ ...nueva, titulo: e.target.value })} />
          </fieldset>

          <fieldset className="campo">
            <legend>2. ¿Quién?</legend>
            <div className="elegir">
              {opcion(!nueva.asignada_a, 'Cualquiera', () => setNueva({ ...nueva, asignada_a: '' }))}
              {personas.map((p) => opcion(nueva.asignada_a === p.user_id, nombreDe(p), () => setNueva({ ...nueva, asignada_a: p.user_id })))}
            </div>
          </fieldset>

          <fieldset className="campo">
            <legend>3. ¿Cuándo y dónde?</legend>
            <div className="elegir">
              {opcion(!nueva.fecha || nueva.fecha === hoy, 'Hoy', () => setNueva({ ...nueva, fecha: '' }))}
              {opcion(nueva.fecha === sumarDias(hoy || '2000-01-01', 1), 'Mañana', () => setNueva({ ...nueva, fecha: sumarDias(hoy, 1) }))}
              <input type="date" aria-label="Otro día" min={hoy} value={nueva.fecha || hoy} onChange={(e) => setNueva({ ...nueva, fecha: e.target.value })} />
            </div>
            <select aria-label="Habitación" value={nueva.habitacion_id} onChange={(e) => setNueva({ ...nueva, habitacion_id: e.target.value })}>
              <option value="">{esAseo ? 'Elige la habitación' : 'Sin habitación (zonas comunes)'}</option>
              {cuartos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </fieldset>

          <label className="campo"><span>Nota (opcional)</span><input maxLength={500} value={nueva.nota} onChange={(e) => setNueva({ ...nueva, nota: e.target.value })} /></label>
          <label className="casilla"><input type="checkbox" checked={nueva.diaria} onChange={(e) => setNueva({ ...nueva, diaria: e.target.checked })} /> Repetir todos los días</label>
          <button className="btn btn--primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Asignar tarea'}</button>
        </form>
      )}

      {!datos && !error && <p className="suave">Cargando…</p>}
      {datos && tareas.length > 0 && pendientes.length > 0 && (
        <div className="progreso">
          <p><strong>{hechas} de {tareas.length}</strong> hechas</p>
          <div className="progreso__barra" role="progressbar" aria-valuemin={0} aria-valuemax={tareas.length} aria-valuenow={hechas} aria-label="Tareas hechas">
            <span style={{ transform: `scaleX(${hechas / tareas.length})` }} />
          </div>
        </div>
      )}
      {datos && !pendientes.length && (
        <p className="tareas__al-dia">
          <PartyPopper size={30} aria-hidden />
          <strong>¡Todo al día!</strong>
          <span>No hay tareas pendientes.</span>
        </p>
      )}
      {grupos.map(([titulo, lista]) =>
        lista.length ? (
          <div key={titulo}>
            <h3>{titulo}</h3>
            <ul className="tareas__lista">{lista.map(fila)}</ul>
          </div>
        ) : null
      )}
    </section>
  );
}
