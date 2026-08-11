import axios from 'axios'
import { useAuthStore } from '../store/useAuth'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,  // sends httpOnly refresh cookie
})

// Attach access token to every request
api.interceptors.request.use(config => {
  const token = useAuthStore.getState().token
  if (token) config.headers['Authorization'] = `Bearer ${token}`
  return config
})

// Auto-refresh when 401
api.interceptors.response.use(
  res => res,
  async err => {
    const orig = err.config
    if (err.response?.status === 401 && !orig._retry) {
      orig._retry = true
      try {
        const { data } = await axios.post(
          `${API_URL}/api/auth/refresh`, {}, { withCredentials: true }
        )
        useAuthStore.getState().setToken(data.access_token)
        orig.headers['Authorization'] = `Bearer ${data.access_token}`
        return api(orig)
      } catch {
        useAuthStore.getState().logout()
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

// ── Auth ──────────────────────────────────────────────────────────────────
export const authAPI = {
  register: (username, email, password) =>
    api.post('/api/auth/register', { username, email, password }),
  login: (username, password) =>
    api.post('/api/auth/login', { username, password }),
  logout: () => api.post('/api/auth/logout'),
  refresh: () => api.post('/api/auth/refresh'),
  me: () => api.get('/api/auth/me'),
}

// ── Documents ─────────────────────────────────────────────────────────────
export const docsAPI = {
  list: () => api.get('/api/documents'),
  upload: (file, onProgress) => {
    const fd = new FormData()
    fd.append('file', file)
    return api.post('/api/documents/upload', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: e => onProgress && onProgress(Math.round(e.loaded * 100 / e.total)),
    })
  },
  delete: (docId) => api.delete(`/api/documents/${docId}`),
  summarise: (filename) => api.post('/api/documents/summarise', { filename }),
  compare: (file1, file2, aspect) =>
    api.post('/api/documents/compare', { file1, file2, aspect }),
  extractActions: () => api.post('/api/documents/extract-actions'),
}

// ── Sessions ──────────────────────────────────────────────────────────────
export const sessionsAPI = {
  list: () => api.get('/api/sessions'),
  create: (title = 'New chat') => api.post('/api/sessions', { title }),
  rename: (sid, title) => api.patch(`/api/sessions/${sid}`, { title }),
  delete: (sid) => api.delete(`/api/sessions/${sid}`),
  messages: (sid) => api.get(`/api/sessions/${sid}/messages`),
  chat: (sid, message) => api.post(`/api/sessions/${sid}/chat`, { message }),
  feedback: (mid, value) => api.post(`/api/messages/${mid}/feedback`, { value }),
  exportPDF: (sid) => api.get(`/api/sessions/${sid}/export`, { responseType: 'blob' }),
}

// ── Admin ─────────────────────────────────────────────────────────────────
export const adminAPI = {
  stats: () => api.get('/api/admin/stats'),
  users: () => api.get('/api/admin/users'),
  updateRole: (uid, role) => api.patch(`/api/admin/users/${uid}/role`, { role }),
  deleteUser: (uid) => api.delete(`/api/admin/users/${uid}`),
}
