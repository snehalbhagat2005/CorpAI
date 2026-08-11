import { useNavigate, useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/useAuth'
import { authAPI } from '../api/client'

export default function Sidebar({ sessions, currentSession, onSelectSession, onNewSession, onDeleteSession }) {
  const navigate  = useNavigate()
  const location  = useLocation()
  const { user, logout, isAdmin } = useAuthStore()

  const initials = user?.username?.slice(0, 2).toUpperCase() || 'U'
  const page     = location.pathname.replace('/', '') || 'chat'

  const handleLogout = async () => {
    try { await authAPI.logout() } catch {}
    logout()
    navigate('/login')
  }

  return (
    <aside className="sidebar">
      {/* Brand */}
      <div className="sidebar-brand">
        <div className="sidebar-brand-name">Corp<span>AI</span></div>
        <div className="sidebar-brand-sub">Document Intelligence</div>
      </div>

      {/* User card */}
      <div className="sidebar-user">
        <div className="user-avatar">{initials}</div>
        <div>
          <div className="user-name">{user?.username}</div>
          <div className="user-role" style={{ textTransform: 'capitalize' }}>{user?.role}</div>
        </div>
      </div>

      {/* Nav */}
      <div className="sidebar-section">Workspace</div>
      <button
        className={`nav-item ${page === 'chat' ? 'active' : ''}`}
        onClick={() => navigate('/chat')}
      >
        <span className="nav-dot" />
        Chat
      </button>
      <button
        className={`nav-item ${page === 'documents' ? 'active' : ''}`}
        onClick={() => navigate('/documents')}
      >
        <span className="nav-dot" />
        Documents
      </button>
      {isAdmin() && (
        <button
          className={`nav-item ${page === 'admin' ? 'active' : ''}`}
          onClick={() => navigate('/admin')}
        >
          <span className="nav-dot" />
          Admin
        </button>
      )}

      {/* Sessions — only shown on chat page */}
      {page === 'chat' && (
        <>
          <div className="sidebar-section" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingRight: 14 }}>
            <span>Sessions</span>
            <button
              onClick={onNewSession}
              style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: 18, lineHeight: 1, cursor: 'pointer', padding: 0 }}
              title="New chat"
            >+</button>
          </div>
          <div className="sidebar-section" style={{ paddingTop: 2, paddingBottom: 4, color: 'var(--text-muted)', fontSize: 10 }}>
            Recent
          </div>
          <div className="sidebar-sessions">
            {sessions.map(s => (
              <div
                key={s.id}
                className={`session-item ${currentSession?.id === s.id ? 'active' : ''}`}
                onClick={() => onSelectSession(s)}
                title={s.title}
              >
                {s.title.length > 26 ? s.title.slice(0, 26) + '…' : s.title}
              </div>
            ))}
            {sessions.length === 0 && (
              <div style={{ padding: '8px 12px', fontSize: 12, color: 'var(--text-muted)' }}>
                No sessions yet
              </div>
            )}
          </div>
        </>
      )}

      <div style={{ flex: 1 }} />

      {/* Footer */}
      <div className="sidebar-footer">
        <button className="btn-secondary" style={{ width: '100%' }} onClick={handleLogout}>
          Sign out
        </button>
      </div>
    </aside>
  )
}
