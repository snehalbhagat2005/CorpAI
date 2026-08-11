import { useState, useEffect, useRef, useCallback } from 'react'
import { useAuthStore } from '../store/useAuth'
import { sessionsAPI, docsAPI } from '../api/client'
import Sidebar from '../components/Sidebar'
import MessageBubble from '../components/MessageBubble'

export default function Chat() {
  const { user } = useAuthStore()
  const initials = user?.username?.slice(0, 2).toUpperCase() || 'U'

  const [sessions,        setSessions]        = useState([])
  const [currentSession,  setCurrentSession]  = useState(null)
  const [messages,        setMessages]        = useState([])
  const [docs,            setDocs]            = useState([])
  const [input,           setInput]           = useState('')
  const [sending,         setSending]         = useState(false)
  const [loadingMsgs,     setLoadingMsgs]     = useState(false)
  const [toolLoading,     setToolLoading]     = useState('')   // which tool is running
  const [toast,           setToast]           = useState(null)

  // Compare doc selectors
  const [cmpDoc1, setCmpDoc1] = useState('')
  const [cmpDoc2, setCmpDoc2] = useState('')
  const [showCmp, setShowCmp] = useState(false)
  const [showSum, setShowSum] = useState(false)
  const [sumDoc,  setSumDoc]  = useState('')

  const bottomRef  = useRef(null)
  const inputRef   = useRef(null)

  // ── Load sessions + docs on mount ─────────────────────────────────────────
  useEffect(() => {
    loadSessions()
    loadDocs()
  }, [])

  // ── Scroll to bottom when messages change ─────────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  const loadSessions = async () => {
    try {
      const { data } = await sessionsAPI.list()
      setSessions(data)
    } catch {}
  }

  const loadDocs = async () => {
    try {
      const { data } = await docsAPI.list()
      setDocs(data)
      if (data.length > 0) {
        setCmpDoc1(data[0]?.filename || '')
        setCmpDoc2(data[1]?.filename || '')
        setSumDoc(data[0]?.filename || '')
      }
    } catch {}
  }

  const selectSession = async (session) => {
    setCurrentSession(session)
    setLoadingMsgs(true)
    try {
      const { data } = await sessionsAPI.messages(session.id)
      setMessages(data)
    } catch {
      setMessages([])
    } finally {
      setLoadingMsgs(false)
    }
    inputRef.current?.focus()
  }

  const newSession = async () => {
    try {
      const { data } = await sessionsAPI.create('New chat')
      setSessions(prev => [data, ...prev])
      setCurrentSession(data)
      setMessages([])
      inputRef.current?.focus()
    } catch {
      showToast('Failed to create session', 'error')
    }
  }

  const handleRenameSession = async (title) => {
    if (!currentSession || !title.trim()) return
    try {
      await sessionsAPI.rename(currentSession.id, title)
      setCurrentSession(prev => ({ ...prev, title }))
      setSessions(prev => prev.map(s => s.id === currentSession.id ? { ...s, title } : s))
    } catch {}
  }

  const handleDeleteSession = async (sid) => {
    try {
      await sessionsAPI.delete(sid)
      setSessions(prev => prev.filter(s => s.id !== sid))
      if (currentSession?.id === sid) {
        setCurrentSession(null)
        setMessages([])
      }
    } catch {}
  }

  const sendMessage = async (e) => {
    e?.preventDefault()
    const text = input.trim()
    if (!text || sending) return
    if (!currentSession) {
      showToast('Please select or create a chat session first', 'error')
      return
    }
    if (docs.length === 0) {
      showToast('Upload documents first in the Documents page', 'error')
      return
    }

    const tempUser = {
      id: `tmp-${Date.now()}`, role: 'user', content: text,
      sources: [], confidence: 0, created_at: new Date().toISOString()
    }
    setMessages(prev => [...prev, tempUser])
    setInput('')
    setSending(true)

    try {
      const { data } = await sessionsAPI.chat(currentSession.id, text)
      // Replace temp + add assistant
      setMessages(prev => [...prev.filter(m => m.id !== tempUser.id), tempUser, data])
      // Update session title if it was auto-named
      setSessions(prev => prev.map(s =>
        s.id === currentSession.id ? { ...s, title: data.session_title || s.title } : s
      ))
      loadSessions()   // refresh titles
    } catch (err) {
      setMessages(prev => prev.filter(m => m.id !== tempUser.id))
      showToast(err.response?.data?.detail || 'Failed to get a response', 'error')
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const runTool = async (tool, params = {}) => {
    if (!currentSession) { showToast('Open a chat session first', 'error'); return }
    setToolLoading(tool)
    try {
      let result = ''
      if (tool === 'actions') {
        const { data } = await docsAPI.extractActions()
        result = data.result
      } else if (tool === 'summarise') {
        if (!params.filename) { showToast('Select a document first', 'error'); setToolLoading(''); return }
        const { data } = await docsAPI.summarise(params.filename)
        result = data.result
      } else if (tool === 'compare') {
        if (!params.file1 || !params.file2) { showToast('Select two different documents', 'error'); setToolLoading(''); return }
        const { data } = await docsAPI.compare(params.file1, params.file2, 'overall content and key findings')
        result = data.result
      }

      // Insert as assistant message in current session
      const fakeMsg = {
        id: `tool-${Date.now()}`, role: 'assistant', content: result,
        sources: params.file1 ? [{ file: params.file1, chunk: 0, score: 1, preview: '' }, { file: params.file2, chunk: 0, score: 1, preview: '' }]
                : params.filename ? [{ file: params.filename, chunk: 0, score: 1, preview: '' }] : [],
        confidence: 0, feedback: 0, created_at: new Date().toISOString()
      }
      setMessages(prev => [...prev, fakeMsg])
      setShowCmp(false)
      setShowSum(false)
    } catch (err) {
      showToast(err.response?.data?.detail || 'Tool failed', 'error')
    } finally {
      setToolLoading('')
    }
  }

  const exportPDF = async () => {
    if (!currentSession) return
    try {
      const { data } = await sessionsAPI.exportPDF(currentSession.id)
      const url  = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }))
      const a    = document.createElement('a')
      a.href     = url
      a.download = `chat_${currentSession.id.slice(0, 8)}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      showToast('Export failed', 'error')
    }
  }

  const docNames = docs.map(d => d.filename)

  return (
    <div className="app-layout">
      <Sidebar
        sessions={sessions}
        currentSession={currentSession}
        onSelectSession={selectSession}
        onNewSession={newSession}
        onDeleteSession={handleDeleteSession}
      />

      <div className="main-content">
        {/* Header */}
        {currentSession ? (
          <div className="page-header">
            <div>
              <input
                style={{
                  background: 'transparent', border: 'none', outline: 'none',
                  fontSize: 17, fontWeight: 500, color: '#f1f5f9',
                  letterSpacing: '-0.2px', width: 420, padding: 0,
                  fontFamily: 'var(--font-sans)',
                }}
                value={currentSession.title}
                onChange={e => setCurrentSession(prev => ({ ...prev, title: e.target.value }))}
                onBlur={e => handleRenameSession(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && e.target.blur()}
              />
              <div className="page-subtitle-text">
                {docs.length} document{docs.length !== 1 ? 's' : ''} · {messages.length} message{messages.length !== 1 ? 's' : ''}
              </div>
            </div>
            <button className="btn-secondary" onClick={exportPDF} style={{ fontSize: 12 }}>
              Export PDF
            </button>
          </div>
        ) : (
          <div className="page-header">
            <div>
              <div className="page-title-text">Chat</div>
              <div className="page-subtitle-text">Select or create a session to start</div>
            </div>
          </div>
        )}

        {/* No session state */}
        {!currentSession && (
          <div className="empty-state" style={{ flex: 1 }}>
            <div className="empty-icon" style={{ fontSize: 36, color: 'var(--border)' }}>◈</div>
            <div className="empty-title">Select a session or create a new one</div>
            <div className="empty-sub">All your conversations stay private and grounded in your documents</div>
            <button className="btn-primary" style={{ marginTop: 8 }} onClick={newSession}>
              + New chat
            </button>
          </div>
        )}

        {currentSession && (
          <>
            {/* Tool bar — matches screenshot */}
            <div className="tool-bar">
              <button
                className="tool-pill"
                disabled={!!toolLoading || docs.length === 0}
                onClick={() => runTool('actions')}
              >
                {toolLoading === 'actions' ? <span className="spinner" style={{ width: 12, height: 12 }} /> : '⚡'}
                Extract tasks
              </button>

              <button
                className="tool-pill"
                disabled={!!toolLoading || docNames.length < 2}
                onClick={() => setShowCmp(v => !v)}
              >
                ⚖ Compare docs
              </button>

              <button
                className="tool-pill"
                disabled={!!toolLoading || docs.length === 0}
                onClick={() => setShowSum(v => !v)}
              >
                ◎ Summarise
              </button>
            </div>

            {/* Compare docs panel */}
            {showCmp && docNames.length >= 2 && (
              <div style={{
                margin: '6px 28px 0', maxWidth: 820,
                padding: '12px 14px', background: 'var(--bg-elevated)',
                border: '1px solid var(--border)', borderRadius: 'var(--radius-md)',
                display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap',
              }}>
                <select value={cmpDoc1} onChange={e => setCmpDoc1(e.target.value)} style={{ flex: 1, minWidth: 140 }}>
                  {docNames.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>vs</span>
                <select value={cmpDoc2} onChange={e => setCmpDoc2(e.target.value)} style={{ flex: 1, minWidth: 140 }}>
                  {docNames.filter(n => n !== cmpDoc1).map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <button
                  className="btn-primary"
                  style={{ fontSize: 12, padding: '7px 14px' }}
                  disabled={!!toolLoading || cmpDoc1 === cmpDoc2}
                  onClick={() => runTool('compare', { file1: cmpDoc1, file2: cmpDoc2 })}
                >
                  {toolLoading === 'compare' ? 'Comparing…' : 'Compare →'}
                </button>
              </div>
            )}

            {/* Summarise panel */}
            {showSum && docs.length > 0 && (
              <div style={{
                margin: '6px 28px 0', maxWidth: 820,
                padding: '12px 14px', background: 'var(--bg-elevated)',
                border: '1px solid var(--border)', borderRadius: 'var(--radius-md)',
                display: 'flex', gap: 10, alignItems: 'center',
              }}>
                <select value={sumDoc} onChange={e => setSumDoc(e.target.value)} style={{ flex: 1 }}>
                  {docNames.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <button
                  className="btn-primary"
                  style={{ fontSize: 12, padding: '7px 14px' }}
                  disabled={!!toolLoading}
                  onClick={() => runTool('summarise', { filename: sumDoc })}
                >
                  {toolLoading === 'summarise' ? 'Summarising…' : 'Summarise →'}
                </button>
              </div>
            )}

            {/* Messages area */}
            <div className="messages-area">
              <div className="messages-inner">
                {loadingMsgs && (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
                    <span className="spinner" />
                  </div>
                )}

                {!loadingMsgs && messages.length === 0 && (
                  <div className="empty-state" style={{ paddingTop: 48 }}>
                    <div className="empty-icon">💬</div>
                    <div className="empty-title">Start a conversation</div>
                    <div className="empty-sub">
                      {docs.length === 0
                        ? 'Upload documents from the Documents page first'
                        : `Ask anything about your ${docs.length} uploaded document${docs.length > 1 ? 's' : ''}`
                      }
                    </div>
                  </div>
                )}

                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    userInitials={initials}
                  />
                ))}

                {/* Typing indicator while waiting for response */}
                {sending && (
                  <div className="msg-row fade-in">
                    <div className="msg-avatar-icon ai-av">◈</div>
                    <div className="msg-bubble ai-bubble" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span className="spinner" style={{ width: 14, height: 14 }} />
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Searching documents…</span>
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </div>

            {/* No docs warning */}
            {docs.length === 0 && (
              <div style={{
                margin: '0 28px 8px', maxWidth: 820,
                padding: '9px 14px', background: 'var(--amber-bg)',
                border: '1px solid var(--amber-border)', borderRadius: 'var(--radius-md)',
                fontSize: 12, color: 'var(--amber)',
              }}>
                No documents uploaded yet — go to Documents to upload files before asking questions.
              </div>
            )}

            {/* Chat input */}
            <div className="chat-input-wrap">
              <form className="chat-input-row" onSubmit={sendMessage}>
                <input
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder={docs.length === 0
                    ? 'Upload documents first…'
                    : 'Ask anything about your documents…'}
                  disabled={sending || docs.length === 0}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      sendMessage()
                    }
                  }}
                />
                <button
                  type="submit"
                  className="send-btn"
                  disabled={sending || !input.trim() || docs.length === 0}
                >
                  →
                </button>
              </form>
            </div>
          </>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div className="toast-container">
          <div className={`toast ${toast.type}`}>{toast.msg}</div>
        </div>
      )}
    </div>
  )
}
