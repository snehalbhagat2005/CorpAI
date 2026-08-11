import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/useAuth'
import ProtectedRoute from './components/ProtectedRoute'
import Login     from './pages/Login'
import Chat      from './pages/Chat'
import Documents from './pages/Documents'
import Admin     from './pages/Admin'

export default function App() {
  const isLoggedIn = useAuthStore(s => s.isLoggedIn)

  return (
    <BrowserRouter>
      <Routes>
        {/* Public */}
        <Route
          path="/login"
          element={isLoggedIn() ? <Navigate to="/chat" replace /> : <Login />}
        />

        {/* Protected — any logged-in user */}
        <Route path="/chat" element={
          <ProtectedRoute><Chat /></ProtectedRoute>
        } />
        <Route path="/documents" element={
          <ProtectedRoute><Documents /></ProtectedRoute>
        } />

        {/* Protected — admin only */}
        <Route path="/admin" element={
          <ProtectedRoute requireRole="admin"><Admin /></ProtectedRoute>
        } />

        {/* Root redirect */}
        <Route
          path="/"
          element={<Navigate to={isLoggedIn() ? '/chat' : '/login'} replace />}
        />

        {/* 404 → redirect home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
