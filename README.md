# Finca Hotel Casa Baquero

Página del hotel en Villavicencio con reservas en línea por habitación, panel del dueño, app de
recepción para el celular y conexión con Booking, Airbnb y Google Calendar.

```
npm install
npm run dev
```

## Las partes

| Dirección | Para quién | Qué hace |
|---|---|---|
| `/` y `/habitaciones` | Público | El hotel, fotos y tarifas |
| `/reservar` | Huéspedes | Fechas → habitación → extras → datos. Queda apartada con código y QR |
| `/mi-reserva` | Huéspedes | Ver la reserva, subir el comprobante de pago |
| `/admin` | Dueño y administradores | Hoy, calendario por habitaciones, reservas, canales, precios, equipo |
| `/recepcion` | Todo el equipo | Escanear el QR, entrada y salida con fotos, aseo de cuartos |
| `/app` | Equipo | Lo que abre la app instalada en el celular |

## Poner en marcha (una sola vez)

1. **Base de datos:** en Supabase → SQL Editor, ejecuta en orden los archivos de
   `supabase/migrations` (`0001` a `0005`).
2. **Funciones:** publica `supabase/functions/hotel` y `supabase/functions/equipo`
   **sin "Verify JWT"** (cada una comprueba por su cuenta quién llama).
3. **Tu cuenta de dueño:** en Supabase → Authentication → Users → *Add user*, y luego en SQL Editor:

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'TU-CORREO';
   ```

   La primera cuenta queda como **dueño** y no se puede eliminar.
4. En Supabase → Authentication → Sign In / Providers, apaga **Allow new users to sign up**.
5. **Publicar:** en Vercel agrega `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`
   (los de `.env.local`).
6. Entra a `/admin` → **Ajustes y avisos** y escribe las instrucciones de pago y la dirección
   publicada de la página (la usan el QR y los correos).

## Correos

En Supabase → Edge Functions → Secrets agrega `GMAIL_USER` y `GMAIL_APP_PASSWORD`
(contraseña de aplicación de https://myaccount.google.com/apppasswords). Sin ellos todo funciona,
pero no salen correos.

## Booking, Airbnb y Google Calendar

Se conectan por enlaces de calendario (iCal), en `/admin` → **Booking y Airbnb**:

- **Traer:** pega el enlace de "Exportar calendario" de cada habitación. Se revisa cada 15 minutos.
- **Avisar:** copia el enlace de cada habitación y pégalo en "Importar calendario" del otro sitio.
  Solo comparte fechas ocupadas, nunca datos de huéspedes.
- **Google Calendar:** agrega el calendario privado "Desde URL" para ver todas las reservas.

Si dos canales venden la misma noche, aparece una alerta y llega una notificación.

Límites de este método: los otros sitios solo envían fechas (no nombre ni valor), y cada uno
actualiza a su ritmo, a veces con horas de retraso. Una integración instantánea exige ser
socio certificado de cada plataforma o contratar un *channel manager*.

## Avisos en el celular y app

Entra a `/app`, instala (Android: *Instalar app*; iPhone: *Compartir → Agregar a inicio*) y en
**Avisos en este celular** toca *Activar*. Llegan: reservas nuevas, pagos por revisar, cruces
entre canales y el resumen de cada mañana.

## Equipo

| Rol | Puede | Quién lo crea o elimina |
|---|---|---|
| Dueño | Todo | Es uno solo y no se puede eliminar |
| Administrador | Todo el panel y manejar trabajadores | Solo el dueño |
| Trabajador | Recepción, entradas, salidas y aseo | Dueño o administrador |

## Seguridad

- El público no puede leer ni cambiar reservas; todo pasa por funciones que validan los datos.
- El precio siempre lo calcula el servidor.
- La base de datos impide dos reservas en la misma habitación y fecha.
- Límites contra abusos: apartados falsos, intentos de adivinar códigos, extras o cantidades inválidas.
- Las sesiones vencen a las 12 horas y se cierran por inactividad.
- Los enlaces de calendario solo pueden ser de servicios conocidos.
- Cabeceras de seguridad en `vercel.json`.

## Dónde está cada cosa

- `src/pages` — la página pública · `src/panel` — panel y recepción
- `supabase/migrations` — base de datos · `supabase/functions` — correos, calendarios, cuentas
- `public/img` — fotos optimizadas (las originales están en `Fotos_Finca_Fotos_Baquero`, fuera del repositorio)
- `src/data/respaldo.json` — copia de las habitaciones que se muestra si la base no responde

## Tareas del equipo

En el panel → **Tareas**: tocar qué hay que hacer, quién y cuándo. A esa persona le
llega una notificación (si activó los avisos) y la ve al entrar a la app, donde la
marca con un toque. Cuando un huésped sale, el aseo del cuarto se anota solo.
Los trabajadores solo ven sus tareas y las que no tienen a nadie asignado.

## Cambios de opinión del huésped

La reserva recuerda lo elegido aunque la persona se devuelva o recargue. Mientras no
haya pagado, puede cancelar su apartado desde el enlace de su reserva.
