import { Minus, Plus } from 'lucide-react';
import { useTexto } from '../../i18n/reserva';

type Props = { valor: number; min?: number; max: number; onChange: (n: number) => void; nombre: string };

export function Contador({ valor, min = 0, max, onChange, nombre }: Props) {
  const { tx } = useTexto();
  return (
    <div className="contador" role="group" aria-label={nombre}>
      <button type="button" onClick={() => onChange(valor - 1)} disabled={valor <= min} aria-label={`${tx('quitar')}: ${nombre}`}>
        <Minus size={16} />
      </button>
      <output>{valor}</output>
      <button type="button" onClick={() => onChange(valor + 1)} disabled={valor >= max} aria-label={`${tx('agregar')}: ${nombre}`}>
        <Plus size={16} />
      </button>
    </div>
  );
}
