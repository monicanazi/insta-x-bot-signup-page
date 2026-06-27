import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'

import {
  Upload, MessageSquare, Database, Trash2, Send,
  FileText, CheckCircle, XCircle, RefreshCw, Bot,
  User, Info, Loader2, Wifi, WifiOff
} from 'lucide-react'

const API_BASE = '/instaxbot-api'
const ADMIN_KEY = localStorage.getItem('admin_api_key') || ''


interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  intent?: string
  confidence?: number
  rag_used?: boolean
  web_search_used?: boolean
}


export default function InstaxbotRagDashboard() {
  const [activeTab, setActiveTab] = useState('chat')
  const [adminKey, setAdminKey] = useState(ADMIN_KEY)
  const [healthStatus, setHealthStatus] = useState<'checking' | 'online' | 'offline'>('checking')

  useEffect(() => { checkHealth() }, [])
  useEffect(() => { localStorage.setItem('admin_api_key', adminKey) }, [adminKey])

  async function checkHealth() {
    setHealthStatus('checking')
    try {
      const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(5000) })
      setHealthStatus(res.ok ? 'online' : 'offline')
    } catch { setHealthStatus('offline') }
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
              InstaxBot RAG Dashboard
            </h1>
            <p className="text-xs text-muted-foreground">Test & manage your RAG pipeline</p>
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

      <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
        <div className="w-full md:w-80 border-b md:border-b-0 md:border-r bg-white/30 flex flex-col shrink-0">
          <div className="p-4 border-b">
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">Admin API Key</label>
            <div className="flex gap-2">
              <Input
                value={adminKey}
                onChange={e => setAdminKey(e.target.value)}
                placeholder="ywk_live_..."
                className="text-xs font-mono h-8"
                type="password"
              />
            </div>
          </div>

          <div className="p-4 flex flex-row md:flex-col gap-2 overflow-x-auto">
            <Button
              variant={activeTab === 'chat' ? 'default' : 'ghost'}
              className={`flex-1 md:w-full justify-center md:justify-start ${activeTab === 'chat' ? 'bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white' : ''}`}
              onClick={() => setActiveTab('chat')}
            >
              <MessageSquare className="w-4 h-4 mr-2" />
              <span className="hidden sm:inline md:inline">Chat Interface</span>
              <span className="sm:hidden md:hidden">Chat</span>
            </Button>
            <Button
              variant={activeTab === 'upload' ? 'default' : 'ghost'}
              className={`flex-1 md:w-full justify-center md:justify-start ${activeTab === 'upload' ? 'bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white' : ''}`}
              onClick={() => setActiveTab('upload')}
            >
              <Upload className="w-4 h-4 mr-2" />
              <span className="hidden sm:inline md:inline">File Upload</span>
              <span className="sm:hidden md:hidden">Upload</span>
            </Button>
            <Button
              variant={activeTab === 'customers' ? 'default' : 'ghost'}
              className={`flex-1 md:w-full justify-center md:justify-start ${activeTab === 'customers' ? 'bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white' : ''}`}
              onClick={() => setActiveTab('customers')}
            >
              <Database className="w-4 h-4 mr-2" />
              <span className="hidden sm:inline md:inline">Namespaces</span>
              <span className="sm:hidden md:hidden">Namespaces</span>
            </Button>
          </div>
        </div>

        <div className="flex-1 md:overflow-y-auto p-3 md:p-6">
          {activeTab === 'chat' && <ChatPanel apiKey={adminKey} />}
          {activeTab === 'upload' && <UploadPanel apiKey={adminKey} />}
          {activeTab === 'customers' && <CustomersPanel apiKey={adminKey} />}
        </div>
      </div>
    </div>
  )
}

function ChatPanel({ apiKey }: { apiKey: string }) {
  const [message, setMessage] = useState('')
  const [senderId, setSenderId] = useState('test_user_1')
  const [keyId, setKeyId] = useState('')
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
    setMessage('')

    try {
      const form = new FormData()
      form.append('message', message)
      form.append('sender_id', senderId)
      if (keyId) form.append('key_id', keyId)

      const res = await fetch(`${API_BASE}/api/webhookroute/webhook`, {
        method: 'POST',
        headers: apiKey ? { 'X-API-Key': apiKey } : {},
        body: form,
      })
      const data = await res.json()
      const botMsg: ChatMessage = {
        role: 'assistant',
        content: data.answer || '(no response)',
        intent: data.intent,
        confidence: data.confidence,
        rag_used: data.rag_used,
        web_search_used: data.web_search_used,
      }
      setChatHistory(prev => [...prev, botMsg])
      setLastResponse(data)
    } catch (err: any) {
      setChatHistory(prev => [...prev, { role: 'assistant', content: `Error: ${err.message}` }])
    }
    setLoading(false)
  }

  return (
    <div className="h-full flex flex-col lg:flex-row gap-6">
      <div className="flex-1 flex flex-col min-w-0">
        <Card className="flex-1 flex flex-col">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-base flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#D74100]" /> Chat
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 p-0 flex flex-col">
            <ScrollArea className="flex-1 p-4">
              {chatHistory.length === 0 && (
                <div className="h-full flex items-center justify-center text-muted-foreground">
                  <div className="text-center">
                    <Bot className="w-12 h-12 mx-auto mb-3 opacity-20" />
                    <p className="text-sm">Send a message to test the RAG pipeline</p>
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
                          {msg.confidence !== undefined && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {(msg.confidence * 100).toFixed(0)}%
                            </Badge>
                          )}
                          {msg.rag_used && <Badge className="text-[10px] px-1.5 py-0 bg-green-100 text-green-700 hover:bg-green-100">RAG</Badge>}
                          {msg.web_search_used && <Badge className="text-[10px] px-1.5 py-0 bg-blue-100 text-blue-700 hover:bg-blue-100">Web</Badge>}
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
              <div className="flex gap-2 mb-2">
                <Input
                  placeholder="Sender ID"
                  value={senderId}
                  onChange={e => setSenderId(e.target.value)}
                  className="text-xs h-8"
                />
                <Input
                  placeholder="Key ID (optional)"
                  value={keyId}
                  onChange={e => setKeyId(e.target.value)}
                  className="text-xs h-8"
                />
              </div>
              <form onSubmit={e => { e.preventDefault(); sendMessage() }} className="flex gap-2">
                <Input
                  placeholder="Type your message..."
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
              <div><span className="text-muted-foreground">Confidence:</span> {lastResponse.confidence !== undefined ? (lastResponse.confidence * 100).toFixed(1) + '%' : '-'}</div>
              <div><span className="text-muted-foreground">RAG used:</span> {lastResponse.rag_used ? <CheckCircle className="w-3 h-3 inline text-green-600" /> : <XCircle className="w-3 h-3 inline text-gray-400" />}</div>
              <div><span className="text-muted-foreground">Web search:</span> {lastResponse.web_search_used ? <CheckCircle className="w-3 h-3 inline text-green-600" /> : <XCircle className="w-3 h-3 inline text-gray-400" />}</div>
              {lastResponse.sources?.length > 0 && (
                <div>
                  <span className="text-muted-foreground">Sources:</span>
                  <div className="mt-1 space-y-1">
                    {lastResponse.sources.slice(0, 2).map((s: string, i: number) => (
                      <div key={i} className="text-[10px] text-muted-foreground line-clamp-2 bg-gray-50 rounded p-1.5">{s}</div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

function UploadPanel({ apiKey }: { apiKey: string }) {
  const [tenentId, setTenentId] = useState('')
  const [keyId, setKeyId] = useState('')
  const [fileContent, setFileContent] = useState('')
  const [filename, setFilename] = useState('')
  const [uploading, setUploading] = useState(false)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleUpload() {
    if (!fileContent.trim()) { setError('Please provide file content or select a file'); return }
    setUploading(true); setError(''); setResult(null)
    const actualKeyId = keyId || tenentId || 'default'
    try {
      const form = new FormData()
      form.append('message', '')
      form.append('sender_id', `uploader_${actualKeyId}`)
      form.append('key_id', actualKeyId)
      if (tenentId) form.append('tenant_id', tenentId)
      const fileBlob = new Blob([fileContent], { type: 'text/plain' })
      form.append('file', fileBlob, filename || 'knowledge_base.txt')

      const res = await fetch(`${API_BASE}/api/webhookroute/webhook`, {
        method: 'POST',
        headers: apiKey ? { 'X-API-Key': apiKey } : {},
        body: form,
      })
      const data = await res.json()
      setResult(data)
      if (!data.answer && !data.rag_used) {
        setError('Upload appears to have failed. Check the Python service logs.')
      }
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
    <div className="max-w-2xl mx-auto space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Upload className="w-4 h-4 text-[#D74100]" /> Upload Knowledge Base</CardTitle>
          <CardDescription>Upload text content to be chunked, embedded, and indexed into FAISS</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Tenant ID</label>
              <Input value={tenentId} onChange={e => setTenentId(e.target.value)} placeholder="e.g. tenant_123" className="h-9 text-sm" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Key ID (namespace)</label>
              <Input value={keyId} onChange={e => setKeyId(e.target.value)} placeholder="e.g. my_shop_1" className="h-9 text-sm" />
            </div>
          </div>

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
              placeholder="Paste your knowledge base content here...&#10;Or click Browse to select a .txt / .md / .csv file"
              className="min-h-[200px] font-mono text-xs"
            />
            {filename && <p className="text-xs text-muted-foreground mt-1">Selected: {filename}</p>}
          </div>

          {error && <div className="bg-red-50 text-red-700 text-xs rounded-lg p-3 border border-red-200">{error}</div>}

          <Button
            onClick={handleUpload}
            disabled={uploading || !fileContent.trim()}
            className="w-full bg-gradient-to-r from-[#C90000] via-[#D74100] to-[#DF7701] text-white shadow-lg shadow-orange-500/20"
          >
            {uploading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Processing...</> : <><Upload className="w-4 h-4 mr-2" /> Upload & Ingest</>}
          </Button>

          {result && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-sm font-medium text-green-800 flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4" /> File processed
              </p>
              <p className="text-xs text-green-600 mt-1">
                The service has received the file. Check the Python service logs for chunk count.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-sm flex items-center gap-2"><Info className="w-3.5 h-3.5" /> Ingest via API</CardTitle></CardHeader>
        <CardContent>
          <div className="bg-gray-50 rounded-lg p-3 text-xs font-mono text-gray-600">
            <p className="mb-1"><span className="text-gray-900">POST</span> {API_BASE}/api/webhookroute/webhook</p>
            <p className="text-gray-500">multipart: file + message + sender_id + key_id</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function CustomersPanel({ apiKey }: { apiKey: string }) {
  const [namespaces, setNamespaces] = useState<string[]>([])
  const [customers, setCustomers] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function loadCustomers() {
    setLoading(true); setError('')
    try {
      const res = await fetch(`${API_BASE}/admin/instaxbot/customers`, {
        headers: apiKey ? { 'X-API-Key': apiKey } : {},
      })
      const data = await res.json()
      setCustomers(data.customers || [])
      setNamespaces(data.faiss_namespaces || [])
    } catch (err: any) { setError(err.message) }
    setLoading(false)
  }

  async function deleteNamespace(keyId: string) {
    setDeleting(keyId)
    try {
      await fetch(`${API_BASE}/admin/instaxbot/customers/${keyId}`, {
        method: 'DELETE',
        headers: apiKey ? { 'X-API-Key': apiKey } : {},
      })
      await loadCustomers()
    } catch (err: any) { setError(err.message) }
    setDeleting(null)
  }

  useEffect(() => { loadCustomers() }, [])

  const allNamespaces = [...new Set([...customers.map((c: any) => c.key_id), ...namespaces])]

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base"><Database className="w-4 h-4 text-[#D74100]" /> Namespaces</CardTitle>
              <CardDescription>FAISS indexes and customer namespaces</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={loadCustomers} disabled={loading}>
                <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {error && <div className="bg-red-50 text-red-700 text-xs rounded-lg p-3 mb-4 border border-red-200">{error}</div>}

          {allNamespaces.length === 0 && !loading && (
            <div className="text-center py-12 text-muted-foreground">
              <Database className="w-10 h-10 mx-auto mb-3 opacity-20" />
              <p className="text-sm">No namespaces found</p>
              <p className="text-xs mt-1">Upload a file to create your first namespace</p>
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
            </div>
          )}

          {allNamespaces.length > 0 && (
            <div className="space-y-2">
              {allNamespaces.map(keyId => {
                const meta = customers.find((c: any) => c.key_id === keyId)
                const hasIndex = namespaces.includes(keyId)
                return (
                  <div key={keyId} className="flex items-center justify-between p-3 rounded-lg border bg-white hover:bg-gray-50 transition-colors">
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${hasIndex ? 'bg-green-100' : 'bg-gray-100'}`}>
                        {hasIndex
                          ? <CheckCircle className="w-4 h-4 text-green-600" />
                          : <Database className="w-4 h-4 text-gray-400" />
                        }
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium break-all">{keyId}</p>
                        <div className="text-xs text-muted-foreground mt-0.5 space-y-0.5 flex flex-col">
                          {meta?.instagram_username && <span>@{meta.instagram_username}</span>}
                          {meta?.tenant_id && <span>Tenant: {meta.tenant_id}</span>}
                          <span>Status: {!hasIndex ? 'No FAISS index' : 'Indexed'}</span>
                        </div>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteNamespace(keyId)}
                      disabled={deleting === keyId}
                      className="text-red-500 hover:text-red-700 hover:bg-red-50"
                    >
                      {deleting === keyId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm flex items-center gap-2"><Info className="w-3.5 h-3.5" /> Endpoints</CardTitle></CardHeader>
        <CardContent className="text-xs space-y-2">
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="font-mono text-[10px]">GET</Badge>
            <code className="text-muted-foreground">{API_BASE}/admin/instaxbot/customers</code>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="font-mono text-[10px]">DELETE</Badge>
            <code className="text-muted-foreground">{API_BASE}/admin/instaxbot/customers/{'{keyId}'}</code>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="font-mono text-[10px]">GET</Badge>
            <code className="text-muted-foreground">{API_BASE}/health</code>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
