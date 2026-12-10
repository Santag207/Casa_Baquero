/* Lo que se ve al escanear el QR de una reserva. */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BadgeCheck, CircleX, ScanLine } from 'lucide-react';
import { useTexto } from '../i18n/reserva';
import { verificarQR, type Verificacion } from '../lib/api';
import { fechaLarga } from '../lib/fechas';
import { supabase } from '../lib/supabase';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function Verificar() {
  const { qr = '' } = useParams();
  const { tx, lang } = useTexto();
  const [v, setV] = useState<Verificacion | null | undefined>(undefined);
  const [equipo, setEquipo] = useState(false);

  useEffect(() => {
    document.title = `${tx('verificar')} · Casa Baquero`;
    if (!UUID.test(qr)) {
      setV(null);
      return;
    }
    verificarQR(qr).then(setV).catch(() => setV(null));
    supabase?.rpc('es_personal').then(({ data }) => setEquipo(data === true));
  }, [qr, tx]);

  if (v === undefined) return <div className="angosto"><p className="suave">…</p></div>;

  const valida = Boolean(v && ['confirmada', 'completada'].includes(v.estado) && v.hoy <= v.salida);

  return (
    <div className="angosto">
      <div className={`verificacion ${valida ? 'verificacion--si' : 'verificacion--no'}`}>
        {valida ? <BadgeCheck size={56} /> : <CircleX size={56} />}
        <h1>{valida ? tx('valida') : tx('noValida')}</h1>
        {v && <p>{tx(`est_${v.estado}`)}</p>}
      </div>
      {v && (
        <section className="tarjeta">
          <dl className="datos">
            <div><dt>{tx('codigo')}</dt><dd>{v.codigo}</dd></div>
            <div><dt>{tx('nombre')}</dt><dd>{v.nombre}</dd></div>
            <div><dt>{tx('llegada')}</dt><dd>{fechaLarga(v.entrada, lang)}</dd></div>
            <div><dt>{tx('salida')}</dt><dd>{fechaLarga(v.salida, lang)}</dd></div>
            <div><dt>{tx('pasoCuartos')}</dt><dd>{v.habitaciones.join(', ')}</dd></div>
            <div><dt>{tx('cuantos')}</dt><dd>{v.personas}</dd></div>
          </dl>
          {valida && v.saldo_pendiente && <p className="aviso aviso--alerta">{tx('conSaldo')}</p>}
        </section>
      )}
      {v && equipo && (
        <Link to={`/recepcion/${qr}`} className="btn btn--primary">
          <ScanLine size={17} /> {tx('abrirRecepcion')}
        </Link>
      )}
    </div>
  );
}
