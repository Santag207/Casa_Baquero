/* Habitaciones, extras, temporadas y ajustes. Vienen de la base de datos;
   mientras carga (o si falla) se muestra la copia incluida en la página. */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import respaldo from '../data/respaldo.json';
import { cargarCatalogo } from '../lib/api';
import { nochesDe } from '../lib/fechas';
import { supabase } from '../lib/supabase';
import type { Ajustes, Extra, Habitacion, Temporada } from '../lib/tipos';

type Datos = {
  habitaciones: Habitacion[];
  extras: Extra[];
  temporadas: Temporada[];
  ajustes: Ajustes;
};

type Valor = Datos & {
  /** `true` cuando los datos vienen de la base: solo así se puede reservar en línea. */
  enLinea: boolean;
  cargando: boolean;
  recargar: () => Promise<void>;
};

const Contexto = createContext<Valor | null>(null);

export function CatalogoProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<Datos>(respaldo as Datos);
  const [enLinea, setEnLinea] = useState(false);
  const [cargando, setCargando] = useState(Boolean(supabase));

  const recargar = useCallback(async () => {
    if (!supabase) return;
    try {
      setDatos(await cargarCatalogo());
      setEnLinea(true);
    } catch (e) {
      console.error(e);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void recargar();
  }, [recargar]);

  return <Contexto.Provider value={{ ...datos, enLinea, cargando, recargar }}>{children}</Contexto.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCatalogo() {
  const v = useContext(Contexto);
  if (!v) throw new Error('Falta CatalogoProvider');
  return v;
}

export type Nivel = 'baja' | 'media' | 'alta';

// eslint-disable-next-line react-refresh/only-export-components
export function nivelDe(fecha: string, temporadas: Temporada[]): Nivel {
  const que = temporadas.filter((t) => fecha >= t.desde && fecha <= t.hasta);
  if (que.some((t) => t.nivel === 'alta')) return 'alta';
  return que.length ? 'media' : 'baja';
}

/** Valor del hospedaje sin IVA, para mostrar en las tarjetas. El total oficial lo da el servidor. */
// eslint-disable-next-line react-refresh/only-export-components
export function valorEstadia(h: Habitacion, entrada: string, salida: string, temporadas: Temporada[]) {
  return nochesDe(entrada, salida).reduce((suma, n) => suma + h[`precio_${nivelDe(n, temporadas)}`], 0);
}

/** Los cuartos reales que ocupa una habitación (la cabaña completa son dos). */
// eslint-disable-next-line react-refresh/only-export-components
export const cuartosDe = (h: Habitacion) => (h.componentes.length ? h.componentes : [h.id]);
