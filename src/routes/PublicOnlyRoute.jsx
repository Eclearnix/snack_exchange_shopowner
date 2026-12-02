import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function PublicOnlyRoute({ children }) {
  const { isAuthenticated, loading, showPostLoginMenu, autoOpenLiveDashboard } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8F7FC] flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-[#6D3FE0] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (isAuthenticated) {
    const fromPath = location.state?.from?.pathname;
    if (showPostLoginMenu && !autoOpenLiveDashboard) {
      return <Navigate to="/owner/welcome" replace />;
    }
    const target = fromPath && fromPath.startsWith('/owner') ? fromPath : '/owner/dashboard';
    return <Navigate to={target} replace />;
  }

  return children;
}
