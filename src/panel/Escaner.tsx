/* Lee el QR del huésped con la cámara. */
import { useEffect, useRef, useState } from 'react';
import { Ventana } from './Ventana';

const QR = /\/verificar\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

export function Escaner({ leido, cerrar }: { leido: (qr: string) => void; cerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    let flujo: MediaStream | null = null;
    let cuadro = 0;
    const lienzo = document.createElement('canvas');

    (async () => {
      try {
        const [{ default: jsQR }, s] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }),
        ]);
        flujo = s;
        const v = video.current;
        if (!vivo || !v) return s.getTracks().forEach((t) => t.stop());
        v.srcObject = s;
        await v.play();
        const mirar = () => {
          if (!vivo) return;
          if (v.videoWidth) {
            lienzo.width = v.videoWidth;
            lienzo.height = v.videoHeight;
            const c = lienzo.getContext('2d', { willReadFrequently: true })!;
            c.drawImage(v, 0, 0);
            const imagen = c.getImageData(0, 0, lienzo.width, lienzo.height);
            const texto = jsQR(imagen.data, imagen.width, imagen.height)?.data ?? '';
            const encontrado = QR.exec(texto);
            // Solo se acepta un QR de reserva; nunca se abre la dirección leída.
            if (encontrado) return leido(encontrado[1]);
            if (texto) setError('Ese código no es de una reserva del hotel.');
          }
          cuadro = requestAnimationFrame(mirar);
        };
        mirar();
      } catch {
        setError('No se pudo abrir la cámara. Revisa el permiso, o escribe el código de la reserva.');
      }
    })();

    return () => {
      vivo = false;
      cancelAnimationFrame(cuadro);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [leido]);

  return (
    <Ventana titulo="Escanear reserva" cerrar={cerrar}>
      <video ref={video} className="camara" muted playsInline />
      {error && <p className="aviso aviso--alerta" role="status">{error}</p>}
    </Ventana>
  );
}
