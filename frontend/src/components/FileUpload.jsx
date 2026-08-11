import { useState, useRef } from 'react'
import { docsAPI } from '../api/client'

const ACCEPTED = '.pdf,.docx,.xlsx,.xls,.csv,.txt,.json,.pptx,.png,.jpg,.jpeg,.tiff,.md'

export default function FileUpload({ onUploadComplete }) {
  const [dragging,   setDragging]   = useState(false)
  const [uploading,  setUploading]  = useState(false)
  const [files,      setFiles]      = useState([])   // {name, progress, status, error}
  const inputRef = useRef()

  const processFiles = async (fileList) => {
    const arr = Array.from(fileList)
    if (!arr.length) return

    const initial = arr.map(f => ({ name: f.name, progress: 0, status: 'pending', error: null }))
    setFiles(initial)
    setUploading(true)

    for (let i = 0; i < arr.length; i++) {
      setFiles(prev => prev.map((f, idx) =>
        idx === i ? { ...f, status: 'uploading' } : f
      ))
      try {
        await docsAPI.upload(arr[i], (pct) => {
          setFiles(prev => prev.map((f, idx) =>
            idx === i ? { ...f, progress: pct } : f
          ))
        })
        setFiles(prev => prev.map((f, idx) =>
          idx === i ? { ...f, progress: 100, status: 'done' } : f
        ))
      } catch (err) {
        const msg = err.response?.data?.detail || 'Upload failed'
        setFiles(prev => prev.map((f, idx) =>
          idx === i ? { ...f, status: 'error', error: msg } : f
        ))
      }
    }

    setUploading(false)
    if (onUploadComplete) onUploadComplete()
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    processFiles(e.dataTransfer.files)
  }

  const onInputChange = (e) => {
    processFiles(e.target.files)
    e.target.value = ''
  }

  const clearFiles = () => setFiles([])

  return (
    <div>
      {/* Drop zone */}
      <div
        className={`upload-zone ${dragging ? 'drag-over' : ''}`}
        onClick={() => !uploading && inputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <div className="upload-zone-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: 'var(--text-muted)' }}>
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
        </div>
        <div className="upload-zone-text">
          {uploading ? 'Uploading…' : 'Drag & drop files here, or click to browse'}
        </div>
        <div className="upload-zone-hint">
          PDF · DOCX · XLSX · CSV · PPTX · TXT · JSON · PNG · JPG
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED}
          onChange={onInputChange}
          style={{ display: 'none' }}
        />
      </div>

      {/* File progress list */}
      {files.length > 0 && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {files.map((f, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 12px',
              background: 'var(--bg-elevated)',
              border: `1px solid ${f.status === 'error' ? 'var(--red-border)' : f.status === 'done' ? 'var(--green-border)' : 'var(--border)'}`,
              borderRadius: 'var(--radius-md)',
              fontSize: 12,
            }}>
              <span style={{
                flexShrink: 0, fontSize: 10, padding: '1px 6px',
                borderRadius: 3, fontFamily: 'var(--font-mono)',
                background: f.status === 'done'  ? 'var(--green-bg)' :
                            f.status === 'error' ? 'var(--red-bg)'   : 'var(--bg-surface)',
                color:       f.status === 'done'  ? 'var(--green)'    :
                             f.status === 'error' ? 'var(--red)'      : 'var(--text-secondary)',
                border:      f.status === 'done'  ? '1px solid var(--green-border)' :
                             f.status === 'error' ? '1px solid var(--red-border)'   : '1px solid var(--border)',
              }}>
                {f.status === 'done' ? '✓' : f.status === 'error' ? '✕' : f.status === 'uploading' ? `${f.progress}%` : '–'}
              </span>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                {f.name}
              </span>
              {f.error && <span style={{ color: 'var(--red)', fontSize: 11 }}>{f.error}</span>}
              {f.status === 'uploading' && (
                <div style={{ width: 60, height: 3, background: 'var(--border)', borderRadius: 2, flexShrink: 0, overflow: 'hidden' }}>
                  <div style={{ width: `${f.progress}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.2s' }} />
                </div>
              )}
            </div>
          ))}
          {!uploading && (
            <button className="btn-ghost" style={{ alignSelf: 'flex-start', fontSize: 12 }} onClick={clearFiles}>
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  )
}
