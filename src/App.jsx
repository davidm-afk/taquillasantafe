import React from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { CajaProvider } from './context/CajaContext';
import { ProductosProvider } from './context/ProductosContext';
import Login from './pages/Login';
import PosTaquilla from './pages/PosTaquilla';
import PosCafeteria from './pages/PosCafeteria';
import AdminDashboard from './pages/AdminDashboard';
import AdminInventario from './pages/AdminInventario';
import Eventos from './pages/Eventos';
import Inventario from './pages/Inventario';
import Waiver from './pages/Waiver';
import Kiosco from './pages/Kiosco';
import AdminContrasenas from './pages/AdminContrasenas';
import AdminWaivers from './pages/AdminWaivers';
import AdminMetricas from './pages/AdminMetricas';
import AdminCompras from './pages/AdminCompras';
import AdminPases from './pages/AdminPases';
import ThemeToggle from './components/ThemeToggle';
import AmbienteBanner from './components/AmbienteBanner';
import ConexionBanner from './components/ConexionBanner';
import Avisos from './components/Avisos';
import CuentasCompartidasProvider from './context/CuentasCompartidasProvider';

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, cargando } = useAuth();
  // Al recargar la página, Firebase tarda un momento en restaurar la sesión: se espera
  // en lugar de mandar al login (y de ahí al inicio del área).
  if (cargando) {
    return <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>Cargando...</div>;
  }
  if (!user) return <Navigate to="/" />;
  if (allowedRoles && !allowedRoles.includes(user.rol)) return <Navigate to="/" />;
  return children;
};

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/kiosco" element={<Kiosco />} />
      <Route path="/taquilla" element={<ProtectedRoute allowedRoles={['Taquilla']}><PosTaquilla /></ProtectedRoute>} />
      <Route path="/cafeteria" element={<ProtectedRoute allowedRoles={['Cafeteria']}><CuentasCompartidasProvider area="Cafeteria"><PosCafeteria /></CuentasCompartidasProvider></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute allowedRoles={['Admin']}><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/inventario" element={<ProtectedRoute allowedRoles={['Admin']}><AdminInventario /></ProtectedRoute>} />
      <Route path="/admin/contrasenas" element={<ProtectedRoute allowedRoles={['Admin']}><AdminContrasenas /></ProtectedRoute>} />
      <Route path="/admin/waivers" element={<ProtectedRoute allowedRoles={['Admin']}><AdminWaivers /></ProtectedRoute>} />
      <Route path="/admin/metricas" element={<ProtectedRoute allowedRoles={['Admin']}><AdminMetricas /></ProtectedRoute>} />
      <Route path="/admin/compras" element={<ProtectedRoute allowedRoles={['Admin']}><AdminCompras /></ProtectedRoute>} />
      <Route path="/admin/pases" element={<ProtectedRoute allowedRoles={['Admin']}><AdminPases /></ProtectedRoute>} />
      <Route path="/eventos" element={<ProtectedRoute allowedRoles={['Eventos']}><Eventos /></ProtectedRoute>} />
      <Route path="/inventario" element={<ProtectedRoute allowedRoles={['Taquilla', 'Cafeteria', 'Admin']}><Inventario /></ProtectedRoute>} />
      <Route path="/waiver" element={<ProtectedRoute allowedRoles={['Waiver', 'Admin']}><Waiver /></ProtectedRoute>} />
    </Routes>
  );
};

const App = () => {
  return (
    <AuthProvider>
      <CajaProvider>
        <ProductosProvider>
          <CartProvider>
            <Router>
              <AmbienteBanner />
              <ConexionBanner />
              <Avisos />
              <AppRoutes />
              <ThemeToggle />
            </Router>
          </CartProvider>
        </ProductosProvider>
      </CajaProvider>
    </AuthProvider>
  );
};

export default App;
