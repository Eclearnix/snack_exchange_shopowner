import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { useAuth } from './hooks/useAuth';
import ProtectedRoute from './routes/ProtectedRoute';
import PublicOnlyRoute from './routes/PublicOnlyRoute';
import LoginPage from './pages/auth/LoginPage';
import AcceptInvitePage from './pages/auth/AcceptInvitePage';
import PostLoginChoicePage from './pages/owner/PostLoginChoicePage';
import OwnerDashboard from './pages/owner/OwnerDashboard';
import LiveMarketPage from './pages/owner/LiveMarketPage';
import MarketTvPage from './pages/owner/MarketTvPage';
import ProductsManagerPage from './pages/owner/ProductsManagerPage';
import OwnerMenuCardPage from './pages/owner/OwnerMenuCardPage';
import PricingConsolePage from './pages/owner/PricingConsolePage';
import InventoryPage from './pages/owner/InventoryPage';
import TeamAccessPage from './pages/owner/TeamAccessPage';
import OwnerProfilePage from './pages/owner/OwnerProfilePage';
import OwnerSettingsPage from './pages/owner/OwnerSettingsPage';
import OwnerPrinterSettingsPage from './pages/owner/OwnerPrinterSettingsPage';
import OwnerAdvertisementsPage from './pages/owner/OwnerAdvertisementsPage';
import OwnerBillsPage from './pages/owner/OwnerBillsPage';
import OwnerPurchaseCostPage from './pages/owner/OwnerPurchaseCostPage';
import OwnerStockAlertsPage from './pages/owner/OwnerStockAlertsPage';
import SePosPage from './pages/owner/SePosPage';

function RootRedirect() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-[#047857] border-t-transparent animate-spin" />
      </div>
    );
  }

  return <Navigate to={isAuthenticated ? '/owner/dashboard' : '/login'} replace />;
}

import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
      <AuthProvider>
        <SocketProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<RootRedirect />} />

              <Route
                path="/login"
                element={
                  <PublicOnlyRoute>
                    <LoginPage />
                  </PublicOnlyRoute>
                }
              />
              <Route path="/accept-invite" element={<AcceptInvitePage />} />

              <Route
                path="/owner/welcome"
                element={
                  <ProtectedRoute>
                    <PostLoginChoicePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/dashboard"
                element={
                  <ProtectedRoute>
                    <OwnerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/live-market"
                element={
                  <ProtectedRoute>
                    <LiveMarketPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/tv"
                element={
                  <ProtectedRoute>
                    <MarketTvPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/products"
                element={
                  <ProtectedRoute>
                    <ProductsManagerPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/menu-card"
                element={
                  <ProtectedRoute>
                    <OwnerMenuCardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/pricing"
                element={
                  <ProtectedRoute>
                    <PricingConsolePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/price-manipulation"
                element={
                  <ProtectedRoute>
                    <PricingConsolePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/inventory"
                element={
                  <ProtectedRoute>
                    <InventoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/team"
                element={
                  <ProtectedRoute>
                    <TeamAccessPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/profile"
                element={
                  <ProtectedRoute>
                    <OwnerProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/pos"
                element={
                  <ProtectedRoute>
                    <SePosPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/purchase-cost"
                element={
                  <ProtectedRoute>
                    <OwnerPurchaseCostPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/stock-alerts"
                element={
                  <ProtectedRoute>
                    <OwnerStockAlertsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/bills"
                element={
                  <ProtectedRoute>
                    <OwnerBillsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/settings"
                element={
                  <ProtectedRoute>
                    <OwnerSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/printer-settings"
                element={
                  <ProtectedRoute>
                    <OwnerPrinterSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/advertisements"
                element={
                  <ProtectedRoute>
                    <OwnerAdvertisementsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<RootRedirect />} />
            </Routes>
          </BrowserRouter>
        </SocketProvider>
      </AuthProvider>
    </ToastProvider>
    </ThemeProvider>
  );
}
