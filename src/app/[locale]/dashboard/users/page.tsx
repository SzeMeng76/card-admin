'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import DataTable from '@/components/data-table'
import Modal from '@/components/modal'
import PageHeader from '@/components/page-header'

interface User {
  id: number
  username: string
  role: string
  created_at: string
  telegram_id: number | null
}

const selectFullClass =
  'flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring'

export default function UsersPage() {
  const t = useTranslations()
  const [users, setUsers] = useState<User[]>([])
  const [showAdd, setShowAdd] = useState(false)
  const [resetModal, setResetModal] = useState<User | null>(null)
  const [tgModal, setTgModal] = useState<User | null>(null)
  const [tgId, setTgId] = useState('')
  const [form, setForm] = useState({ username: '', password: '', role: 'user' })
  const [newPassword, setNewPassword] = useState('')
  const [search, setSearch] = useState('')

  async function load() {
    const data = await fetch('/api/users').then(r => r.json())
    setUsers(Array.isArray(data) ? data : [])
  }

  useEffect(() => { load() }, [])

  async function addUser(e: React.FormEvent) {
    e.preventDefault()
    await fetch('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    setShowAdd(false)
    setForm({ username: '', password: '', role: 'user' })
    load()
  }

  async function deleteUser(id: number) {
    if (!confirm(t('users.confirmDelete'))) return
    await fetch('/api/users', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    load()
  }

  async function resetPassword(e: React.FormEvent) {
    e.preventDefault()
    if (!resetModal) return
    await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: resetModal.id, password: newPassword }),
    })
    setResetModal(null)
    setNewPassword('')
  }

  async function setTelegramId(e: React.FormEvent) {
    e.preventDefault()
    if (!tgModal) return
    await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: tgModal.id, telegram_id: tgId ? Number(tgId) : null }),
    })
    setTgModal(null)
    setTgId('')
    load()
  }

  const filteredUsers = users.filter(user => {
    if (!search) return true
    const searchLower = search.toLowerCase()
    return (
      user.username.toLowerCase().includes(searchLower) ||
      (user.telegram_id && user.telegram_id.toString().includes(search))
    )
  })

  const openTgModal = (user: User) => {
    setTgModal(user)
    setTgId(user.telegram_id ? String(user.telegram_id) : '')
  }

  const roleBadge = (role: string) => (
    <Badge variant={role === 'admin' ? 'default' : 'secondary'}>
      {t(`users.${role as 'admin' | 'user'}`)}
    </Badge>
  )

  const rowActions = (user: User) => (
    <div className="flex gap-1">
      <Button size="sm" variant="outline" onClick={() => openTgModal(user)}>TG</Button>
      <Button size="sm" variant="outline" onClick={() => setResetModal(user)}>{t('users.resetPassword')}</Button>
      {user.role !== 'admin' && (
        <Button size="sm" variant="destructive" onClick={() => deleteUser(user.id)}>{t('common.delete')}</Button>
      )}
    </div>
  )

  return (
    <div>
      <PageHeader
        title={t('users.title')}
        actions={<Button onClick={() => setShowAdd(true)} className="w-full sm:w-auto">{t('users.addUser')}</Button>}
      />

      <div className="mb-4">
        <Input
          placeholder="搜索用户名或 Telegram ID..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="max-w-md"
        />
      </div>

      <Modal open={showAdd} onOpenChange={setShowAdd} title={t('users.addUser')}>
        <form onSubmit={addUser} className="space-y-3">
          <div className="space-y-1">
            <Label>{t('common.username')}</Label>
            <Input value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} required />
          </div>
          <div className="space-y-1">
            <Label>{t('common.password')}</Label>
            <Input type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required />
          </div>
          <div className="space-y-1">
            <Label>{t('users.role')}</Label>
            <select
              className={selectFullClass}
              value={form.role}
              onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
            >
              <option value="user">{t('users.user')}</option>
              <option value="admin">{t('users.admin')}</option>
            </select>
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit">{t('common.save')}</Button>
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>{t('common.cancel')}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={tgModal !== null}
        onOpenChange={(open) => { if (!open) setTgModal(null) }}
        title={`绑定 Telegram — ${tgModal?.username ?? ''}`}
        description="填入用户的 Telegram 数字 ID，留空则解除绑定。"
      >
        <form onSubmit={setTelegramId} className="space-y-3">
          <div className="space-y-1">
            <Label>Telegram ID</Label>
            <Input
              placeholder="例如：123456789"
              value={tgId}
              onChange={e => setTgId(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit">{t('common.save')}</Button>
            <Button type="button" variant="outline" onClick={() => setTgModal(null)}>{t('common.cancel')}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={resetModal !== null}
        onOpenChange={(open) => { if (!open) setResetModal(null) }}
        title={`${t('users.resetPassword')} — ${resetModal?.username ?? ''}`}
      >
        <form onSubmit={resetPassword} className="space-y-3">
          <div className="space-y-1">
            <Label>{t('users.newPassword')}</Label>
            <Input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit">{t('common.save')}</Button>
            <Button type="button" variant="outline" onClick={() => setResetModal(null)}>{t('common.cancel')}</Button>
          </div>
        </form>
      </Modal>

      {/* Desktop table */}
      <div className="hidden sm:block">
        <DataTable
          columns={[
            { key: 'username', label: t('common.username'), render: (user) => <span className="font-medium">{user.username}</span> },
            { key: 'role', label: t('users.role'), render: (user) => roleBadge(user.role) },
            {
              key: 'telegram',
              label: 'Telegram',
              render: (user) => (
                <span className="text-xs text-muted-foreground">
                  {user.telegram_id ? <span className="text-sky-600 dark:text-sky-400">{user.telegram_id}</span> : '—'}
                </span>
              ),
            },
            { key: 'createdAt', label: t('common.createdAt'), render: (user) => <span className="text-xs text-muted-foreground">{user.created_at.split('T')[0]}</span> },
            { key: 'actions', label: t('common.actions'), render: rowActions },
          ]}
          rows={filteredUsers}
          rowKey={(user) => user.id}
          emptyText="—"
        />
      </div>

      {/* Mobile cards */}
      <div className="space-y-3 sm:hidden">
        {filteredUsers.map(user => (
          <div key={user.id} className="rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow duration-200 hover:shadow-md">
            <div className="mb-2 flex items-start justify-between">
              <div className="font-medium">{user.username}</div>
              {roleBadge(user.role)}
            </div>
            <div className="mb-3 grid grid-cols-2 gap-y-1 text-xs text-muted-foreground">
              <div>Telegram: <span className={user.telegram_id ? 'text-sky-600 dark:text-sky-400' : 'text-muted-foreground'}>{user.telegram_id || '—'}</span></div>
              <div className="text-right">{user.created_at.split('T')[0]}</div>
            </div>
            <div className="flex flex-wrap gap-1">{rowActions(user)}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
