/* "Instala la app": va al final del panel y de la recepción. */
import { useEffect, useState } from 'react';
import { Download, EllipsisVertical, Share, SquarePlus } from 'lucide-react';
import { esApp, instalar, usePuedeInstalar } from '../../lib/instalar';

function aparato() {
  const ua = navigator.userAgent;
  // Los iPad nuevos se presentan como un Mac, pero tienen pantalla táctil.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iphone';
  return /Android/.test(ua) ? 'android' : 'computador';
}

function CodigoParaElCelular() {
  const [imagen, setImagen] = useState('');
  useEffect(() => {
    import('qrcode')
      .then(({ default: QR }) => QR.toDataURL(`${window.location.origin}/app`, { width: 320, margin: 1, color: { dark: '#0f3d2e', light: '#ffffff' } }))
      .then(setImagen)
      .catch(() => {});
  }, []);
  return imagen ? <img className="qr" src={imagen} width={160} height={160} alt="Código QR para abrir la app en el celular" /> : null;
}

export function InstalarApp() {
  const unToque = usePuedeInstalar();
  if (esApp()) return null;
  const en = aparato();

  return (
    <section className="tarjeta instalar">
      <div className="instalar__cabeza">
        <img src="/icono-192.png" alt="" width={52} height={52} />
        <div>
          <h2>Instala la app</h2>
          <p className="suave">Queda en tu celular con su ícono, como cualquier otra.</p>
        </div>
      </div>
      {unToque && (
        <button type="button" className="btn btn--primary" onClick={() => void instalar()}>
          <Download size={18} /> Instalar app
        </button>
      )}
      {en === 'computador' && (
        <>
          <p className="suave">Para el celular, escanea este código con la cámara.</p>
          <CodigoParaElCelular />
        </>
      )}
      {en === 'iphone' && !unToque && (
        <ol>
          <li><span>En Safari, toca <Share size={17} aria-hidden /> <strong>Compartir</strong></span></li>
          <li><span>Elige <SquarePlus size={17} aria-hidden /> <strong>Agregar a inicio</strong></span></li>
          <li><span>Toca <strong>Agregar</strong>. ¡Listo!</span></li>
        </ol>
      )}
      {en === 'android' && !unToque && (
        <ol>
          <li><span>En Chrome, toca el menú <EllipsisVertical size={17} aria-label="de tres puntos" /></span></li>
          <li><span>Elige <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla principal</strong></span></li>
          <li><span>Toca <strong>Instalar</strong>. ¡Listo!</span></li>
        </ol>
      )}
    </section>
  );
}
