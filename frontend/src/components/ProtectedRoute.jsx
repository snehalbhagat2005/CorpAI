import { Navigate } from 'react-router-dom'
import { useAuthStore } from '../store/useAuth'

export default function ProtectedRoute({ children, requireRole }) {
  const { isLoggedIn, user } = useAuthStore()

  if (!isLoggedIn()) {
    return <Navigate to="/login" replace />
  }

  if (requireRole) {
    const allowed = Array.isArray(requireRole) ? requireRole : [requireRole]
    if (!allowed.includes(user?.role)) {
      return <Navigate to="/chat" replace />
    }
  }

  return children
}
