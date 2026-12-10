/* Botón "Instalar": en Android y en computador abre de una el aviso del
   sistema. En iPhone Apple no lo permite, así que muestra los dos toques. */
import { useEffect, useState } from 'react';
import { Download, EllipsisVertical, Share, SquarePlus } from 'lucide-react';
import { esApp, instalar, usePuedeInstalar } from '../../lib/instalar';

function aparato() {
  const ua = navigator.userAgent;
  // El navegador que abren WhatsApp, Instagram o Facebook no deja instalar.
  if (/FBAN|FBAV|Instagram|Line\/|; wv\)/.test(ua)) return 'dentro-de-otra';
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
  const [ayuda, setAyuda] = useState(false);
  if (esApp()) return null;
  const en = aparato();

  return (
    <section className="instalar" aria-label="Instalar la app">
      <img src="/icono-192.png" alt="" width={44} height={44} />
      <div>
        <strong>Instala la app</strong>
        <span className="suave">Con su ícono y con avisos en el celular.</span>
      </div>
      <button
        type="button"
        className="btn btn--primary btn--chico"
        aria-expanded={unToque ? undefined : ayuda}
        onClick={() => (unToque ? void instalar() : setAyuda(!ayuda))}
      >
        <Download size={17} /> Instalar
      </button>

      {ayuda && !unToque && (
        <div className="instalar__ayuda">
          {en === 'iphone' && (
            <ol>
              <li><span>Toca <Share size={17} aria-hidden /> <strong>Compartir</strong> (abajo en Safari)</span></li>
              <li><span>Elige <SquarePlus size={17} aria-hidden /> <strong>Agregar a inicio</strong></span></li>
              <li><span>Toca <strong>Agregar</strong>. ¡Listo!</span></li>
            </ol>
          )}
          {en === 'android' && (
            <ol>
              <li><span>En Chrome, toca el menú <EllipsisVertical size={17} aria-label="de tres puntos" /></span></li>
              <li><span>Elige <strong>Instalar aplicación</strong> o <strong>Agregar a pantalla principal</strong></span></li>
              <li><span>Toca <strong>Instalar</strong>. ¡Listo!</span></li>
            </ol>
          )}
          {en === 'dentro-de-otra' && (
            <p>Abre esta página en <strong>Chrome</strong> (Android) o en <strong>Safari</strong> (iPhone) y vuelve a tocar Instalar.</p>
          )}
          {en === 'computador' && (
            <>
              <p>Para el celular, escanea este código con la cámara y toca Instalar allá.</p>
              <CodigoParaElCelular />
              <p className="suave">En este computador: usa Chrome o Edge. Si ya la instalaste, búscala entre tus programas.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
