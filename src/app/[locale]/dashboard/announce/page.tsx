'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'

interface Announcement {
  id: number
  message: string
  target: 'all' | 'admin'
  sent_count: number
  fail_count: number
  created_by_name: string | null
  created_at: string
}

const TARGET_LABELS: Record<string, string> = {
  all: '全体用户',
  admin: '仅管理员',
}

export default function AnnouncePage() {
  const [message, setMessage] = useState('')
  const [target, setTarget] = useState<'all' | 'admin'>('admin')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ ok: number; fail: number; total: number } | null>(null)
  const [error, setError] = useState('')
  const [history, setHistory] = useState<Announcement[]>([])

  async function loadHistory() {
    const data = await fetch('/api/announce').then(r => r.json())
    if (Array.isArray(data)) setHistory(data)
  }

  useEffect(() => { loadHistory() }, [])

  async function send(e: React.FormEvent) {
    e.preventDefault()
    if (!message.trim()) return
    setSending(true)
    setResult(null)
    setError('')
    const res = await fetch('/api/announce', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: message.trim(), target }),
    })
    const data = await res.json()
    if (res.ok) {
      setResult(data)
      setMessage('')
      loadHistory()
    } else {
      setError(data.error || '发送失败')
    }
    setSending(false)
  }

  function fmtDate(s: string) {
    const d = new Date(s.endsWith('Z') ? s : s + 'Z')
    return new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Kuala_Lumpur',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(d).replace(',', '')
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold text-zinc-900">📢 公告推送</h1>

      {/* 发送表单 */}
      <div className="bg-white rounded-2xl shadow-md p-6">
        <form onSubmit={send} className="space-y-4">
          <div className="space-y-1">
            <Label>推送目标</Label>
            <div className="flex gap-3">
              {(['admin', 'all'] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTarget(t)}
                  className={`flex-1 py-2 px-4 rounded-lg border text-sm font-medium transition-all duration-150 ${
                    target === t
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                      : 'bg-white text-zinc-600 border-zinc-300 hover:border-zinc-400'
                  }`}
                >
                  {t === 'admin' ? '🔒 仅管理员' : '👥 全体用户'}
                </button>
              ))}
            </div>
            <p className="text-xs text-zinc-400 pt-1">
              {target === 'admin'
                ? '仅推送给已绑定 Telegram 的管理员，适合内部测试。'
                : '推送给所有已绑定 Telegram 的用户（含管理员）。'}
            </p>
          </div>

          <div className="space-y-1">
            <Label>公告内容</Label>
            <textarea
              className="flex w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none"
              rows={5}
              placeholder="输入公告内容，支持 Markdown 格式..."
              value={message}
              onChange={e => setMessage(e.target.value)}
              required
            />
            <p className="text-xs text-zinc-400">支持 Telegram Markdown：*粗体* _斜体_ `代码`</p>
          </div>

          {result && (
            <div className="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800">
              ✅ 发送完成：{result.ok} 成功{result.fail > 0 ? `，${result.fail} 失败` : ''}（共 {result.total} 人）
            </div>
          )}
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              ❌ {error}
            </div>
          )}

          <Button type="submit" disabled={sending || !message.trim()} className="w-full">
            {sending ? '发送中...' : '立即发送'}
          </Button>
        </form>
      </div>

      {/* 发送历史 */}
      {history.length > 0 && (
        <div className="bg-white rounded-2xl shadow-md overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-100">
            <h2 className="font-semibold text-zinc-800 text-sm">发送历史</h2>
          </div>
          <div className="divide-y divide-zinc-100">
            {history.map(a => (
              <div key={a.id} className="px-5 py-4">
                <div className="flex items-start justify-between gap-3 mb-1.5">
                  <span className={`shrink-0 inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                    a.target === 'admin'
                      ? 'bg-purple-50 text-purple-700 border border-purple-100'
                      : 'bg-blue-50 text-blue-700 border border-blue-100'
                  }`}>
                    {TARGET_LABELS[a.target] || a.target}
                  </span>
                  <span className="text-xs text-zinc-400 whitespace-nowrap">{fmtDate(a.created_at)}</span>
                </div>
                <p className="text-sm text-zinc-700 whitespace-pre-wrap break-words">{a.message}</p>
                <div className="mt-1.5 flex items-center gap-3 text-xs text-zinc-400">
                  <span>✅ {a.sent_count} 成功</span>
                  {a.fail_count > 0 && <span className="text-red-400">❌ {a.fail_count} 失败</span>}
                  {a.created_by_name && <span>by {a.created_by_name}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
