import { useState } from 'react'

export default function SourceChips({ sources }) {
  const [open, setOpen] = useState(false)
  if (!sources || sources.length === 0) return null

  return (
    <div className="sources-expander">
      <div className="sources-header" onClick={() => setOpen(o => !o)}>
        <span style={{ fontSize: 10 }}>{open ? '▼' : '▶'}</span>
        View {sources.length} source chunk{sources.length > 1 ? 's' : ''}
      </div>
      {open && (
        <div className="sources-body">
          {sources.map((s, i) => (
            <div key={i} className="source-item">
              <div className="source-file">
                {s.file}
                <span style={{ color: 'var(--text-secondary)', marginLeft: 8, fontWeight: 400 }}>
                  chunk {s.chunk} · score {s.score}
                </span>
              </div>
              <div className="source-preview">{s.preview}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
