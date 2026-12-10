import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Shell } from '../components/Shell'
import { LoginPage, RegisterPage } from '../pages/AuthPages'
import { EventsPage } from '../pages/EventsPage'
import { BookingsPage } from '../pages/BookingsPage'
import { AdminPage } from '../pages/AdminPage'

function RequireAuth({ admin = false }: { admin?: boolean }) {
  const { session } = useAuth()
  if (!session) return <Navigate to="/login" replace />
  if (admin && session.user.role !== 'admin') return <div className="access-denied"><h1>Access denied</h1><p>This area is for event administrators.</p></div>
  return <Shell />
}

export function AppRoutes() {
  return <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route element={<RequireAuth />}><Route path="/events" element={<EventsPage />} /><Route path="/bookings" element={<BookingsPage />} /></Route>
    <Route element={<RequireAuth admin />}><Route path="/admin" element={<AdminPage />} /></Route>
    <Route path="*" element={<Navigate to="/events" replace />} />
  </Routes>
}
