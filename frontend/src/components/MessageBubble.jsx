import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { sessionsAPI } from '../api/client'
import SourceChips from './SourceChips'

export default function MessageBubble({ message, userInitials }) {
  const isUser = message.role === 'user'
  const [feedback, setFeedback] = useState(message.feedback || 0)

  const handleFeedback = async (val) => {
    const newVal = feedback === val ? 0 : val
    setFeedback(newVal)
    try { await sessionsAPI.feedback(message.id, newVal) } catch {}
  }

  const confClass = () => {
    if (!message.confidence) return ''
    if (message.confidence > 0.65) return 'badge-green'
    if (message.confidence > 0.4)  return 'badge-amber'
    return 'badge-red'
  }

  return (
    <div className={`msg-row fade-in ${isUser ? 'user-msg' : ''}`}>
      <div className={`msg-avatar-icon ${isUser ? 'user-av' : 'ai-av'}`}>
        {isUser ? userInitials : '◈'}
      </div>

      <div style={{ maxWidth: 640, minWidth: 0 }}>
        <div className={`msg-bubble ${isUser ? 'user-bubble' : 'ai-bubble'}`}>
          {isUser
            ? <p>{message.content}</p>
            : <ReactMarkdown>{message.content}</ReactMarkdown>
          }
        </div>

        {/* AI message extras */}
        {!isUser && (
          <>
            {/* Confidence + source chips */}
            {message.sources?.length > 0 && message.confidence > 0 && (
              <div className="msg-meta">
                <span className={`badge ${confClass()}`}>
                  confidence {Math.round(message.confidence * 100)}%
                </span>
                {message.sources.map((s, i) => (
                  <span key={i} className="chip" title={s.preview}>
                    {s.file.length > 28 ? s.file.slice(0, 28) + '…' : s.file}
                  </span>
                ))}
              </div>
            )}

            {/* Source expander */}
            {message.sources?.length > 0 && (
              <SourceChips sources={message.sources} />
            )}

            {/* Feedback */}
            <div className="feedback-btns">
              <button
                className={`fb-btn ${feedback === 1 ? 'active-up' : ''}`}
                onClick={() => handleFeedback(1)}
                title="Helpful"
              >👍</button>
              <button
                className={`fb-btn ${feedback === -1 ? 'active-down' : ''}`}
                onClick={() => handleFeedback(-1)}
                title="Not helpful"
              >👎</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
