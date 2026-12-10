import { Link, NavLink, Outlet } from 'react-router-dom'
import { CalendarDays, LogOut, ShieldCheck, Ticket, ArrowUpRight } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'

export function Shell() {
  const { session, logout } = useAuth()
  return <div className="app-frame">
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" to="/events" aria-label="Gatherline home"><span className="brand-mark">G<span>.</span></span><span>gatherline</span></Link>
        <nav className="primary-nav" aria-label="Main navigation">
          <NavLink to="/events" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}><CalendarDays size={17} /> Discover</NavLink>
          <NavLink to="/bookings" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}><Ticket size={17} /> My bookings</NavLink>
          {session?.user.role === 'admin' && <NavLink to="/admin" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}><ShieldCheck size={17} /> Admin</NavLink>}
        </nav>
        <div className="header-account"><span className="account-email" title={session?.user.email}>{session?.user.email}</span><button className="logout-button" onClick={logout} aria-label="Log out"><LogOut size={17} /><span>Log out</span></button></div>
      </div>
    </header>
    <main className="page-shell"><Outlet /></main>
    <footer className="site-footer"><span>Good things happen in person.</span><span>GATHERLINE <ArrowUpRight size={14} /></span></footer>
  </div>
}
