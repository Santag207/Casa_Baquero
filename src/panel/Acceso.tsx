/* Ingreso del equipo, compartido por el panel, la recepción y la app. */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { InstalarApp } from '../components/hotel/InstalarApp';
import { cerrarSesion, iniciarSesion } from '../lib/api';
import { supabase } from '../lib/supabase';
import { useSesion } from './useSesion';
import './panel.scss';

export function Marco({ children }: { children: ReactNode }) {
  return (
    <div className="puerta">
      <div className="puerta__caja">
        <img src="/images/hero/logo-hotel-casa-baquero.png" alt="Casa Baquero" className="puerta__logo" />
        {children}
      </div>
    </div>
  );
}

function Ingreso({ titulo, aviso }: { titulo: string; aviso?: string }) {
  const [correo, setCorreo] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const [entrando, setEntrando] = useState(false);

  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    setEntrando(true);
    setError('');
    try {
      await iniciarSesion(correo.trim(), clave);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar.');
    }
    setEntrando(false);
  };

  return (
    <Marco>
      <h1>{titulo}</h1>
      {aviso && <p className="aviso aviso--alerta" role="status">{aviso}</p>}
      <form onSubmit={entrar} className="formulario">
        <label className="campo">
          <span>Correo</span>
          <input type="email" autoComplete="username" required value={correo} onChange={(e) => setCorreo(e.target.value)} />
        </label>
        <label className="campo">
          <span>Contraseña</span>
          <input type="password" autoComplete="current-password" required value={clave} onChange={(e) => setClave(e.target.value)} />
        </label>
        {error && <p className="aviso aviso--error" role="alert">{error}</p>}
        <button className="btn btn--primary" disabled={entrando}>{entrando ? 'Entrando…' : 'Entrar'}</button>
      </form>
      <InstalarApp />
      <Link to="/" className="suave">Volver a la página</Link>
    </Marco>
  );
}

/** Solo muestra lo de adentro a quien tiene el permiso. */
export function Protegido({ rol, titulo, children }: { rol: 'admin' | 'equipo'; titulo: string; children: ReactNode }) {
  const { acceso, aviso } = useSesion(rol);

  useEffect(() => {
    document.title = `${titulo} · Casa Baquero`;
    document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex, nofollow');
  }, [titulo]);

  if (!supabase) {
    return (
      <Marco>
        <h1>Falta conectar la base de datos</h1>
        <p>Revisa las variables de Supabase en la configuración.</p>
        <Link to="/" className="btn btn--primary">Volver a la página</Link>
      </Marco>
    );
  }
  if (acceso === 'cargando') return <Marco><p>Cargando…</p></Marco>;
  if (acceso === 'fuera') return <Ingreso titulo={titulo} aviso={aviso} />;
  if (acceso === 'sin-permiso') {
    return (
      <Marco>
        <h1>Esta cuenta no tiene permiso</h1>
        <p>Pídele al dueño que te agregue desde su panel, en “Equipo”.</p>
        <button type="button" className="btn btn--primary" onClick={() => void cerrarSesion()}>Usar otra cuenta</button>
      </Marco>
    );
  }
  return <>{children}</>;
}
