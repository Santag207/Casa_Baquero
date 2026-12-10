/* La app de recepción: la usan el dueño y los trabajadores en el celular. */
import { useCallback, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LayoutDashboard, LogOut, ScanLine, Search } from 'lucide-react';
import { InstalarApp } from '../components/hotel/InstalarApp';
import { buscarFicha, cerrarSesion } from '../lib/api';
import { Protegido } from './Acceso';
import { AvisosCelular } from './AvisosCelular';
import { Escaner } from './Escaner';
import { Ficha } from './Ficha';
import { Hoy } from './vistas/Hoy';
import { Tareas } from './vistas/Tareas';
import { useEsAdmin } from './useEsAdmin';

export function Recepcion() {
  return (
    <Protegido rol="equipo" titulo="Recepción">
      <Contenido />
    </Protegido>
  );
}

function Contenido() {
  const { qr } = useParams();
  const navegar = useNavigate();
  const admin = useEsAdmin();
  const [escaneando, setEscaneando] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');

  const leido = useCallback(
    (leidoQr: string) => {
      setEscaneando(false);
      navegar(`/recepcion/${leidoQr}`);
    },
    [navegar]
  );

  const buscar = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const limpio = codigo.trim().toUpperCase();
      const f = await buscarFicha({ codigo: limpio.startsWith('CB-') ? limpio : `CB-${limpio}` });
      if (!f) return setError('No hay ninguna reserva con ese código.');
      setCodigo('');
      navegar(`/recepcion/${f.qr}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo buscar.');
    }
  };

  return (
    <div className="panel-app">
      <header className="panel-app__barra">
        <Link to="/recepcion" className="panel-app__marca">
          <img src="/images/hero/logo-hotel-casa-baquero.png" alt="" /> Recepción
        </Link>
        {admin && <Link to="/admin" className="boton-icono" aria-label="Ir al panel"><LayoutDashboard size={17} /></Link>}
        <button type="button" className="btn btn--outline btn--chico" onClick={() => void cerrarSesion()}><LogOut size={15} /> Salir</button>
      </header>

      <main className="panel-app__contenido">
        {qr ? (
          <Ficha key={qr} qr={qr} />
        ) : (
          <>
            <InstalarApp />
            <div className="recepcion__acciones">
              <button type="button" className="btn btn--primary" onClick={() => setEscaneando(true)}>
                <ScanLine size={20} /> Escanear QR
              </button>
              <form onSubmit={buscar} className="recepcion__codigo">
                <input aria-label="Código de reserva" placeholder="o escribe el código" maxLength={12} autoCapitalize="characters" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
                <button className="boton-icono" aria-label="Buscar"><Search size={17} /></button>
              </form>
            </div>
            {error && <p className="aviso aviso--error" role="alert">{error}</p>}
            <Tareas admin={admin} />
            <Hoy admin={admin} />
            <AvisosCelular />
          </>
        )}
      </main>
      {escaneando && <Escaner leido={leido} cerrar={() => setEscaneando(false)} />}
    </div>
  );
}
