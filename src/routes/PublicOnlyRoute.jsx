import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function PublicOnlyRoute({ children }) {
  const { isAuthenticated, loading, showPostLoginMenu, autoOpenLiveDashboard } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-[#047857] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (isAuthenticated) {
    const fromPath = location.state?.from?.pathname;
    const target =
      fromPath &&
      fromPath.startsWith('/owner') &&
      fromPath !== '/owner/live-market' &&
      fromPath !== '/owner/tv' &&
      fromPath !== '/owner/welcome'
        ? fromPath
        : '/owner/dashboard';
    return <Navigate to={target} replace />;
  }

  return children;
}
