import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { authAPI } from '../api/client'
import { useAuthStore } from '../store/useAuth'

export default function Login() {
  const navigate  = useNavigate()
  const setAuth   = useAuthStore(s => s.setAuth)

  const [tab,     setTab]     = useState('login')
  const [loading, setLoading] = useState(false)
  const [error,   setError]   = useState('')
  const [success, setSuccess] = useState('')

  const [form, setForm] = useState({
    username: '',
    email:    '',
    password: '',
    confirm:  '',
  })

  const set = (key) => (e) => {
    setForm(f => ({ ...f, [key]: e.target.value }))
    setError('')
    setSuccess('')
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setError(''); setLoading(true)
    try {
      const { data } = await authAPI.login(form.username, form.password)
      setAuth(data.access_token, data.user)
      navigate(data.user.role === 'admin' ? '/admin' : '/chat', { replace: true })
    } catch (err) {
      setError(err.response?.data?.detail || 'Login failed. Check your credentials.')
    } finally {
      setLoading(false)
    }
  }

  const handleRegister = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { data } = await authAPI.register(form.username, form.email, form.password)
      if (data?.access_token && data?.user) {
        setAuth(data.access_token, data.user)
        navigate(data.user.role === 'admin' ? '/admin' : '/chat', { replace: true })
        return
      }
      setSuccess('Account created! You can now sign in.')
      setTab('login')
      setForm(f => ({ ...f, password: '', confirm: '' }))
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-box">
        {/* Logo */}
        <div className="login-logo">
          <div className="login-logo-mark">◈</div>
          <div className="login-logo-name">CorpAI</div>
          <div className="login-logo-sub">Private Document Intelligence</div>
        </div>

        {/* Card */}
        <div className="login-card">
          {/* Tabs */}
          <div className="login-tabs">
            <button className={`login-tab ${tab === 'login' ? 'active' : ''}`} onClick={() => { setTab('login'); setError(''); setSuccess('') }}>
              Sign in
            </button>
            <button className={`login-tab ${tab === 'register' ? 'active' : ''}`} onClick={() => { setTab('register'); setError(''); setSuccess('') }}>
              Register
            </button>
          </div>

          {error   && <div className="error-msg"   style={{ marginBottom: 14 }}>{error}</div>}
          {success && <div className="success-msg" style={{ marginBottom: 14 }}>{success}</div>}

          {tab === 'login' ? (
            <form className="login-form" onSubmit={handleLogin}>
              <div>
                <label className="form-label">Username</label>
                <input
                  type="text"
                  placeholder="your username"
                  value={form.username}
                  onChange={set('username')}
                  autoComplete="username"
                  required
                />
              </div>
              <div>
                <label className="form-label">Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={set('password')}
                  autoComplete="current-password"
                  required
                />
              </div>
              <button
                type="submit"
                className="btn-primary"
                style={{ marginTop: 4 }}
                disabled={loading}
              >
                {loading ? 'Signing in…' : 'Sign in →'}
              </button>
            </form>
          ) : (
            <form className="login-form" onSubmit={handleRegister}>
              <div>
                <label className="form-label">Username</label>
                <input
                  type="text"
                  placeholder="johndoe"
                  value={form.username}
                  onChange={set('username')}
                  autoComplete="username"
                  required
                />
              </div>
              <div>
                <label className="form-label">Work email</label>
                <input
                  type="email"
                  placeholder="john@company.com"
                  value={form.email}
                  onChange={set('email')}
                  autoComplete="email"
                  required
                />
              </div>
              <div>
                <label className="form-label">Password</label>
                <input
                  type="password"
                  placeholder="Min. 4 characters"
                  value={form.password}
                  onChange={set('password')}
                  autoComplete="new-password"
                  required
                />
              </div>
              <div>
                <label className="form-label">Confirm password</label>
                <input
                  type="password"
                  placeholder="Repeat password"
                  value={form.confirm}
                  onChange={set('confirm')}
                  autoComplete="new-password"
                  required
                />
              </div>
              <button
                type="submit"
                className="btn-primary"
                style={{ marginTop: 4 }}
                disabled={loading}
              >
                {loading ? 'Creating account…' : 'Create account'}
              </button>
            </form>
          )}

          <div className="login-hint">
            Default admin: <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>admin</code> / <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>admin123</code>
          </div>
        </div>
      </div>
    </div>
  )
}
