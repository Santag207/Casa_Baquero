import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Car, MapPin, MessageCircle, PawPrint, Utensils, Waves, Wifi } from 'lucide-react';
import { TarjetaHabitacion } from '../components/hotel/TarjetaHabitacion';
import { Aparece } from '../components/hotel/Aparece';
import { useCatalogo } from '../context/Catalogo';
import { useLanguage } from '../context/LanguageContext';
import { SITE } from '../data/site';
import { useTexto } from '../i18n/reserva';
import { enlaceWhatsApp, hoyISO, sumarDias } from '../lib/fechas';

// Orden de los textos: español, inglés, francés, italiano.
const T = {
  antetitulo: ['Finca hotel familiar · Villavicencio', 'Family country hotel · Villavicencio', 'Hôtel familial · Villavicencio', 'Hotel familiare · Villavicencio'],
  titulo: ['Descansa donde la montaña se encuentra con el llano', 'Rest where the mountains meet the plains', 'Reposez-vous là où la montagne rencontre la plaine', 'Riposa dove la montagna incontra la pianura'],
  sub: ['Piscina, jardines y comida casera en el piedemonte, a 10 minutos de la ciudad.', 'Pool, gardens and home cooking in the foothills, 10 minutes from town.', 'Piscine, jardins et cuisine maison, à 10 minutes de la ville.', 'Piscina, giardini e cucina di casa, a 10 minuti dalla città.'],
  ver: ['Ver disponibilidad', 'Check availability', 'Voir les disponibilités', 'Verifica disponibilità'],
  piscina: ['Piscina', 'Pool', 'Piscine', 'Piscina'],
  restaurante: ['Restaurante', 'Restaurant', 'Restaurant', 'Ristorante'],
  wifi: ['Wi-Fi', 'Wi-Fi', 'Wi-Fi', 'Wi-Fi'],
  parqueo: ['Parqueadero', 'Parking', 'Parking', 'Parcheggio'],
  mascotas: ['Mascotas bienvenidas', 'Pets welcome', 'Animaux bienvenus', 'Animali benvenuti'],
  casaTitulo: ['Una casa grande para toda la familia', 'A big house for the whole family', 'Une grande maison pour toute la famille', 'Una grande casa per tutta la famiglia'],
  casaTexto: ['Once alojamientos alrededor de corredores de madera, jardines y la piscina. Hay hamacas, sala de lectura, billar, ping pong y juegos de mesa para las tardes largas.', 'Eleven places to stay around wooden corridors, gardens and the pool. Hammocks, a reading lounge, billiards, table tennis and board games for long afternoons.', 'Onze hébergements autour de galeries en bois, de jardins et de la piscine. Hamacs, salon de lecture, billard, ping-pong et jeux de société.', 'Undici alloggi tra portici di legno, giardini e piscina. Amache, sala lettura, biliardo, ping-pong e giochi da tavolo.'],
  conocenos: ['Conócenos', 'About us', 'À propos', 'Chi siamo'],
  cuartosTitulo: ['Elige dónde dormir', 'Choose where to sleep', 'Choisissez votre chambre', 'Scegli dove dormire'],
  verTodas: ['Ver todas las habitaciones', 'See all rooms', 'Voir toutes les chambres', 'Tutte le camere'],
  vivirTitulo: ['Lo que se vive aquí', 'What you will enjoy', 'Ce que vous vivrez', 'Cosa vivrai qui'],
  piscinaTexto: ['Agua, sol y sombrillas desde la mañana.', 'Water, sun and shade from the morning.', 'Eau, soleil et parasols dès le matin.', 'Acqua, sole e ombrelloni dal mattino.'],
  mesaTitulo: ['Mesa casera', 'Home cooking', 'Cuisine maison', 'Cucina di casa'],
  mesaTexto: ['Desayuno de 8 a 10, almuerzo y cena ejecutiva, jugos naturales.', 'Breakfast 8–10, set lunch and dinner, fresh juices.', 'Petit-déjeuner de 8 h à 10 h, déjeuner et dîner, jus frais.', 'Colazione 8–10, pranzo e cena, succhi freschi.'],
  verdeTitulo: ['Naturaleza', 'Nature', 'Nature', 'Natura'],
  verdeTexto: ['Palmeras, aves y atardeceres del piedemonte.', 'Palm trees, birds and foothill sunsets.', 'Palmiers, oiseaux et couchers de soleil.', 'Palme, uccelli e tramonti.'],
  juegosTitulo: ['Juegos y BBQ', 'Games and BBQ', 'Jeux et barbecue', 'Giochi e BBQ'],
  juegosTexto: ['Billar, ping pong, mini tejo, voleibol y parrilla.', 'Billiards, table tennis, mini tejo, volleyball and grill.', 'Billard, ping-pong, volley et grill.', 'Biliardo, ping-pong, pallavolo e griglia.'],
  mascotasTexto: ['Ven con quien nunca dejas solo.', 'Bring the one you never leave alone.', 'Venez avec votre compagnon.', 'Porta anche il tuo amico.'],
  romanticoTitulo: ['Plan romántico', 'Romantic getaway', 'Séjour romantique', 'Fuga romantica'],
  romanticoTexto: ['Decoración, cena y detalles para celebrar de a dos.', 'Decoration, dinner and details to celebrate together.', 'Décoration et dîner pour célébrer à deux.', 'Decorazioni e cena per festeggiare in due.'],
  eventosTitulo: ['Eventos y reuniones', 'Events and gatherings', 'Événements', 'Eventi'],
  eventosTexto: ['Cumpleaños, encuentros familiares y celebraciones.', 'Birthdays, family reunions and celebrations.', 'Anniversaires et réunions de famille.', 'Compleanni e feste in famiglia.'],
  conocer: ['Conocer', 'Discover', 'Découvrir', 'Scopri'],
  llegarTitulo: ['Cómo llegar', 'How to get here', 'Comment venir', 'Come arrivare'],
  llegarTexto: ['Antigua vía a Restrepo, 150 m adelante de Pozo Azul, vereda Vanguardia. Cerca del aeropuerto y del Bioparque Los Ocarros.', 'Old road to Restrepo, 150 m past Pozo Azul, Vanguardia. Near the airport and Los Ocarros Biopark.', 'Ancienne route de Restrepo, près de l’aéroport.', 'Vecchia strada per Restrepo, vicino all’aeroporto.'],
  abrirMapa: ['Abrir en Google Maps', 'Open in Google Maps', 'Ouvrir dans Google Maps', 'Apri in Google Maps'],
  preguntar: ['Preguntar por WhatsApp', 'Ask on WhatsApp', 'Écrire sur WhatsApp', 'Scrivici su WhatsApp'],
  tour: ['Recorrido virtual 360°', '360° virtual tour', 'Visite virtuelle 360°', 'Tour virtuale 360°'],
} as const;

const FONDOS = ['/img/piscina-1.webp', '/img/piscina-3.webp', '/img/entrada-1.webp'];
const DESTACADAS = ['205', '201', 'cabana'];

export function Inicio() {
  const { lang } = useLanguage();
  const i = { es: 0, en: 1, fr: 2, it: 3 }[lang];
  const t = (k: keyof typeof T) => T[k][i];
  const { tx } = useTexto();
  const { habitaciones, ajustes } = useCatalogo();
  const navegar = useNavigate();
  const [fondo, setFondo] = useState(0);
  const [entrada, setEntrada] = useState('');
  const [salida, setSalida] = useState('');
  const [personas, setPersonas] = useState(2);
  const hoy = hoyISO();

  useEffect(() => {
    document.title = 'Finca Hotel Casa Baquero · Villavicencio';
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setFondo((n) => (n + 1) % FONDOS.length), 6000);
    return () => window.clearInterval(id);
  }, []);

  const buscar = (e: FormEvent) => {
    e.preventDefault();
    const p = new URLSearchParams({ personas: String(personas) });
    if (entrada) p.set('entrada', entrada);
    if (entrada && salida > entrada) p.set('salida', salida);
    navegar(`/reservar?${p}`);
  };

  const destacadas = DESTACADAS.map((id) => habitaciones.find((h) => h.id === id && h.activa)).filter((h) => h !== undefined);

  return (
    <div className="inicio">
      <section className="heroe">
        {FONDOS.map((f, n) => (
          <img key={f} src={f} alt="" className={n === fondo ? 'heroe__fondo heroe__fondo--visible' : 'heroe__fondo'} loading={n ? 'lazy' : 'eager'} />
        ))}
        <div className="container heroe__contenido">
          <span className="antetitulo">{t('antetitulo')}</span>
          <h1>{t('titulo')}</h1>
          <p>{t('sub')}</p>

          <form className="buscador" onSubmit={buscar}>
            <label>
              <span>{tx('llegada')}</span>
              <input type="date" min={hoy} value={entrada} onChange={(e) => {
                setEntrada(e.target.value);
                if (salida && salida <= e.target.value) setSalida('');
              }} />
            </label>
            <label>
              <span>{tx('salida')}</span>
              <input type="date" min={sumarDias(entrada || hoy, 1)} value={salida} onChange={(e) => setSalida(e.target.value)} />
            </label>
            <label>
              <span>{tx('cuantos')}</span>
              <select value={personas} onChange={(e) => setPersonas(Number(e.target.value))}>
                {Array.from({ length: 20 }, (_, n) => (
                  <option key={n + 1} value={n + 1}>{n + 1} {tx(n ? 'personas' : 'persona')}</option>
                ))}
              </select>
            </label>
            <button className="btn btn--dorado">{t('ver')} <ArrowRight size={16} /></button>
          </form>
        </div>
      </section>

      <ul className="franja container">
        <li><Waves aria-hidden /> {t('piscina')}</li>
        <li><Utensils aria-hidden /> {t('restaurante')}</li>
        <li><Wifi aria-hidden /> {t('wifi')}</li>
        <li><Car aria-hidden /> {t('parqueo')}</li>
        <li><PawPrint aria-hidden /> {t('mascotas')}</li>
      </ul>

      <section className="container bloque dos">
        <Aparece className="dos__fotos">
          <img src="/img/salon-1-s.webp" alt="" loading="lazy" />
          <img src="/img/restaurante-1-s.webp" alt="" loading="lazy" />
        </Aparece>
        <Aparece className="dos__texto">
          <h2>{t('casaTitulo')}</h2>
          <p>{t('casaTexto')}</p>
          <Link to="/nosotros" className="enlace">{t('conocenos')} <ArrowRight size={16} /></Link>
        </Aparece>
      </section>

      <section className="bloque bloque--tinte">
        <div className="container">
          <div className="titulo-fila">
            <h2>{t('cuartosTitulo')}</h2>
            <Link to="/habitaciones" className="enlace">{t('verTodas')} <ArrowRight size={16} /></Link>
          </div>
          <div className="habitaciones-rejilla">
            {destacadas.map((h) => <TarjetaHabitacion key={h.id} h={h} />)}
          </div>
        </div>
      </section>

      <section className="container bloque">
        <h2>{t('vivirTitulo')}</h2>
        <div className="mural">
          {([
            ['piscina-5', t('piscina'), t('piscinaTexto'), '/galerias', 'mural__grande'],
            ['restaurante-2', t('mesaTitulo'), t('mesaTexto'), '/reservar', ''],
            ['jardin-3', t('verdeTitulo'), t('verdeTexto'), '/el-llano', ''],
            ['juegos-1', t('juegosTitulo'), t('juegosTexto'), '/actividades', ''],
            ['mascotas-2', t('mascotas'), t('mascotasTexto'), '/mascotas', ''],
          ] as const).map(([foto, titulo, texto, a, clase]) => (
            <Link key={foto} to={a} className={`mural__pieza ${clase}`}>
              <img src={clase ? `/img/${foto}.webp` : `/img/${foto}-s.webp`} alt="" loading="lazy" />
              <div>
                <h3>{titulo}</h3>
                <p>{texto}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="container bloque planes">
        {([
          ['hab-205-1', t('romanticoTitulo'), t('romanticoTexto'), '/plan-romantico'],
          ['salon-2', t('eventosTitulo'), t('eventosTexto'), '/eventos'],
        ] as const).map(([foto, titulo, texto, a]) => (
          <Aparece key={a} className="plan">
            <img src={`/img/${foto}-s.webp`} alt="" loading="lazy" />
            <div>
              <h3>{titulo}</h3>
              <p>{texto}</p>
              <Link to={a} className="enlace">{t('conocer')} <ArrowRight size={16} /></Link>
            </div>
          </Aparece>
        ))}
      </section>

      <section className="bloque bloque--tinte">
        <div className="container llegar">
          <div>
            <h2>{t('llegarTitulo')}</h2>
            <p>{t('llegarTexto')}</p>
            <div className="llegar__botones">
              <a className="btn btn--primary" href="https://maps.app.goo.gl/8fEbNjr9zU2dLRAYA" target="_blank" rel="noreferrer">
                <MapPin size={16} /> {t('abrirMapa')}
              </a>
              <a className="btn btn--outline" href={enlaceWhatsApp(ajustes.whatsapp, 'Hola Casa Baquero, tengo una pregunta.')} target="_blank" rel="noreferrer">
                <MessageCircle size={16} /> {t('preguntar')}
              </a>
            </div>
            <Link to="/recorrido-virtual" className="enlace">{t('tour')} <ArrowRight size={16} /></Link>
          </div>
          {/* Sin animación alrededor: en algunos celulares el mapa se ve en miniatura. */}
          <div className="llegar__mapa">
            <iframe src={SITE.mapEmbed} title={t('llegarTitulo')} loading="lazy" referrerPolicy="no-referrer-when-downgrade" width="600" height="380" />
          </div>
        </div>
      </section>
    </div>
  );
}
