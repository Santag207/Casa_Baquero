import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { CatalogoProvider } from './context/Catalogo';
import { Layout } from './components/layout/Layout';
import { activarModoApp } from './lib/instalar';
import { Inicio } from './pages/Inicio';
import { Habitaciones } from './pages/Habitaciones';
import { Habitacion } from './pages/Habitacion';
import { Reservar } from './pages/Reservar';
import { MiReserva } from './pages/MiReserva';
import { Verificar } from './pages/Verificar';
import { RomanticPage } from './pages/RomanticPage';
import { EventsPage } from './pages/EventsPage';
import { LlanoPage } from './pages/LlanoPage';
import { PetsPage } from './pages/PetsPage';
import { ContactPage } from './pages/ContactPage';
import { VirtualTourPage } from './pages/VirtualTourPage';
import { GalleriesPage } from './pages/GalleriesPage';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { AboutPage } from './pages/AboutPage';
import { FaqPage } from './pages/FaqPage';
import { RulesPage } from './pages/RulesPage';

// El panel y la recepción solo se descargan cuando entra el equipo.
const Panel = lazy(() => import('./panel/Panel').then((m) => ({ default: m.Panel })));
const Recepcion = lazy(() => import('./panel/Recepcion').then((m) => ({ default: m.Recepcion })));
const InicioApp = lazy(() => import('./panel/InicioApp').then((m) => ({ default: m.InicioApp })));

function AlCambiarDePagina() {
  const { pathname } = useLocation();
  const delEquipo = /^\/(app|admin|recepcion)(\/|$)/.test(pathname);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  // La app solo se puede instalar desde las páginas del equipo.
  useEffect(() => (delEquipo ? activarModoApp() : undefined), [delEquipo]);
  return null;
}

const cargando = <p style={{ padding: '2rem' }}>Cargando…</p>;

export default function App() {
  return (
    <BrowserRouter>
      <CatalogoProvider>
        <AlCambiarDePagina />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Inicio />} />
            <Route path="habitaciones" element={<Habitaciones />} />
            <Route path="habitaciones/:id" element={<Habitacion />} />
            <Route path="reservar" element={<Reservar />} />
            <Route path="mi-reserva" element={<MiReserva />} />
            <Route path="reserva/:token" element={<MiReserva />} />
            <Route path="verificar/:qr" element={<Verificar />} />
            <Route path="plan-romantico" element={<RomanticPage />} />
            <Route path="eventos" element={<EventsPage />} />
            <Route path="el-llano" element={<LlanoPage />} />
            <Route path="mascotas" element={<PetsPage />} />
            <Route path="contacto" element={<ContactPage />} />
            <Route path="actividades" element={<ActivitiesPage />} />
            <Route path="nosotros" element={<AboutPage />} />
            <Route path="recorrido-virtual" element={<VirtualTourPage />} />
            <Route path="galerias" element={<GalleriesPage />} />
            <Route path="faq" element={<FaqPage />} />
            <Route path="reglas" element={<RulesPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
          <Route path="admin" element={<Suspense fallback={cargando}><Panel /></Suspense>} />
          <Route path="recepcion" element={<Suspense fallback={cargando}><Recepcion /></Suspense>} />
          <Route path="recepcion/:qr" element={<Suspense fallback={cargando}><Recepcion /></Suspense>} />
          <Route path="app" element={<Suspense fallback={cargando}><InicioApp /></Suspense>} />
        </Routes>
      </CatalogoProvider>
    </BrowserRouter>
  );
}
