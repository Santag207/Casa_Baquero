/* Calendario de rango: muestra lo ocupado y marca las temporadas. */
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { nivelDe, useCatalogo } from '../../context/Catalogo';
import { useTexto } from '../../i18n/reserva';
import { hoyISO, nochesDe, nombreMes, sumarDias } from '../../lib/fechas';

type Props = {
  entrada: string;
  salida: string;
  /** ¿Se puede dormir esa noche? */
  libre: (noche: string) => boolean;
  onChange?: (entrada: string, salida: string) => void;
};

const mesDe = (iso: string) => `${iso.slice(0, 7)}-01`;
const sumarMes = (mes: string, n: number) => {
  const d = new Date(`${mes}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};

export function Calendario({ entrada, salida, libre, onChange }: Props) {
  const { tx, lang } = useTexto();
  const { temporadas, ajustes } = useCatalogo();
  const hoy = hoyISO();
  const [mes, setMes] = useState(mesDe(entrada || hoy));
  const eligiendoSalida = Boolean(entrada && !salida);

  const puedeSalir = (dia: string) =>
    eligiendoSalida && dia > entrada && nochesDe(entrada, dia).length <= ajustes.max_noches &&
    nochesDe(entrada, dia).every(libre);

  const tocar = (dia: string) => {
    if (!onChange) return;
    if (puedeSalir(dia)) onChange(entrada, dia);
    else if (dia >= hoy && libre(dia)) onChange(dia, '');
  };

  const dibujar = (primero: string) => {
    const inicio = (new Date(`${primero}T00:00:00Z`).getUTCDay() + 6) % 7; // lunes primero
    const largo = nochesDe(primero, sumarMes(primero, 1)).length;
    return (
      <div className="cal__mes" key={primero}>
        <p className="cal__titulo">{nombreMes(primero, lang)}</p>
        <div className="cal__rejilla">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="cal__semana" aria-hidden>
              {new Intl.DateTimeFormat(lang, { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + i)))}
            </span>
          ))}
          {Array.from({ length: inicio }, (_, i) => <span key={`v${i}`} />)}
          {Array.from({ length: largo }, (_, i) => {
            const dia = sumarDias(primero, i);
            const pasado = dia < hoy;
            const ocupado = !pasado && !libre(dia);
            const extremo = dia === entrada || dia === salida;
            const dentro = entrada && salida && dia > entrada && dia < salida;
            const nivel = nivelDe(dia, temporadas);
            const activo = Boolean(onChange) && !pasado && (!ocupado || puedeSalir(dia));
            return (
              <button
                key={dia}
                type="button"
                className={[
                  'cal__dia',
                  extremo && 'cal__dia--extremo',
                  entrada && salida && dia === entrada && 'cal__dia--inicio',
                  entrada && dia === salida && 'cal__dia--fin',
                  dentro && 'cal__dia--dentro',
                  ocupado && !extremo && 'cal__dia--ocupado',
                ].filter(Boolean).join(' ')}
                disabled={!activo}
                aria-pressed={extremo}
                aria-label={`${dia}${ocupado ? `, ${tx('ocupado')}` : ''}`}
                onClick={() => tocar(dia)}
              >
                {i + 1}
                {!pasado && !ocupado && nivel !== 'baja' && <i className={`cal__nivel cal__nivel--${nivel}`} />}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="cal">
      <div className="cal__nav">
        <button type="button" onClick={() => setMes(sumarMes(mes, -1))} disabled={mes <= mesDe(hoy)} aria-label={tx('mesAnterior')}>
          <ChevronLeft size={18} />
        </button>
        <button type="button" onClick={() => setMes(sumarMes(mes, 1))} disabled={mes >= sumarMes(mesDe(hoy), 17)} aria-label={tx('mesSiguiente')}>
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="cal__meses">
        {dibujar(mes)}
        {dibujar(sumarMes(mes, 1))}
      </div>
      <ul className="cal__leyenda">
        <li><i className="cal__nivel cal__nivel--alta" /> {tx('tempAlta')}</li>
        <li><i className="cal__nivel cal__nivel--media" /> {tx('tempMedia')}</li>
        <li><s>15</s> {tx('ocupado')}</li>
      </ul>
    </div>
  );
}
