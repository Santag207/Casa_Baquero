/* Cuentas del equipo y la lista que se revisa al entregar un cuarto. */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ListChecks, MessageCircle, Pencil, Plus, ShieldCheck, Trash2, UserPlus, Wand2 } from 'lucide-react';
import {
  borrarItem, cambiarClave, crearPersona, editarPersona, eliminarPersona, equipo, guardarItem, itemsRevision, soyDueno,
} from '../../lib/api';
import { enlaceWhatsApp, normalizarTelefono } from '../../lib/fechas';
import type { ItemRevision, Persona, Rol } from '../../lib/tipos';

const ROL: Record<Rol, string> = { dueno: 'Dueño', administrador: 'Administrador', trabajador: 'Trabajador' };
const NUEVA = { nombre: '', correo: '', telefono: '', clave: '', rol: 'trabajador' as Exclude<Rol, 'dueno'> };

/** Contraseña al azar, sin letras que se confundan. */
function claveAlAzar(): string {
  const letras = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
  const numeros = '23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(12)), (n, i) => {
    const grupo = i % 4 === 3 ? numeros : letras;
    return grupo[n % grupo.length];
  }).join('');
}

export function Equipo({ darTarea }: { darTarea: (persona: string) => void }) {
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [dueno, setDueno] = useState(false);
  // La contraseña ya viene puesta: solo hay que escribir nombre y correo.
  const [nueva, setNueva] = useState(() => ({ ...NUEVA, clave: claveAlAzar() }));
  const [creada, setCreada] = useState<typeof NUEVA | null>(null);
  const [editando, setEditando] = useState<(Persona & { clave: string }) | null>(null);
  const [porBorrar, setPorBorrar] = useState('');
  const [items, setItems] = useState<ItemRevision[]>([]);
  const [punto, setPunto] = useState({ area: 'Habitación', nombre: '' });
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    const [lista, esDueno, puntos] = await Promise.all([equipo(), soyDueno(), itemsRevision(true)]);
    setPersonas(lista);
    setDueno(esDueno);
    setItems(puntos);
  }, []);

  useEffect(() => {
    cargar().catch((e: Error) => setError(e.message));
  }, [cargar]);

  const intentar = async (accion: () => Promise<unknown>) => {
    setError('');
    setOcupado(true);
    try {
      await accion();
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
    setOcupado(false);
  };

  const crear = (e: FormEvent) => {
    e.preventDefault();
    const d = { ...nueva, nombre: nueva.nombre.trim(), correo: nueva.correo.trim().toLowerCase(), telefono: normalizarTelefono(nueva.telefono) };
    setCreada(null);
    void intentar(async () => {
      await crearPersona(d);
      setCreada(d);
      setNueva({ ...NUEVA, clave: claveAlAzar() });
    });
  };

  const guardar = (e: FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    const { clave, ...p } = editando;
    void intentar(async () => {
      await editarPersona({ ...p, telefono: normalizarTelefono(p.telefono) });
      if (clave) await cambiarClave(p.user_id, clave);
      setEditando(null);
    });
  };

  return (
    <div className="dos-columnas">
      <div>
        {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        <section className="tarjeta">
          <h2>Tu equipo</h2>
          <ul className="filas">
            {personas.map((p) => {
              const nombre = p.nombre || p.correo;
              const puedo = p.rol === 'trabajador' || (p.rol === 'administrador' && dueno);
              return (
                <li key={p.user_id} className="persona">
                  <span>
                    <strong>{nombre} <em className={`rol rol--${p.rol}`}>{ROL[p.rol]}</em></strong>
                    {p.nombre && <small>{p.correo}</small>}
                    {p.rol === 'dueno'
                      ? <small><ShieldCheck size={13} /> Esta cuenta no se puede eliminar</small>
                      : <small>{p.telefono ? `WhatsApp +${p.telefono}` : 'Sin WhatsApp'}{!p.avisos && ' · sin avisos'}</small>}
                  </span>
                  {porBorrar !== p.user_id && (
                    <button type="button" className="btn btn--outline btn--chico" onClick={() => darTarea(p.user_id)}><ListChecks size={15} /> Dar tarea</button>
                  )}
                  {puedo && porBorrar !== p.user_id && (
                    <span className="botones">
                      <button type="button" className="boton-icono" aria-label={`Editar a ${nombre}`} onClick={() => setEditando(editando?.user_id === p.user_id ? null : { ...p, clave: '' })}><Pencil size={15} /></button>
                      <button type="button" className="boton-icono" aria-label={`Eliminar a ${nombre}`} onClick={() => setPorBorrar(p.user_id)}><Trash2 size={15} /></button>
                    </span>
                  )}
                  {porBorrar === p.user_id && (
                    <span className="botones">
                      <button type="button" className="btn btn--peligro btn--chico" disabled={ocupado} onClick={() => void intentar(async () => { await eliminarPersona(p.user_id); setPorBorrar(''); })}>Eliminar cuenta</button>
                      <button type="button" className="btn btn--outline btn--chico" onClick={() => setPorBorrar('')}>No</button>
                    </span>
                  )}
                  {editando?.user_id === p.user_id && (
                    <form onSubmit={guardar} className="formulario persona__editar">
                      <div className="fila">
                        <label className="campo"><span>Nombre</span><input maxLength={60} value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} /></label>
                        <label className="campo"><span>WhatsApp</span><input inputMode="tel" value={editando.telefono} onChange={(e) => setEditando({ ...editando, telefono: e.target.value })} /></label>
                      </div>
                      <label className="campo"><span>Contraseña nueva (opcional)</span><input autoComplete="new-password" minLength={8} maxLength={72} value={editando.clave} onChange={(e) => setEditando({ ...editando, clave: e.target.value })} /></label>
                      <label className="casilla"><input type="checkbox" checked={editando.avisos} onChange={(e) => setEditando({ ...editando, avisos: e.target.checked })} /> Recibe avisos</label>
                      <button className="btn btn--primary btn--chico" disabled={ocupado}>Guardar</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="tarjeta">
          <h2>Agregar persona</h2>
          <form onSubmit={crear} className="formulario">
            {dueno && (
              <label className="campo">
                <span>Qué puede hacer</span>
                <select value={nueva.rol} onChange={(e) => setNueva({ ...nueva, rol: e.target.value as typeof nueva.rol })}>
                  <option value="trabajador">Trabajador: recepción y aseo</option>
                  <option value="administrador">Administrador: todo el panel</option>
                </select>
              </label>
            )}
            <div className="fila">
              <label className="campo"><span>Nombre</span><input required maxLength={60} autoComplete="off" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></label>
              <label className="campo"><span>Correo</span><input type="email" required maxLength={120} autoComplete="off" value={nueva.correo} onChange={(e) => setNueva({ ...nueva, correo: e.target.value })} /></label>
            </div>
            <div className="fila">
              <label className="campo"><span>WhatsApp (opcional)</span><input inputMode="tel" autoComplete="off" value={nueva.telefono} onChange={(e) => setNueva({ ...nueva, telefono: e.target.value })} /></label>
              <label className="campo"><span>Contraseña</span><input required minLength={8} maxLength={72} autoComplete="new-password" value={nueva.clave} onChange={(e) => setNueva({ ...nueva, clave: e.target.value })} /><small>Mínimo 8, con letras y números.</small></label>
            </div>
            <div className="botones">
              <button type="button" className="btn btn--outline btn--chico" onClick={() => setNueva({ ...nueva, clave: claveAlAzar() })}><Wand2 size={15} /> Otra contraseña</button>
              <button className="btn btn--primary btn--chico" disabled={ocupado}><UserPlus size={15} /> Crear cuenta</button>
            </div>
          </form>
          {creada && (
            <div className="aviso aviso--bien" role="status">
              <p><strong>{creada.nombre} ya puede entrar</strong> en {window.location.host}/app<br />Correo: {creada.correo}<br />Contraseña: {creada.clave}</p>
              <p>Anótala ahora: no se vuelve a mostrar.</p>
              {creada.telefono && (
                // La contraseña no va en el enlace: quedaría guardada en historiales.
                <a href={enlaceWhatsApp(creada.telefono, `Hola ${creada.nombre}, ya tienes cuenta de Casa Baquero.\n\nEntra en ${window.location.origin}/app\nCorreo: ${creada.correo}\n\nLa contraseña te la paso aparte.`)} target="_blank" rel="noreferrer">
                  <MessageCircle size={15} /> Enviarle el enlace
                </a>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="tarjeta">
        <h2>Lista de revisión</h2>
        <p className="suave">Lo que se revisa cuando el huésped entra y cuando sale.</p>
        <form
          className="formulario"
          onSubmit={(e) => {
            e.preventDefault();
            if (!punto.nombre.trim()) return;
            void intentar(async () => {
              await guardarItem({ area: punto.area.trim() || 'General', nombre: punto.nombre.trim(), orden: Math.max(0, ...items.map((i) => i.orden)) + 1 });
              setPunto({ ...punto, nombre: '' });
            });
          }}
        >
          <div className="fila">
            <label className="campo"><span>Lugar</span><input maxLength={40} value={punto.area} onChange={(e) => setPunto({ ...punto, area: e.target.value })} /></label>
            <label className="campo"><span>Qué revisar</span><input maxLength={80} value={punto.nombre} onChange={(e) => setPunto({ ...punto, nombre: e.target.value })} /></label>
          </div>
          <button className="btn btn--outline btn--chico"><Plus size={15} /> Agregar</button>
        </form>
        <ul className="filas">
          {items.map((i) => (
            <li key={i.id} className="conflicto">
              <span><strong>{i.nombre}</strong><small>{i.area}</small></span>
              <button type="button" className="boton-icono" aria-label={`Borrar ${i.nombre}`} onClick={() => void intentar(() => borrarItem(i.id))}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
