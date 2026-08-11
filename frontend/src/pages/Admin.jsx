import { useState, useEffect } from 'react'
import Sidebar from '../components/Sidebar'
import { adminAPI } from '../api/client'

const ROLES = ['employee', 'manager', 'admin']

export default function Admin() {
  const [stats,   setStats]   = useState(null)
  const [users,   setUsers]   = useState([])
  const [loading, setLoading] = useState(true)
  const [toast,   setToast]   = useState(null)

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  useEffect(() => {
    Promise.all([adminAPI.stats(), adminAPI.users()])
      .then(([s, u]) => { setStats(s.data); setUsers(u.data) })
      .catch(() => showToast('Failed to load admin data', 'error'))
      .finally(() => setLoading(false))
  }, [])

  const handleRoleChange = async (uid, role) => {
    try {
      await adminAPI.updateRole(uid, role)
      setUsers(prev => prev.map(u => u.id === uid ? { ...u, role } : u))
      showToast('Role updated')
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to update role', 'error')
    }
  }

  const handleDeleteUser = async (uid, username) => {
    if (!window.confirm(`Delete user "${username}"? This is irreversible.`)) return
    try {
      await adminAPI.deleteUser(uid)
      setUsers(prev => prev.filter(u => u.id !== uid))
      showToast(`User "${username}" deleted`)
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to delete user', 'error')
    }
  }

  const satisfaction = stats
    ? stats.pos_feedback + stats.neg_feedback > 0
      ? `${Math.round(stats.pos_feedback / (stats.pos_feedback + stats.neg_feedback) * 100)}%`
      : '—'
    : '—'

  return (
    <div className="app-layout">
      <Sidebar sessions={[]} currentSession={null} onSelectSession={() => {}} onNewSession={() => {}} onDeleteSession={() => {}} />

      <div className="main-content">
        <div className="page-header">
          <div>
            <div className="page-title-text">Admin dashboard</div>
            <div className="page-subtitle-text">Platform usage and user management</div>
          </div>
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '24px 28px' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}>
              <span className="spinner" />
            </div>
          ) : (
            <>
              {/* Stats */}
              <div className="stat-grid" style={{ marginBottom: 28 }}>
                {[
                  { label: 'Total users',    value: stats?.total_users    ?? 0 },
                  { label: 'Documents',      value: stats?.total_docs     ?? 0 },
                  { label: 'Chat sessions',  value: stats?.total_sessions ?? 0 },
                  { label: 'Queries made',   value: stats?.total_queries  ?? 0 },
                  { label: 'Uploads',        value: stats?.total_uploads  ?? 0 },
                  { label: 'Satisfaction',   value: satisfaction },
                ].map(({ label, value }) => (
                  <div key={label} className="stat-card">
                    <div className="stat-label">{label}</div>
                    <div className="stat-value" style={{ fontSize: 22 }}>{value}</div>
                  </div>
                ))}
              </div>

              {/* Feedback breakdown */}
              <div style={{
                display: 'flex', gap: 10, marginBottom: 28
              }}>
                <div style={{
                  flex: 1, padding: '10px 14px',
                  background: 'var(--green-bg)', border: '1px solid var(--green-border)',
                  borderRadius: 'var(--radius-md)', fontSize: 13
                }}>
                  <span style={{ color: 'var(--green)', fontWeight: 500 }}>👍 {stats?.pos_feedback ?? 0}</span>
                  <span style={{ color: 'var(--text-secondary)', marginLeft: 8 }}>positive feedback</span>
                </div>
                <div style={{
                  flex: 1, padding: '10px 14px',
                  background: 'var(--red-bg)', border: '1px solid var(--red-border)',
                  borderRadius: 'var(--radius-md)', fontSize: 13
                }}>
                  <span style={{ color: 'var(--red)', fontWeight: 500 }}>👎 {stats?.neg_feedback ?? 0}</span>
                  <span style={{ color: 'var(--text-secondary)', marginLeft: 8 }}>negative feedback</span>
                </div>
              </div>

              {/* User table */}
              <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h3 style={{ color: 'var(--text-secondary)', fontWeight: 400, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                  User activity ({users.length})
                </h3>
              </div>

              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Username</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Docs</th>
                      <th>Sessions</th>
                      <th>Actions</th>
                      <th>Last login</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => (
                      <tr key={u.id}>
                        <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{u.username}</td>
                        <td style={{ fontSize: 12 }}>{u.email}</td>
                        <td>
                          <select
                            value={u.role}
                            onChange={e => handleRoleChange(u.id, e.target.value)}
                            style={{
                              background: 'var(--bg-elevated)',
                              border: '1px solid var(--border)',
                              borderRadius: 4, padding: '3px 6px',
                              color: u.role === 'admin' ? '#60a5fa' : u.role === 'manager' ? '#fb923c' : 'var(--text-secondary)',
                              fontSize: 12, width: 'auto',
                            }}
                          >
                            {ROLES.map(r => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{u.docs}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{u.sessions}</td>
                        <td style={{ fontFamily: 'var(--font-mono)' }}>{u.actions}</td>
                        <td style={{ fontSize: 11 }}>
                          {u.last_login ? new Date(u.last_login).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td>
                          <button
                            className="btn-danger"
                            style={{ fontSize: 11, padding: '3px 9px' }}
                            onClick={() => handleDeleteUser(u.id, u.username)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.type}`}>{toast.msg}</div>
        </div>
      )}
    </div>
  )
}
