/* Activar las notificaciones en este celular o computador. */
import { useEffect, useState } from 'react';
import { BellOff, BellRing } from 'lucide-react';
import { activarAvisos, desactivarAvisos, estadoAvisos, probarAviso, type EstadoAvisos } from '../lib/avisos';

export function AvisosCelular() {
  const [estado, setEstado] = useState<EstadoAvisos | null>(null);
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    estadoAvisos().then(setEstado).catch(() => setEstado('no-disponible'));
  }, []);

  const hacer = async (accion: () => Promise<string | void>) => {
    setOcupado(true);
    setMensaje('');
    try {
      setMensaje((await accion()) || '');
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'No se pudo.');
    }
    setEstado(await estadoAvisos().catch(() => 'no-disponible' as const));
    setOcupado(false);
  };

  return (
    <section className="tarjeta avisos-celular">
      <h2>Avisos en este celular</h2>
      <p className="suave">
        Recibe una notificación cuando entra una reserva, cuando suben un pago, si dos canales venden la misma
        noche y cada mañana con las llegadas del día.
      </p>
      {estado === 'no-disponible' && (
        <p className="aviso aviso--alerta">
          Este navegador no permite avisos. En iPhone, primero instala la app (Compartir → Agregar a inicio) y ábrela desde el ícono.
        </p>
      )}
      {estado === 'bloqueados' && (
        <p className="aviso aviso--alerta">Los avisos están bloqueados. Actívalos en los permisos del navegador para esta página.</p>
      )}
      {estado === 'apagados' && (
        <button type="button" className="btn btn--primary btn--chico" disabled={ocupado} onClick={() => void hacer(async () => { await activarAvisos(); return 'Avisos activados.'; })}>
          <BellRing size={16} /> Activar avisos
        </button>
      )}
      {estado === 'activos' && (
        <div className="botones">
          <button type="button" className="btn btn--outline btn--chico" disabled={ocupado} onClick={() => void hacer(probarAviso)}>
            <BellRing size={16} /> Enviar el resumen de hoy
          </button>
          <button type="button" className="btn btn--ghost btn--chico" disabled={ocupado} onClick={() => void hacer(desactivarAvisos)}>
            <BellOff size={16} /> Apagar
          </button>
        </div>
      )}
      {mensaje && <p className="aviso aviso--bien" role="status">{mensaje}</p>}
    </section>
  );
}
