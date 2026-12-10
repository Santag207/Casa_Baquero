/* Tarifas por habitación, temporadas y extras. */
import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useCatalogo } from '../../context/Catalogo';
import { borrarTemporada, guardarExtra, guardarHabitacion, guardarTemporada } from '../../lib/api';
import { fechaCorta, hoyISO } from '../../lib/fechas';
import type { Extra, Habitacion } from '../../lib/tipos';

export function Precios() {
  const { habitaciones, temporadas, extras, recargar } = useCatalogo();
  const [error, setError] = useState('');
  const [nueva, setNueva] = useState({ nombre: '', nivel: 'alta' as 'alta' | 'media', desde: '', hasta: '' });

  const intentar = async (accion: () => Promise<unknown>) => {
    setError('');
    try {
      await accion();
      await recargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar. Revisa los valores.');
    }
  };

  const agregarTemporada = (e: FormEvent) => {
    e.preventDefault();
    void intentar(async () => {
      await guardarTemporada(nueva);
      setNueva({ ...nueva, nombre: '', desde: '', hasta: '' });
    });
  };

  return (
    <div className="precios">
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}

      <section className="tarjeta">
        <h2>Habitaciones</h2>
        <p className="suave">Precio por noche antes de IVA. Se guarda al salir de la casilla.</p>
        <div className="tabla-scroll">
          <table className="tabla">
            <thead><tr><th>Habitación</th><th>Baja</th><th>Media</th><th>Alta</th><th>Personas</th><th>Visible</th></tr></thead>
            <tbody>
              {habitaciones.map((h) => <FilaHabitacion key={h.id} h={h} guardar={(c) => void intentar(() => guardarHabitacion(h.id, c))} />)}
            </tbody>
          </table>
        </div>
      </section>

      <section className="tarjeta">
        <h2>Temporadas</h2>
        <p className="suave">Lo que no esté en esta lista se cobra como temporada baja.</p>
        <form onSubmit={agregarTemporada} className="formulario">
          <div className="fila">
            <label className="campo"><span>Nombre</span><input required maxLength={60} placeholder="Ej: Puente de julio" value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></label>
            <label className="campo"><span>Nivel</span>
              <select value={nueva.nivel} onChange={(e) => setNueva({ ...nueva, nivel: e.target.value as 'alta' | 'media' })}>
                <option value="alta">Alta</option>
                <option value="media">Media</option>
              </select>
            </label>
            <label className="campo"><span>Desde</span><input required type="date" value={nueva.desde} onChange={(e) => setNueva({ ...nueva, desde: e.target.value })} /></label>
            <label className="campo"><span>Hasta (incluido)</span><input required type="date" min={nueva.desde} value={nueva.hasta} onChange={(e) => setNueva({ ...nueva, hasta: e.target.value })} /></label>
          </div>
          <button className="btn btn--outline btn--chico"><Plus size={15} /> Agregar temporada</button>
        </form>
        <ul className="filas">
          {temporadas.filter((t) => t.hasta >= hoyISO()).map((t) => (
            <li key={t.id} className="conflicto">
              <span>
                <strong>{t.nombre} <em className={`nivel nivel--${t.nivel}`}>{t.nivel}</em></strong>
                <small>{fechaCorta(t.desde)} → {fechaCorta(t.hasta)} {t.hasta.slice(0, 4)}</small>
              </span>
              <button type="button" className="boton-icono" aria-label={`Borrar ${t.nombre}`} onClick={() => void intentar(() => borrarTemporada(t.id))}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      </section>

      <section className="tarjeta">
        <h2>Extras</h2>
        <div className="tabla-scroll">
          <table className="tabla">
            <thead><tr><th>Extra</th><th>Precio</th><th>Máximo</th><th>Disponible</th></tr></thead>
            <tbody>
              {extras.map((x) => <FilaExtra key={x.id} x={x} guardar={(c) => void intentar(() => guardarExtra({ ...x, ...c }))} />)}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Numero({ valor, guardar, etiqueta, min = 0 }: { valor: number; guardar: (n: number) => void; etiqueta: string; min?: number }) {
  return (
    <input
      type="number"
      min={min}
      defaultValue={valor}
      key={valor}
      aria-label={etiqueta}
      onBlur={(e) => {
        const n = Math.round(Number(e.target.value));
        if (n >= min && n !== valor) guardar(n);
      }}
    />
  );
}

function FilaHabitacion({ h, guardar }: { h: Habitacion; guardar: (c: Partial<Habitacion>) => void }) {
  return (
    <tr>
      <th scope="row">{h.nombre}</th>
      <td><Numero valor={h.precio_baja} etiqueta={`${h.nombre}, temporada baja`} guardar={(n) => guardar({ precio_baja: n })} /></td>
      <td><Numero valor={h.precio_media} etiqueta={`${h.nombre}, temporada media`} guardar={(n) => guardar({ precio_media: n })} /></td>
      <td><Numero valor={h.precio_alta} etiqueta={`${h.nombre}, temporada alta`} guardar={(n) => guardar({ precio_alta: n })} /></td>
      <td><Numero valor={h.capacidad} min={1} etiqueta={`${h.nombre}, personas`} guardar={(n) => guardar({ capacidad: n })} /></td>
      <td><input type="checkbox" checked={h.activa} aria-label={`${h.nombre} visible`} onChange={(e) => guardar({ activa: e.target.checked })} /></td>
    </tr>
  );
}

function FilaExtra({ x, guardar }: { x: Extra; guardar: (c: Partial<Extra>) => void }) {
  return (
    <tr>
      <th scope="row">{x.nombre}</th>
      <td><Numero valor={x.precio} etiqueta={`${x.nombre}, precio`} guardar={(n) => guardar({ precio: n })} /></td>
      <td><Numero valor={x.maximo} min={1} etiqueta={`${x.nombre}, máximo`} guardar={(n) => guardar({ maximo: n })} /></td>
      <td><input type="checkbox" checked={x.activo} aria-label={`${x.nombre} disponible`} onChange={(e) => guardar({ activo: e.target.checked })} /></td>
    </tr>
  );
}
