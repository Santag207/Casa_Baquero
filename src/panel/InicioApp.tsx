/* Lo que se abre al tocar el ícono de la app: pide entrar y lleva a cada
   quien a lo suyo (dueño y administradores al panel, trabajadores a recepción). */
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { soyAdmin } from '../lib/api';
import { Marco, Protegido } from './Acceso';

export function InicioApp() {
  return (
    <Protegido rol="equipo" titulo="Equipo del hotel">
      <Destino />
    </Protegido>
  );
}

function Destino() {
  const [destino, setDestino] = useState('');
  useEffect(() => {
    soyAdmin()
      .then((admin) => setDestino(admin ? '/admin' : '/recepcion'))
      .catch(() => setDestino('/recepcion'));
  }, []);
  return destino ? <Navigate to={destino} replace /> : <Marco><p>Cargando…</p></Marco>;
}
