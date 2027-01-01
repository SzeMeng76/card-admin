'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import DataTable from '@/components/data-table'
import Modal from '@/components/modal'
import PageHeader from '@/components/page-header'
import { money } from '@/lib/currency'

const selectClass =
  'flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:w-auto'
const selectFullClass =
  'flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring'

interface Transaction {
  id: number
  card_number: string
  currency: string
  type: string
  amount: number
  balance_after: number
  note: string
  created_by_name: string
  created_at: string
  owner_name?: string
  owner_telegram_id?: number | null
}

interface Card {
  id: number
  card_number: string
  owner_name?: string
}

interface User {
  id: number
  username: string
}

export default function TransactionsPage() {
  const t = useTranslations()
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [cards, setCards] = useState<Card[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [search, setSearch] = useState('')
  const [filterCardId, setFilterCardId] = useState('')
  const [filterUserId, setFilterUserId] = useState('')
  const [filterType, setFilterType] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [editModal, setEditModal] = useState<Transaction | null>(null)
  const [form, setForm] = useState({ cardId: '', type: 'manual', amount: '', note: '', createdAt: '' })
  const [editForm, setEditForm] = useState({ type: 'manual', amount: '', note: '' })

  async function load() {
    const [tx, c, u] = await Promise.all([
      fetch('/api/transactions').then(r => r.json()),
      fetch('/api/cards').then(r => r.json()),
      fetch('/api/users').then(r => r.json()),
    ])
    setTransactions(tx)
    setCards(c)
    setUsers(u)
  }

  useEffect(() => { load() }, [])

  async function addTransaction(e: React.FormEvent) {
    e.preventDefault()
    await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cardId: Number(form.cardId),
        type: form.type,
        amount: Number(form.amount),
        note: form.note,
        ...(form.createdAt ? { createdAt: form.createdAt } : {}),
      }),
    })
    setShowAdd(false)
    setForm({ cardId: '', type: 'manual', amount: '', note: '', createdAt: '' })
    load()
  }

  function openEdit(tx: Transaction) {
    setEditForm({
      type: tx.type,
      amount: String(Math.abs(tx.amount)),
      note: tx.note || '',
    })
    setEditModal(tx)
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editModal) return
    const res = await fetch('/api/transactions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: editModal.id, type: editForm.type, amount: Number(editForm.amount), note: editForm.note }),
    })
    if (!res.ok) {
      const err = await res.json()
      alert(err.error || 'Error')
      return
    }
    setEditModal(null)
    await load()
  }

  async function deleteTx(id: number) {
    if (!confirm(t('transactions.confirmDelete'))) return
    await fetch('/api/transactions', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    load()
  }

  function exportCsv() {
    const headers = [t('transactions.cardNumber'), t('transactions.type'), t('transactions.amount'), t('transactions.balanceAfter'), t('common.note'), t('transactions.operator'), t('common.createdAt')]
    const rows = filtered.map(tx => [
      tx.card_number, tx.type, tx.amount, tx.balance_after, tx.note || '', tx.created_by_name || '', tx.created_at
    ])
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `transactions-${Date.now()}.csv`
    a.click()
  }

  const typeColors: Record<string, string> = {
    topup: 'bg-gradient-to-br from-green-50 to-emerald-50 text-green-700 border border-green-100',
    deduct: 'bg-gradient-to-br from-red-50 to-rose-50 text-red-700 border border-red-100',
    manual: 'bg-gradient-to-br from-blue-50 to-cyan-50 text-blue-700 border border-blue-100',
  }

  const typeLabel = (type: string) => {
    const map: Record<string, string> = {
      topup: t('transactions.topup'),
      deduct: t('transactions.deduct'),
      manual: t('transactions.manual'),
    }
    return map[type] || type
  }

  // 根据选择的用户筛选卡片列表
  const filteredCards = filterUserId
    ? cards.filter(c => {
        const user = users.find(u => String(u.id) === filterUserId)
        return c.owner_name === user?.username
      })
    : cards

  const filtered = transactions.filter(tx => {
    const term = search.trim().toLowerCase()
    const matchesSearch = !term ||
      tx.card_number.toLowerCase().includes(term) ||
      (tx.note || '').toLowerCase().includes(term) ||
      (tx.created_by_name || '').toLowerCase().includes(term) ||
      (tx.owner_name || '').toLowerCase().includes(term) ||
      (tx.owner_telegram_id && tx.owner_telegram_id.toString().includes(term))
    const matchesCard = !filterCardId || cards.find(c => c.card_number === tx.card_number && String(c.id) === filterCardId)
    const matchesUser = !filterUserId || (() => {
      const card = cards.find(c => c.card_number === tx.card_number)
      return card && card.owner_name === users.find(u => String(u.id) === filterUserId)?.username
    })()
    const matchesType = !filterType || tx.type === filterType
    return matchesSearch && matchesCard && matchesUser && matchesType
  })

  return (
    <div>
      <PageHeader
        title={t('transactions.title')}
        actions={
          <>
            <Button onClick={() => setShowAdd(true)} className="flex-1 sm:flex-none">{t('transactions.addRecord')}</Button>
            <Button variant="outline" onClick={exportCsv} className="flex-1 sm:flex-none">{t('common.export')}</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center flex-wrap">
        <Input
          placeholder="搜索卡号、owner、备注、操作者、Telegram ID..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full sm:max-w-xs"
        />
        <select
          className={selectClass}
          value={filterUserId}
          onChange={e => {
            setFilterUserId(e.target.value)
            setFilterCardId('') // 清空卡片选择，让用户重新选
          }}
        >
          <option value="">所有用户</option>
          {users.filter(u => (u as any).role !== 'admin').map(u => (
            <option key={u.id} value={u.id}>{u.username}</option>
          ))}
        </select>
        <select
          className={selectClass}
          value={filterCardId}
          onChange={e => setFilterCardId(e.target.value)}
        >
          <option value="">所有卡片</option>
          {filteredCards.map(c => (
            <option key={c.id} value={c.id}>{c.card_number}</option>
          ))}
        </select>
        <select
          className={selectClass}
          value={filterType}
          onChange={e => setFilterType(e.target.value)}
        >
          <option value="">所有类型</option>
          <option value="topup">{t('transactions.topup')}</option>
          <option value="deduct">{t('transactions.deduct')}</option>
          <option value="manual">{t('transactions.manual')}</option>
        </select>
      </div>

      {/* Add Transaction Modal */}
      <Modal open={showAdd} onOpenChange={setShowAdd} title={t('transactions.addRecord')}>
        <form onSubmit={addTransaction} className="space-y-3">
          <div className="space-y-1">
            <Label>{t('cards.cardNumber')}</Label>
            <select
              className={selectFullClass}
              value={form.cardId}
              onChange={e => setForm(f => ({ ...f, cardId: e.target.value }))}
              required
            >
              <option value="">— {t('cards.cardNumber')} —</option>
              {cards.map(c => (
                <option key={c.id} value={c.id}>{c.card_number}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>{t('transactions.type')}</Label>
            <select
              className={selectFullClass}
              value={form.type}
              onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
            >
              <option value="manual">{t('transactions.manual')}</option>
              <option value="topup">{t('transactions.topup')}</option>
              <option value="deduct">{t('transactions.deduct')}</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label>{t('transactions.amount')}</Label>
            <Input
              type="number"
              step="0.01"
              value={form.amount}
              onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-1">
            <Label>{t('common.note')}</Label>
            <Input value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
          </div>
          <div className="space-y-1">
            <Label>交易时间（可选）</Label>
            <Input type="datetime-local" value={form.createdAt} onChange={e => setForm(f => ({ ...f, createdAt: e.target.value }))} />
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit">{t('common.save')}</Button>
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>{t('common.cancel')}</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Transaction Modal */}
      <Modal
        open={editModal !== null}
        onOpenChange={(open) => { if (!open) setEditModal(null) }}
        title={<>{t('common.edit')} — <span className="font-mono text-xs">{editModal?.card_number}</span></>}
      >
        <form onSubmit={saveEdit} className="space-y-3">
          <div className="space-y-1">
            <Label>{t('transactions.type')}</Label>
            <select className={selectFullClass} value={editForm.type} onChange={e => setEditForm(f => ({ ...f, type: e.target.value }))}>
              <option value="manual">{t('transactions.manual')}</option>
              <option value="topup">{t('transactions.topup')}</option>
              <option value="deduct">{t('transactions.deduct')}</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label>{t('transactions.amount')}</Label>
            <Input type="number" min="0.01" step="0.01" value={editForm.amount} onChange={e => setEditForm(f => ({ ...f, amount: e.target.value }))} required />
          </div>
          <div className="space-y-1">
            <Label>{t('common.note')}</Label>
            <Input value={editForm.note} onChange={e => setEditForm(f => ({ ...f, note: e.target.value }))} />
          </div>
          <div className="flex gap-2 pt-2">
            <Button type="submit">{t('common.save')}</Button>
            <Button type="button" variant="outline" onClick={() => setEditModal(null)}>{t('common.cancel')}</Button>
          </div>
        </form>
      </Modal>

      {/* Desktop table */}
      <div className="hidden sm:block">
        <DataTable
          columns={[
            { key: 'cardNumber', label: t('transactions.cardNumber'), render: (tx) => <span className="font-mono text-xs">{tx.card_number}</span> },
            {
              key: 'owner',
              label: 'Owner',
              render: (tx) => (
                <span className="text-xs text-muted-foreground">
                  {tx.owner_name || '—'}
                  {tx.owner_telegram_id && <span className="ml-1 text-sky-600 dark:text-sky-400">(TG: {tx.owner_telegram_id})</span>}
                </span>
              ),
            },
            {
              key: 'type',
              label: t('transactions.type'),
              render: (tx) => (
                <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${typeColors[tx.type] || 'bg-muted text-muted-foreground'}`}>
                  {typeLabel(tx.type)}
                </span>
              ),
            },
            {
              key: 'amount',
              label: t('transactions.amount'),
              align: 'right',
              render: (tx) => (
                <span className={`font-medium ${tx.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                  {money(tx.currency, tx.amount, true)}
                </span>
              ),
            },
            { key: 'balanceAfter', label: t('transactions.balanceAfter'), align: 'right', render: (tx) => money(tx.currency, tx.balance_after) },
            { key: 'note', label: t('common.note'), render: (tx) => <span className="text-xs text-muted-foreground">{tx.note || '—'}</span> },
            { key: 'operator', label: t('transactions.operator'), render: (tx) => <span className="text-xs text-muted-foreground">{tx.created_by_name || '—'}</span> },
            {
              key: 'createdAt',
              label: t('common.createdAt'),
              render: (tx) => (
                <span className="whitespace-nowrap text-xs text-muted-foreground">
                  {new Date(tx.created_at.endsWith('Z') ? tx.created_at : tx.created_at + 'Z').toLocaleString()}
                </span>
              ),
            },
            {
              key: 'actions',
              label: t('common.actions'),
              render: (tx) => (
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => openEdit(tx)}>{t('common.edit')}</Button>
                  <Button size="sm" variant="destructive" onClick={() => deleteTx(tx.id)}>{t('common.delete')}</Button>
                </div>
              ),
            },
          ]}
          rows={filtered}
          rowKey={(tx) => tx.id}
          emptyText="—"
        />
      </div>

      {/* Mobile cards */}
      <div className="sm:hidden space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-card border border-border rounded-2xl py-16 text-center text-muted-foreground text-sm">—</div>
        ) : (
          filtered.map(tx => (
            <div key={tx.id} className="bg-card border border-border rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-200 p-5">
              <div className="flex items-start justify-between mb-2">
                <span className="font-mono text-xs">{tx.card_number}</span>
                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${typeColors[tx.type] || 'bg-muted text-muted-foreground'}`}>
                  {typeLabel(tx.type)}
                </span>
              </div>
              <div className={`text-lg font-medium mb-2 ${tx.amount > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                {money(tx.currency, tx.amount, true)}
              </div>
              <div className="grid grid-cols-2 gap-y-1 text-xs text-muted-foreground mb-3">
                <div>{t('transactions.balanceAfter')}: <span className="text-foreground">{money(tx.currency, tx.balance_after)}</span></div>
                <div className="text-right">{new Date(tx.created_at.endsWith('Z') ? tx.created_at : tx.created_at + 'Z').toLocaleDateString()}</div>
                {tx.owner_name && (
                  <div className="col-span-2">
                    Owner: <span className="text-foreground">{tx.owner_name}</span>
                    {tx.owner_telegram_id && <span className="ml-1 text-sky-600 dark:text-sky-400">(TG: {tx.owner_telegram_id})</span>}
                  </div>
                )}
                {tx.note && <div className="col-span-2">{t('common.note')}: <span className="text-foreground">{tx.note}</span></div>}
                {tx.created_by_name && <div className="col-span-2">{t('transactions.operator')}: <span className="text-foreground">{tx.created_by_name}</span></div>}
              </div>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" onClick={() => openEdit(tx)}>{t('common.edit')}</Button>
                <Button size="sm" variant="destructive" onClick={() => deleteTx(tx.id)}>{t('common.delete')}</Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
