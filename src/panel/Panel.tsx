/* Panel del dueño y los administradores. */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, LogOut, ScanLine } from 'lucide-react';
import { InstalarApp } from '../components/hotel/InstalarApp';
import { cerrarSesion } from '../lib/api';
import { Protegido } from './Acceso';
import { Ajustes } from './vistas/Ajustes';
import { Calendario } from './vistas/Calendario';
import { Canales } from './vistas/Canales';
import { Equipo } from './vistas/Equipo';
import { Hoy } from './vistas/Hoy';
import { Precios } from './vistas/Precios';
import { Reservas } from './vistas/Reservas';

const VISTAS = [
  ['hoy', 'Hoy'],
  ['calendario', 'Calendario'],
  ['reservas', 'Reservas'],
  ['canales', 'Booking y Airbnb'],
  ['precios', 'Precios y extras'],
  ['equipo', 'Equipo'],
  ['ajustes', 'Ajustes y avisos'],
] as const;

export function Panel() {
  return (
    <Protegido rol="admin" titulo="Panel del hotel">
      <Contenido />
    </Protegido>
  );
}

function Contenido() {
  const [params, setParams] = useSearchParams();
  const [vista, setVista] = useState<string>(() => params.get('ver') ?? 'hoy');

  const cambiar = (v: string) => {
    setVista(v);
    setParams(v === 'hoy' ? {} : { ver: v }, { replace: true });
  };

  return (
    <div className="panel-app">
      <header className="panel-app__barra">
        <span className="panel-app__marca">
          <img src="/images/hero/logo-hotel-casa-baquero.png" alt="" /> Panel
        </span>
        <Link to="/recepcion" className="boton-icono" aria-label="Recepción y escáner"><ScanLine size={17} /></Link>
        <Link to="/" className="boton-icono" aria-label="Ver la página"><ExternalLink size={17} /></Link>
        <button type="button" className="btn btn--outline btn--chico" onClick={() => void cerrarSesion()}><LogOut size={15} /> Salir</button>
      </header>
      <nav className="panel-app__pestanas" aria-label="Secciones del panel">
        {VISTAS.map(([id, nombre]) => (
          <button key={id} type="button" className={vista === id ? 'activa' : ''} aria-current={vista === id ? 'page' : undefined} onClick={() => cambiar(id)}>
            {nombre}
          </button>
        ))}
      </nav>
      <main className="panel-app__contenido">
        {vista === 'hoy' && <Hoy admin />}
        {vista === 'calendario' && <Calendario />}
        {vista === 'reservas' && <Reservas />}
        {vista === 'canales' && <Canales />}
        {vista === 'precios' && <Precios />}
        {vista === 'equipo' && <Equipo />}
        {vista === 'ajustes' && <Ajustes />}
        <InstalarApp />
      </main>
    </div>
  );
}
