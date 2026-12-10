import { useEffect, useState, type FormEvent } from 'react';
import { useCatalogo } from '../../context/Catalogo';
import { guardarAjustes, guardarDatosPago, leerDatosPago } from '../../lib/api';
import { normalizarTelefono } from '../../lib/fechas';
import type { Ajustes as TipoAjustes, DatosPago } from '../../lib/tipos';
import { AvisosCelular } from '../AvisosCelular';

const NUMEROS: [keyof TipoAjustes, string, number, number][] = [
  ['iva_porcentaje', 'IVA sobre el hospedaje (%)', 0, 30],
  ['anticipo_porcentaje', 'Anticipo para apartar (%)', 0, 100],
  ['horas_apartado', 'Horas para pagar antes de liberar', 1, 168],
  ['max_noches', 'Máximo de noches por reserva', 1, 90],
];

export function Ajustes() {
  const { ajustes, recargar } = useCatalogo();
  const [form, setForm] = useState(ajustes);
  const [pago, setPago] = useState<DatosPago | null>(null);
  const [estado, setEstado] = useState('');
  const [error, setError] = useState('');

  useEffect(() => setForm(ajustes), [ajustes]);
  useEffect(() => {
    leerDatosPago().then(setPago).catch((e: Error) => setError(e.message));
  }, []);

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    setEstado('Guardando…');
    setError('');
    try {
      await guardarAjustes({
        ...form,
        whatsapp: normalizarTelefono(form.whatsapp),
        url_sitio: form.url_sitio.trim().replace(/\/+$/, ''),
      });
      // No pisar los datos de pago si no alcanzaron a cargar.
      if (pago) await guardarDatosPago({ ...pago, correo_avisos: pago.correo_avisos.trim(), telefono_avisos: normalizarTelefono(pago.telefono_avisos) });
      await recargar();
      setEstado('Cambios guardados ✓');
    } catch (err) {
      setEstado('');
      setError(err instanceof Error ? err.message : 'No se pudo guardar. Revisa los valores.');
    }
  };

  const campoPago = (k: keyof DatosPago, v: string) => {
    setPago((p) => (p ? { ...p, [k]: v } : p));
    setEstado('');
  };

  return (
    <div className="dos-columnas">
      <form onSubmit={guardar}>
        <section className="tarjeta formulario">
          <h2>Cómo te pagan</h2>
          <label className="campo">
            <span>Instrucciones de pago</span>
            <textarea rows={5} maxLength={2000} disabled={!pago} value={pago?.instrucciones ?? ''} onChange={(e) => campoPago('instrucciones', e.target.value)} />
            <small>Lo ve cada persona después de reservar: tu Nequi o cuenta y a nombre de quién.</small>
          </label>
          <label className="campo">
            <span>Correo donde llegan las reservas</span>
            <input type="email" maxLength={120} disabled={!pago} value={pago?.correo_avisos ?? ''} onChange={(e) => campoPago('correo_avisos', e.target.value)} />
          </label>
          <label className="campo">
            <span>Tu WhatsApp para avisos (privado)</span>
            <input inputMode="tel" disabled={!pago} value={pago?.telefono_avisos ?? ''} onChange={(e) => campoPago('telefono_avisos', e.target.value)} />
          </label>
        </section>

        <section className="tarjeta formulario">
          <h2>La página</h2>
          <label className="campo">
            <span>WhatsApp público del hotel</span>
            <input required inputMode="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} />
          </label>
          <label className="campo">
            <span>Dirección de la página en internet</span>
            <input type="url" placeholder="https://…" value={form.url_sitio} onChange={(e) => setForm({ ...form, url_sitio: e.target.value })} />
            <small>La usan el código QR y los correos.</small>
          </label>
          <div className="fila">
            <label className="campo"><span>Hora de entrada</span><input maxLength={20} value={form.hora_entrada} onChange={(e) => setForm({ ...form, hora_entrada: e.target.value })} /></label>
            <label className="campo"><span>Hora de salida</span><input maxLength={20} value={form.hora_salida} onChange={(e) => setForm({ ...form, hora_salida: e.target.value })} /></label>
          </div>
          <div className="fila">
            {NUMEROS.map(([k, etiqueta, min, max]) => (
              <label key={k} className="campo">
                <span>{etiqueta}</span>
                <input type="number" required min={min} max={max} value={form[k]} onChange={(e) => setForm({ ...form, [k]: Math.round(Number(e.target.value)) })} />
              </label>
            ))}
          </div>
        </section>
        {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        <button className="btn btn--primary" disabled={estado === 'Guardando…'}>{estado || 'Guardar cambios'}</button>
      </form>

      <AvisosCelular />
    </div>
  );
}
