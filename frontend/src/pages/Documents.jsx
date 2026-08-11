import { useState, useEffect } from 'react'
import { useAuthStore } from '../store/useAuth'
import { docsAPI } from '../api/client'
import Sidebar from '../components/Sidebar'
import FileUpload from '../components/FileUpload'
import DocRow from '../components/DocRow'
import { sessionsAPI } from '../api/client'

export default function Documents() {
  const { user, isAdmin } = useAuthStore()
  const [docs,    setDocs]    = useState([])
  const [loading, setLoading] = useState(true)
  const [toast,   setToast]   = useState(null)

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const loadDocs = async () => {
    setLoading(true)
    try {
      const { data } = await docsAPI.list()
      setDocs(data)
    } catch {
      showToast('Failed to load documents', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadDocs() }, [])

  const handleDelete = async (docId) => {
    if (!window.confirm('Delete this document? This will remove it from the knowledge base.')) return
    try {
      await docsAPI.delete(docId)
      setDocs(prev => prev.filter(d => d.id !== docId))
      showToast('Document deleted')
    } catch (err) {
      showToast(err.response?.data?.detail || 'Delete failed', 'error')
    }
  }

  const totalChunks = docs.reduce((s, d) => s + (d.chunk_count || 0), 0)

  return (
    <div className="app-layout">
      <Sidebar sessions={[]} currentSession={null} onSelectSession={() => {}} onNewSession={() => {}} onDeleteSession={() => {}} />

      <div className="main-content">
        {/* Header */}
        <div className="page-header">
          <div>
            <div className="page-title-text">Document vault</div>
            <div className="page-subtitle-text">
              {docs.length} document{docs.length !== 1 ? 's' : ''} · {totalChunks.toLocaleString()} total chunks indexed
            </div>
          </div>
        </div>

        <div style={{ flex: 1, overflow: 'auto', padding: '24px 28px' }}>
          {/* Stats row */}
          <div className="stat-grid" style={{ marginBottom: 24 }}>
            <div className="stat-card">
              <div className="stat-label">Total files</div>
              <div className="stat-value">{docs.length}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Chunks indexed</div>
              <div className="stat-value">{totalChunks.toLocaleString()}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">File types</div>
              <div className="stat-value">
                {[...new Set(docs.map(d => d.file_type?.replace('.', '') || '?').filter(Boolean))].length}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Total size</div>
              <div className="stat-value" style={{ fontSize: 18 }}>
                {(() => {
                  const bytes = docs.reduce((s, d) => s + (d.file_size || 0), 0)
                  if (bytes < 1024) return `${bytes} B`
                  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
                  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
                })()}
              </div>
            </div>
          </div>

          {/* Upload zone */}
          <div style={{ marginBottom: 28 }}>
            <h3 style={{ marginBottom: 12, color: 'var(--text-secondary)', fontWeight: 400, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Upload new documents
            </h3>
            <FileUpload onUploadComplete={loadDocs} />
          </div>

          {/* Document list */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ color: 'var(--text-secondary)', fontWeight: 400, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {isAdmin() ? 'All documents' : 'Your documents'}
              </h3>
              <button className="btn-ghost" style={{ fontSize: 12 }} onClick={loadDocs}>
                ↻ Refresh
              </button>
            </div>

            {loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
                <span className="spinner" />
              </div>
            ) : docs.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">📂</div>
                <div className="empty-title">No documents yet</div>
                <div className="empty-sub">Upload files above to build your knowledge base</div>
              </div>
            ) : (
              <div className="doc-list">
                {docs.map(doc => (
                  <DocRow
                    key={doc.id}
                    doc={doc}
                    onDelete={handleDelete}
                    showUser={isAdmin()}
                  />
                ))}
              </div>
            )}
          </div>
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
