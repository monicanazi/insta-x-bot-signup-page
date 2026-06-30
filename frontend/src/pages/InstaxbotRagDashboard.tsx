import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'

import {
  Upload, MessageSquare, Send, Key,
  FileText, CheckCircle, RefreshCw, Bot,
  User, Info, Loader2, Wifi, WifiOff,
} from 'lucide-react'

const API_BASE = '/api/business/rag'
const RAG_KEY_STORAGE = 'ragClientKey'

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function ragHeaders(): Record<string, string> {
  const key = localStorage.getItem(RAG_KEY_STORAGE)
  return key ? { 'X-RAG-Client-Key': key } : {}
}

function allHeaders(): Record<string, string> {
  return { ...authHeaders(), ...ragHeaders() }
}

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  intent?: string
  rag_band?: string
  session_id?: string
}

export default function InstaxbotRagDashboard() {
  const [activeSection, setActiveSection] = useState<'upload' | 'chat'>('upload')
  const [healthStatus, setHealthStatus] = useState<'checking' | 'online' | 'offline'>('checking')
  const [clientKey, setClientKey] = useState(localStorage.getItem(RAG_KEY_STORAGE) || '')
  const [keyMsg, setKeyMsg] = useState('')

  useEffect(() => { checkHealth() }, [])

  async function checkHealth() {
    setHealthStatus('checking')
    try {
      const res = await fetch(`${API_BASE}/health`, {
        headers: authHeaders(),
        signal: AbortSignal.timeout(5000),
      })
      setHealthStatus(res.ok ? 'online' : 'offline')
    } catch { setHealthStatus('offline') }
  }

  async function saveClientKey() {
    const trimmed = clientKey.trim()
    if (!trimmed) return
    localStorage.setItem(RAG_KEY_STORAGE, trimmed)
    try {
      await fetch(`${API_BASE}/client-key`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientKey: trimmed }),
      })
    } catch {}
    setKeyMsg('Client API key updated successfully')
    setTimeout(() => setKeyMsg(''), 3000)
  }

  return (
    <div className="h-auto md:h-full flex flex-col pb-24 md:pb-0">
      <div className="flex items-center justify-between px-6 py-4 border-b bg-white/50 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#C90000] via-[#D74100] to-[#DF7701] flex items-center justify-center shadow-lg shadow-orange-500/20">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] bg-clip-text text-transparent">
              RAG Knowledge Base
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Service:</span>
            {healthStatus === 'checking' ? (
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
            ) : healthStatus === 'online' ? (
              <span className="flex items-center gap-1 text-green-600"><Wifi className="w-3.5 h-3.5" /> Online</span>
            ) : (
              <span className="flex items-center gap-1 text-red-600"><WifiOff className="w-3.5 h-3.5" /> Offline</span>
            )}
          </div>
          <Button variant="outline" size="sm" onClick={checkHealth}><RefreshCw className="w-3.5 h-3.5" /></Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 md:p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Client API Key */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Client API Key</label>
                  <Input
                    value={clientKey}
                    onChange={e => setClientKey(e.target.value)}
                    placeholder="ywk_live_..."
                    className="font-mono text-sm"
                  />
                </div>
                <Button
                  onClick={saveClientKey}
                  disabled={!clientKey.trim()}
                  className="bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white shrink-0"
                >
                  <Key className="w-4 h-4 mr-1.5" /> Update
                </Button>
              </div>
              {keyMsg && (
                <p className="text-xs text-green-600 mt-2 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" /> {keyMsg}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Section Switcher */}
          <div className="flex gap-2">
            <Button
              variant={activeSection === 'upload' ? 'default' : 'outline'}
              className={activeSection === 'upload' ? 'bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white' : ''}
              onClick={() => setActiveSection('upload')}
            >
              <Upload className="w-4 h-4 mr-2" /> Upload KB
            </Button>
            <Button
              variant={activeSection === 'chat' ? 'default' : 'outline'}
              className={activeSection === 'chat' ? 'bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white' : ''}
              onClick={() => setActiveSection('chat')}
            >
              <MessageSquare className="w-4 h-4 mr-2" /> Test Chat
            </Button>
          </div>

          {activeSection === 'upload' && <UploadPanel />}
          {activeSection === 'chat' && <ChatPanel />}
        </div>
      </div>
    </div>
  )
}

// ── Upload Panel ───────────────────────────────

function UploadPanel() {
  const [fileContent, setFileContent] = useState('')
  const [filename, setFilename] = useState('')
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleUpload() {
    if (!fileContent.trim()) { setError('Please provide file content or select a file'); return }
    setUploading(true); setError(''); setResult(null)
    try {
      const res = await fetch(`${API_BASE}/upload-content`, {
        method: 'POST',
        headers: { ...allHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: filename || 'knowledge_base.txt',
          content: fileContent,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || data.detail || 'Upload failed')
      setResult(data)
    } catch (err: any) { setError(err.message) }
    setUploading(false)
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setFilename(file.name)
    const reader = new FileReader()
    reader.onload = (ev) => setFileContent(ev.target?.result as string || '')
    reader.readAsText(file)
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Upload className="w-4 h-4 text-[#D74100]" /> Upload Knowledge Base</CardTitle>
        <CardDescription>Upload your product catalog, FAQs, or business info to train your AI assistant</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-medium text-muted-foreground">File content (paste or upload)</label>
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv,.json,.pdf,.docx"
                onChange={handleFileSelect}
                className="hidden"
              />
              <Button variant="outline" size="sm" className="text-xs h-7" onClick={() => fileInputRef.current?.click()}>
                <FileText className="w-3 h-3 mr-1" /> Browse
              </Button>
            </div>
          </div>
          <Textarea
            value={fileContent}
            onChange={e => setFileContent(e.target.value)}
            placeholder={"Paste your knowledge base content here...\ne.g. product descriptions, pricing, FAQs, shipping policy\n\nOr click Browse to select a .txt / .md / .csv file"}
            className="min-h-[200px] font-mono text-xs"
          />
          {filename && <p className="text-xs text-muted-foreground mt-1">Selected: {filename}</p>}
        </div>

        {error && <div className="bg-red-50 text-red-700 text-xs rounded-lg p-3 border border-red-200">{error}</div>}

        {result && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3">
            <p className="text-sm font-medium text-green-800 flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4" /> Uploaded successfully
            </p>
            <p className="text-xs text-green-600 mt-1">
              {result.chunks ? `${result.chunks} chunks indexed` : 'File processed by RAG pipeline'}
            </p>
            <p className="text-xs text-green-500 mt-1">Now go to <strong>Test Chat</strong> and ask a question to verify it works!</p>
          </div>
        )}

        <Button
          onClick={handleUpload}
          disabled={uploading || !fileContent.trim()}
          className="w-full bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white shadow-lg shadow-orange-500/20"
        >
          {uploading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing...</> : <><Upload className="w-4 h-4 mr-2" /> Upload & Index</>}
        </Button>
      </CardContent>
    </Card>
  )
}

// ── Chat Panel ─────────────────────────────────

function ChatPanel() {
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([])
  const [lastResponse, setLastResponse] = useState<any>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [chatHistory])

  async function sendMessage() {
    if (!message.trim() || loading) return
    setLoading(true)
    const userMsg: ChatMessage = { role: 'user', content: message }
    setChatHistory(prev => [...prev, userMsg])
    const sentMsg = message
    setMessage('')

    try {
      const res = await fetch(`${API_BASE}/chat`, {
        method: 'POST',
        headers: { ...allHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: 'dashboard_user', message: sentMsg }),
      })
      const data = await res.json()
      const botMsg: ChatMessage = {
        role: 'assistant',
        content: data.answer || '(no response)',
        intent: data.intent,
        rag_band: data.rag_band,
        session_id: data.session_id,
      }
      setChatHistory(prev => [...prev, botMsg])
      setLastResponse(data)
    } catch (err: any) {
      setChatHistory(prev => [...prev, { role: 'assistant', content: `Error: ${err.message}` }])
    }
    setLoading(false)
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6">
      <div className="flex-1 flex flex-col min-w-0">
        <Card className="flex-1 flex flex-col">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-base flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#D74100]" /> Test Your Knowledge Base
            </CardTitle>
            <CardDescription>Ask questions to see if your uploaded RAG files are answering correctly</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 p-0 flex flex-col">
            <ScrollArea className="flex-1 p-4">
              {chatHistory.length === 0 && (
                <div className="h-full flex items-center justify-center text-muted-foreground">
                  <div className="text-center">
                    <Bot className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p className="text-sm">Ask a question to test your knowledge base</p>
                    <p className="text-xs mt-1">e.g. "What products do you sell?"</p>
                  </div>
                </div>
              )}
              <div className="space-y-4">
                {chatHistory.map((msg, i) => (
                  <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'assistant' && (
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#C90000] to-[#DF7701] flex items-center justify-center shrink-0 shadow">
                        <Bot className="w-4 h-4 text-white" />
                      </div>
                    )}
                    <div className={`max-w-[70%] ${msg.role === 'user' ? 'order-1' : ''}`}>
                      <div className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white rounded-br-md'
                          : 'bg-gray-100 text-gray-800 rounded-bl-md shadow-sm'
                      }`}>
                        {msg.content}
                      </div>
                      {msg.role === 'assistant' && msg.intent && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5 px-1">
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0">{msg.intent}</Badge>
                          {msg.rag_band && (
                            <Badge className={`text-[10px] px-1.5 py-0 ${
                              msg.rag_band === 'high' ? 'bg-green-100 text-green-700' :
                              msg.rag_band === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                              'bg-red-100 text-red-700'
                            }`}>
                              {msg.rag_band}
                            </Badge>
                          )}
                        </div>
                      )}
                    </div>
                    {msg.role === 'user' && (
                      <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center shrink-0">
                        <User className="w-4 h-4 text-gray-600" />
                      </div>
                    )}
                  </div>
                ))}
                {loading && (
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#C90000] to-[#DF7701] flex items-center justify-center shrink-0 shadow">
                      <Bot className="w-4 h-4 text-white" />
                    </div>
                    <div className="bg-gray-100 rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    </div>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
            </ScrollArea>
            <div className="p-4 border-t bg-white">
              <form onSubmit={e => { e.preventDefault(); sendMessage() }} className="flex gap-2">
                <Input
                  placeholder="Ask a question about your products..."
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  className="flex-1"
                  disabled={loading}
                />
                <Button
                  type="submit"
                  disabled={loading || !message.trim()}
                  className="bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white shadow-lg shadow-orange-500/20"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </form>
            </div>
          </CardContent>
        </Card>
      </div>

      {lastResponse && (
        <div className="w-full lg:w-72 shrink-0">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm"><Info className="w-3.5 h-3.5 inline mr-1.5" /> Last Response</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div><span className="text-muted-foreground">Intent:</span> <Badge variant="secondary" className="text-[10px]">{lastResponse.intent || '-'}</Badge></div>
              <div><span className="text-muted-foreground">RAG Band:</span> <Badge className={`text-[10px] ${
                lastResponse.rag_band === 'high' ? 'bg-green-100 text-green-700' :
                lastResponse.rag_band === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                'bg-gray-100'
              }`}>{lastResponse.rag_band || '-'}</Badge></div>
              <div><span className="text-muted-foreground">Session:</span> <code className="text-[10px]">{(lastResponse.session_id || '').slice(0, 8)}</code></div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
