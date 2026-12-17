import { Navigate, useLocation } from 'react-router-dom';
import { ALLOWED_OWNER_ROLES } from '../services/api';
import { useAuth } from '../hooks/useAuth';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1F5F9] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 rounded-full border-2 border-[#047857] border-t-transparent animate-spin" />
          <p className="text-xs font-semibold text-[#475569]">Verifying Shop Owner session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !ALLOWED_OWNER_ROLES.includes(user?.role)) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
