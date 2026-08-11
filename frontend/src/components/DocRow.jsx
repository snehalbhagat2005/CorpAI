export default function DocRow({ doc, onDelete, showUser = false }) {
  const ext = (doc.file_type || '').replace('.', '').toLowerCase()

  const iconClass = () => {
    if (['pdf'].includes(ext))              return 'pdf'
    if (['xlsx','xls'].includes(ext))       return 'xlsx'
    if (['docx','doc'].includes(ext))       return 'docx'
    if (['csv'].includes(ext))              return 'csv'
    if (['pptx','ppt'].includes(ext))       return 'pptx'
    if (['json'].includes(ext))             return 'json'
    if (['txt','md'].includes(ext))         return 'txt'
    if (['png','jpg','jpeg','tiff','bmp','webp'].includes(ext)) return 'img'
    return 'other'
  }

  const iconLabel = ext.toUpperCase().slice(0, 4) || 'DOC'

  const fmtSize = (bytes) => {
    if (!bytes) return ''
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024*1024)).toFixed(1)} MB`
  }

  const fmtDate = (iso) => {
    if (!iso) return ''
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  }

  return (
    <div className="doc-row">
      <div className={`doc-icon ${iconClass()}`}>{iconLabel}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="doc-name" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {doc.filename}
        </div>
        <div className="doc-meta">
          {fmtDate(doc.uploaded_at)}
          {doc.file_size ? ` · ${fmtSize(doc.file_size)}` : ''}
          {showUser && doc.username ? ` · by ${doc.username}` : ''}
        </div>
      </div>
      <span className="chunk-badge">{doc.chunk_count} chunks</span>
      {onDelete && (
        <button
          className="btn-ghost"
          onClick={() => onDelete(doc.id)}
          title="Delete document"
          style={{ fontSize: 15, color: 'var(--text-secondary)', padding: '4px 8px' }}
        >✕</button>
      )}
    </div>
  )
}
