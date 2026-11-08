import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { db } from '@/lib/db'
import { broadcast } from '@/lib/bot'

// GET — 历史公告列表
export async function GET() {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const list = db.announcements.list(30)
  return NextResponse.json(list)
}

// POST — 发送公告
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { message, target } = await req.json()
  if (!message?.trim()) return NextResponse.json({ error: 'Message is required' }, { status: 400 })
  if (!['all', 'admin'].includes(target)) return NextResponse.json({ error: 'Invalid target' }, { status: 400 })

  const chatIds: number[] =
    target === 'admin'
      ? db.users.listAdminTelegramIds()
      : db.users.listAllTelegramIds()

  if (!chatIds.length) {
    return NextResponse.json({ error: 'No bound Telegram users found' }, { status: 400 })
  }

  const formatted =
    `📢 *公告通知*\n` +
    `━━━━━━━━━━━━━\n` +
    `${message.trim()}`

  const result = await broadcast(chatIds, formatted)
  db.announcements.create(message.trim(), target, result.ok, result.fail, session.id)

  return NextResponse.json(result)
}
