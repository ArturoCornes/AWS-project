// frontend/src/App.tsx
import React, { useEffect } from 'react';
import LoginPage from './components/LoginGrid';
import { useAuth } from './hooks/useAuth';
import temaPrincipal from '../theme/temaPrincipal';
import Navbar from './components/Navbar';
import { ThemeProvider } from '@emotion/react';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { es } from 'date-fns/locale/es';
import MapGrid from './components/mapGrid';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import RestaurantLogin from './components/RestaurantLogin';
import RestaurantDashboard from './components/RestaurantDashboard';

const RedirectHandler: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const redirectTarget = params.get('redirect');

    if (!redirectTarget || !user) {
      return;
    }

    const normalizedPath = redirectTarget.startsWith('/')
      ? redirectTarget
      : `/${redirectTarget}`;

    navigate(normalizedPath, { replace: true });
  }, [location.search, user, navigate]);

  return null;
};

const App: React.FC = () => {
  const { user, restaurant, loading } = useAuth();

  if (loading) {
    return <p>Cargando usuario...</p>;
  }

  return (
    <Router>
      <RedirectHandler />
      <LocalizationProvider dateAdapter={AdapterDateFns} adapterLocale={es}>
        <ThemeProvider theme={temaPrincipal}>
          <Routes>
            <Route
              path="/"
              element={user ? <Navigate to="/map" replace /> : <LoginPage />}
            />
            <Route
              path="/map"
              element={
                user ? (
                  <>
                    <Navbar />
                    <MapGrid user={user} />
                  </>
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route
              path="/restaurant/login"
              element={
                restaurant ? (
                  <Navigate to="/restaurant/dashboard" replace />
                ) : (
                  <RestaurantLogin />
                )
              }
            />
            <Route
              path="/restaurant/dashboard"
              element={
                restaurant ? (
                  <RestaurantDashboard />
                ) : (
                  <Navigate to="/restaurant/login" replace />
                )
              }
            />
          </Routes>
        </ThemeProvider>
      </LocalizationProvider>
    </Router>
  );
};

export default App;
