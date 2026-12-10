import { useEffect, useState } from 'react';

/** Se dibuja en el navegador; la librería solo se descarga cuando hace falta. */
export function CodigoQR({ texto, alt, lado = 200 }: { texto: string; alt: string; lado?: number }) {
  const [imagen, setImagen] = useState('');

  useEffect(() => {
    let vigente = true;
    import('qrcode')
      .then(({ default: QR }) => QR.toDataURL(texto, { width: lado * 2, margin: 1, color: { dark: '#0f3d2e', light: '#ffffff' } }))
      .then((url) => vigente && setImagen(url))
      .catch(() => vigente && setImagen(''));
    return () => {
      vigente = false;
    };
  }, [texto, lado]);

  return imagen
    ? <img className="qr" src={imagen} width={lado} height={lado} alt={alt} />
    : <span className="qr qr--cargando" style={{ width: lado, height: lado }} />;
}
