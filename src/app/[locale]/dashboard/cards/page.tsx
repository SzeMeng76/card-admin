'use client'

import { useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { CreditCard, Wallet, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import { cs, money } from '@/lib/currency'

interface Card {
  id: number
  card_number: string
  owner_id: number | null
  owner_name: string | null
  owner_telegram_id?: number | null
  balance: number
  status: string
  note: string
  cvc: string | null
  cardholder: string | null
  currency: string
  created_at: string
  expires_at: string | null
  billing_address: string | null
  provider?: string
}

interface User {
  id: number
  username: string
  telegram_id?: number | null
}

export default function CardsPage() {
  const t = useTranslations()
  const [cards, setCards] = useState<Card[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [search, setSearch] = useState('')
  const [filterOwnerId, setFilterOwnerId] = useState('')
  const [filterTelegramId, setFilterTelegramId] = useState('')
  const [filterCurrency, setFilterCurrency] = useState('')
  const [sortKey, setSortKey] = useState<'default' | 'balanceDesc' | 'balanceAsc'>('default')
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [editModal, setEditModal] = useState<Card | null>(null)
  const [balanceModal, setBalanceModal] = useState<Card | null>(null)
  const [replaceModal, setReplaceModal] = useState<Card | null>(null)
  const [replaceForm, setReplaceForm] = useState({ cardNumber: '', cvc: '', expiresAt: '', transferBalance: true, note: '' })
  const [balanceType, setBalanceType] = useState<'topup' | 'deduct'>('topup')

  const [form, setForm] = useState({ cardNumber: '', ownerId: '', balance: '0', note: '', expiresAt: '', cvc: '', cardholder: '', currency: 'USD', billingAddress: { line1: '', line2: '', line3: '', city: '', state: '', postal_code: '', country: '' } })
  const [editForm, setEditForm] = useState({ cardNumber: '', cvc: '', cardholder: '', expiresAt: '', note: '', ownerId: '', currency: 'USD', billingAddress: { line1: '', line2: '', line3: '', city: '', state: '', postal_code: '', country: '' } })
  const [balanceForm, setBalanceForm] = useState({ amount: '', note: '', createdAt: '' })

  async function load() {
    setLoading(true)
    try {
      const [c, u] = await Promise.all([
        fetch('/api/cards').then(r => r.json()),
        fetch('/api/users').then(r => r.json()),
      ])
      setCards((c as any[]).filter(card => card.provider !== 'bitnob'))
      setUsers(u)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function addCard(e: React.FormEvent) {
    e.preventDefault()
    const billingAddr = Object.values(form.billingAddress).some(v => v) ? JSON.stringify(form.billingAddress) : null
    await fetch('/api/cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cardNumber: form.cardNumber,
        ownerId: form.ownerId ? Number(form.ownerId) : null,
        balance: Number(form.balance),
        note: form.note,
        expiresAt: form.expiresAt || null,
        cvc: form.cvc || null,
        cardholder: form.cardholder || null,
        currency: form.currency,
        billingAddress: billingAddr,
      }),
    })
    setShowAdd(false)
    setForm({ cardNumber: '', ownerId: '', balance: '0', note: '', expiresAt: '', cvc: '', cardholder: '', currency: 'USD', billingAddress: { line1: '', line2: '', line3: '', city: '', state: '', postal_code: '', country: '' } })
    load()
  }

  async function toggleStatus(card: Card) {
    await fetch('/api/cards', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: card.id, status: card.status === 'active' ? 'frozen' : 'active' }),
    })
    load()
  }

  function openEdit(card: Card) {
    let billingAddr = { line1: '', line2: '', line3: '', city: '', state: '', postal_code: '', country: '' }
    if (card.billing_address) {
      try {
        billingAddr = JSON.parse(card.billing_address)
      } catch {
        // Legacy format - ignore
      }
    }
    setEditForm({
      cardNumber: card.card_number,
      cvc: card.cvc || '',
      cardholder: card.cardholder || '',
      expiresAt: card.expires_at ? card.expires_at.split('T')[0].slice(0, 7) : '',
      note: card.note || '',
      ownerId: card.owner_id ? String(card.owner_id) : '',
      currency: card.currency || 'USD',
      billingAddress: billingAddr,
    })
    setEditModal(card)
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editModal) return
    const billingAddr = Object.values(editForm.billingAddress).some(v => v) ? JSON.stringify(editForm.billingAddress) : null
    const res = await fetch('/api/cards', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editModal.id,
        cardNumber: editForm.cardNumber,
        cvc: editForm.cvc || null,
        cardholder: editForm.cardholder || null,
        expiresAt: editForm.expiresAt || null,
        note: editForm.note,
        ownerId: editForm.ownerId ? Number(editForm.ownerId) : null,
        currency: editForm.currency,
        billingAddress: billingAddr,
      }),
    })
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || 'Error')
      return
    }
    setEditModal(null)
    load()
  }

  function openReplace(card: Card) {
    setReplaceForm({ cardNumber: '', cvc: '', expiresAt: '', transferBalance: true, note: '' })
    setReplaceModal(card)
  }

  async function saveReplace(e: React.FormEvent) {
    e.preventDefault()
    if (!replaceModal) return
    const res = await fetch('/api/cards/replace', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: replaceModal.id,
        cardNumber: replaceForm.cardNumber,
        cvc: replaceForm.cvc || null,
        expiresAt: replaceForm.expiresAt || null,
        transferBalance: replaceForm.transferBalance,
        note: replaceForm.note,
      }),
    })
    if (!res.ok) {
      alert((await res.json().catch(() => null))?.error || 'Error')
      return
    }
    setReplaceModal(null)
    load()
  }

  async function deleteCard(id: number) {
    if (!confirm(t('cards.confirmDelete'))) return
    await fetch('/api/cards', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    load()
  }

  async function updateBalance(e: React.FormEvent) {
    e.preventDefault()
    if (!balanceModal) return
    await fetch('/api/balance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cardId: balanceModal.id,
        type: balanceType,
        amount: Number(balanceForm.amount),
        note: balanceForm.note,
        ...(balanceForm.createdAt ? { createdAt: balanceForm.createdAt } : {}),
      }),
    })
    setBalanceModal(null)
    setBalanceForm({ amount: '', note: '', createdAt: '' })
    load()
  }

  // Filters that drive the statistics strip (search / owner / telegram)
  const searched = cards.filter(c => {
    const term = search.trim().toLowerCase()
    const matchesSearch = !term ||
      c.card_number.toLowerCase().includes(term) ||
      (c.owner_name || '').toLowerCase().includes(term) ||
      (c.owner_telegram_id && c.owner_telegram_id.toString().includes(term))
    const matchesOwner = !filterOwnerId ||
      (filterOwnerId === 'none' ? c.owner_id === null : String(c.owner_id) === filterOwnerId)
    const matchesTelegram = !filterTelegramId ||
      (c.owner_telegram_id && String(c.owner_telegram_id) === filterTelegramId)
    return matchesSearch && matchesOwner && matchesTelegram
  })

  // Per-currency balance statistics for active (normal) cards
  const statsByCurrency = useMemo(() => {
    const map = new Map<string, { currency: string; count: number; total: number; max: number }>()
    for (const c of searched) {
      if (c.status !== 'active') continue
      const currency = c.currency || 'USD'
      const entry = map.get(currency) || { currency, count: 0, total: 0, max: 0 }
      const balance = Number(c.balance) || 0
      entry.count += 1
      entry.total += balance
      entry.max = Math.max(entry.max, balance)
      map.set(currency, entry)
    }
    return Array.from(map.values()).sort((a, b) => a.currency.localeCompare(b.currency))
  }, [searched])

  const totalActiveCards = statsByCurrency.reduce((sum, s) => sum + s.count, 0)

  const filterCurrencies = useMemo(
    () => Array.from(new Set(searched.map(c => c.currency || 'USD'))).sort(),
    [searched],
  )

  // Sort within each currency group so balances of different currencies are never compared
  const sorted = useMemo(() => {
    const list = filterCurrency ? searched.filter(c => (c.currency || 'USD') === filterCurrency) : searched
    if (sortKey === 'default') return list
    const dir = sortKey === 'balanceDesc' ? -1 : 1
    return [...list].sort((a, b) => {
      const ca = a.currency || 'USD'
      const cb = b.currency || 'USD'
      if (ca !== cb) return ca.localeCompare(cb)
      return dir * ((Number(a.balance) || 0) - (Number(b.balance) || 0))
    })
  }, [searched, filterCurrency, sortKey])

  function toggleBalanceSort() {
    setSortKey(k => (k === 'default' ? 'balanceDesc' : k === 'balanceDesc' ? 'balanceAsc' : 'default'))
  }

  const maxStat = statsByCurrency.reduce<{ currency: string; count: number; total: number; max: number } | null>(
    (best, s) => (best && best.max >= s.max ? best : s),
    null,
  )

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
        <h1 className="text-2xl font-bold text-zinc-900">{t('cards.title')}</h1>
        <Button onClick={() => setShowAdd(true)} className="w-full sm:w-auto">{t('cards.addCard')}</Button>
      </div>

      {/* Balance statistics — active (normal) cards only, grouped by currency */}
      <div className="mb-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-100 bg-white shadow-md p-5">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl mb-3 bg-emerald-50">
            <Wallet className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-xs text-zinc-500 mb-1">{t('cards.activeBalanceCards')}</p>
          <p className="text-2xl font-bold text-zinc-900">{totalActiveCards}</p>
          <p className="text-xs text-zinc-400 truncate mt-0.5">{t('cards.activeCardsHint')}</p>
        </div>
        <div className="rounded-2xl border border-zinc-100 bg-white shadow-md p-5">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl mb-3 bg-amber-50">
            <CreditCard className="w-5 h-5 text-amber-600" />
          </div>
          <p className="text-xs text-zinc-500 mb-1">{t('cards.activeTotalBalance')}</p>
          {statsByCurrency.length === 0 ? (
            <p className="text-2xl font-bold text-zinc-900">—</p>
          ) : (
            <div className="space-y-1">
              {statsByCurrency.map(s => (
                <p key={s.currency} className="text-lg font-bold text-zinc-900 leading-tight">
                  {money(s.currency, s.total)}
                  <span className="text-xs text-zinc-400 font-normal ml-1">{s.currency}</span>
                </p>
              ))}
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-zinc-100 bg-white shadow-md p-5">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl mb-3 bg-violet-50">
            <TrendingUp className="w-5 h-5 text-violet-600" />
          </div>
          <p className="text-xs text-zinc-500 mb-1">{t('cards.maxSingleBalance')}</p>
          {statsByCurrency.length === 0 ? (
            <p className="text-2xl font-bold text-zinc-900">—</p>
          ) : (
            <div className="space-y-1">
              {statsByCurrency.map(s => (
                <p key={s.currency} className="text-lg font-bold text-zinc-900 leading-tight">
                  {money(s.currency, s.max)}
                  <span className="text-xs text-zinc-400 font-normal ml-1">{s.currency}</span>
                </p>
              ))}
            </div>
          )}
          {maxStat && (
            <p className="text-xs text-zinc-400 truncate mt-1">
              {t('cards.maxOverall')}: {money(maxStat.currency, maxStat.max)}
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-zinc-100 bg-white shadow-md p-5">
          <p className="text-xs text-zinc-500 mb-1">{t('cards.activeCardsByCurrency')}</p>
          {statsByCurrency.length === 0 ? (
            <p className="text-2xl font-bold text-zinc-900">—</p>
          ) : (
            <div className="space-y-1">
              {statsByCurrency.map(s => (
                <p key={s.currency} className="text-lg font-bold text-zinc-900 leading-tight">
                  {s.count}
                  <span className="text-xs text-zinc-400 font-normal ml-1">{t('cards.cardsUnit')} {s.currency}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:flex-wrap">
        <Input
          placeholder={t('cards.searchPlaceholder')}
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full sm:max-w-xs"
        />
        <select
          className="flex h-10 w-full sm:w-auto rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
          value={filterOwnerId}
          onChange={e => setFilterOwnerId(e.target.value)}
        >
          <option value="">{t('cards.allOwners')}</option>
          <option value="none">{t('cards.noOwner')}</option>
          {users.filter(u => (u as any).role !== 'admin').map(u => (
            <option key={u.id} value={u.id}>{u.username}</option>
          ))}
        </select>
        <select
          className="flex h-10 w-full sm:w-auto rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
          value={filterTelegramId}
          onChange={e => setFilterTelegramId(e.target.value)}
        >
          <option value="">所有 Telegram 用户</option>
          {Array.from(new Set(cards.filter(c => c.owner_telegram_id).map(c => c.owner_telegram_id!))).map(tgId => (
            <option key={tgId} value={tgId}>{tgId}</option>
          ))}
        </select>
        <select
          className="flex h-10 w-full sm:w-auto rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
          value={filterCurrency}
          onChange={e => setFilterCurrency(e.target.value)}
        >
          <option value="">{t('cards.allCurrencies')}</option>
          {filterCurrencies.map(cur => (
            <option key={cur} value={cur}>{cur}</option>
          ))}
        </select>
        <select
          className="flex h-10 w-full sm:w-auto rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
          value={sortKey}
          onChange={e => setSortKey(e.target.value as 'default' | 'balanceDesc' | 'balanceAsc')}
        >
          <option value="default">{t('cards.sortDefault')}</option>
          <option value="balanceDesc">{t('cards.sortBalanceDesc')}</option>
          <option value="balanceAsc">{t('cards.sortBalanceAsc')}</option>
        </select>
        {sortKey !== 'default' && (
          <p className="text-xs text-zinc-400">{t('cards.differentCurrencyHint')}</p>
        )}
      </div>

      {/* Add Card Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <h2 className="font-semibold mb-4">{t('cards.addCard')}</h2>
            <form onSubmit={addCard} className="space-y-3">
              <div className="space-y-1">
                <Label>{t('cards.cardNumber')}</Label>
                <Input value={form.cardNumber} onChange={e => setForm(f => ({ ...f, cardNumber: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.owner')}</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
                  value={form.ownerId}
                  onChange={e => setForm(f => ({ ...f, ownerId: e.target.value }))}
                >
                  <option value="">{t('cards.noOwner')}</option>
                  {users.filter(u => (u as any).role !== 'admin').map(u => (
                    <option key={u.id} value={u.id}>{u.username}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t('cards.initialBalance')}</Label>
                <Input type="number" min="0" step="0.01" value={form.balance} onChange={e => setForm(f => ({ ...f, balance: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('common.note')}</Label>
                <Input value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.expiresAt')}</Label>
                <Input type="month" value={form.expiresAt} onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cvc')}</Label>
                <Input value={form.cvc} maxLength={4} onChange={e => setForm(f => ({ ...f, cvc: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cardholder')}</Label>
                <Input value={form.cardholder} onChange={e => setForm(f => ({ ...f, cardholder: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.billingAddress')}</Label>
                <div className="space-y-2">
                  <Input value={form.billingAddress.line1} onChange={e => setForm(f => ({ ...f, billingAddress: { ...f.billingAddress, line1: e.target.value } }))} placeholder="Street Address (e.g. 3401 N. Miami Ave. Ste 230)" />
                  <Input value={form.billingAddress.line2} onChange={e => setForm(f => ({ ...f, billingAddress: { ...f.billingAddress, line2: e.target.value } }))} placeholder="Address Line 2 (optional)" />
                  <Input value={form.billingAddress.line3} onChange={e => setForm(f => ({ ...f, billingAddress: { ...f.billingAddress, line3: e.target.value } }))} placeholder="Address Line 3 (optional)" />
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={form.billingAddress.city} onChange={e => setForm(f => ({ ...f, billingAddress: { ...f.billingAddress, city: e.target.value } }))} placeholder="City (e.g. Miami)" />
                    <Input value={form.billingAddress.state} onChange={e => setForm(f => ({ ...f, billingAddress: { ...f.billingAddress, state: e.target.value } }))} placeholder="State (e.g. Florida)" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={form.billingAddress.postal_code} onChange={e => setForm(f => ({ ...f, billingAddress: { ...f.billingAddress, postal_code: e.target.value } }))} placeholder="Postal Code (e.g. 33127)" />
                    <Input value={form.billingAddress.country} onChange={e => setForm(f => ({ ...f, billingAddress: { ...f.billingAddress, country: e.target.value } }))} placeholder="Country (e.g. United States)" />
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <Label>{t('cards.currency')}</Label>
                <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))}>
                  <option value="USD">USD ($)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="HKD">HKD (HK$)</option>
                </select>
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="submit">{t('common.save')}</Button>
                <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>{t('common.cancel')}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Balance Modal */}
      {balanceModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <h2 className="font-semibold mb-1">{balanceModal.card_number}</h2>
            <p className="text-sm text-zinc-500 mb-4">{t('cards.balance')}: {money(balanceModal.currency, balanceModal.balance)}</p>
            <div className="flex gap-2 mb-4">
              <Button size="sm" variant={balanceType === 'topup' ? 'default' : 'outline'} onClick={() => setBalanceType('topup')}>{t('cards.topup')}</Button>
              <Button size="sm" variant={balanceType === 'deduct' ? 'destructive' : 'outline'} onClick={() => setBalanceType('deduct')}>{t('cards.deduct')}</Button>
            </div>
            <form onSubmit={updateBalance} className="space-y-3">
              <div className="space-y-1">
                <Label>{t('cards.amount')}</Label>
                <Input type="number" min="0.01" step="0.01" value={balanceForm.amount} onChange={e => setBalanceForm(f => ({ ...f, amount: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label>{t('common.note')}</Label>
                <Input value={balanceForm.note} onChange={e => setBalanceForm(f => ({ ...f, note: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>交易时间（可选）</Label>
                <Input type="datetime-local" value={balanceForm.createdAt} onChange={e => setBalanceForm(f => ({ ...f, createdAt: e.target.value }))} />
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="submit">{t('common.confirm')}</Button>
                <Button type="button" variant="outline" onClick={() => setBalanceModal(null)}>{t('common.cancel')}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Replace Card Modal */}
      {replaceModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <h2 className="font-semibold mb-1">{t('cards.replaceCard')}</h2>
            <p className="text-xs text-zinc-500 mb-4">
              <span className="font-mono">{replaceModal.card_number}</span> · {money(replaceModal.currency, replaceModal.balance)}
            </p>
            <p className="text-xs text-zinc-400 mb-3">{t('cards.replaceHint')}</p>
            <form onSubmit={saveReplace} className="space-y-3">
              <div className="space-y-1">
                <Label>{t('cards.newCardNumber')}</Label>
                <Input value={replaceForm.cardNumber} onChange={e => setReplaceForm(f => ({ ...f, cardNumber: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.expiresAt')}</Label>
                <Input type="month" value={replaceForm.expiresAt} onChange={e => setReplaceForm(f => ({ ...f, expiresAt: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cvc')}</Label>
                <Input value={replaceForm.cvc} maxLength={4} onChange={e => setReplaceForm(f => ({ ...f, cvc: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('common.note')}</Label>
                <Input value={replaceForm.note} onChange={e => setReplaceForm(f => ({ ...f, note: e.target.value }))} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={replaceForm.transferBalance} onChange={e => setReplaceForm(f => ({ ...f, transferBalance: e.target.checked }))} />
                {t('cards.transferBalance')}
              </label>
              <div className="flex gap-2 pt-2">
                <Button type="submit">{t('common.confirm')}</Button>
                <Button type="button" variant="outline" onClick={() => setReplaceModal(null)}>{t('common.cancel')}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Card Modal */}
      {editModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
            <h2 className="font-semibold mb-1">{t('common.edit')} — <span className="font-mono text-sm">{editModal.card_number}</span></h2>
            <form onSubmit={saveEdit} className="space-y-3 mt-4">
              <div className="space-y-1">
                <Label>{t('cards.cardNumber')}</Label>
                <Input value={editForm.cardNumber} onChange={e => setEditForm(f => ({ ...f, cardNumber: e.target.value }))} required />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cardholder')}</Label>
                <Input value={editForm.cardholder} onChange={e => setEditForm(f => ({ ...f, cardholder: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.cvc')}</Label>
                <Input value={editForm.cvc} maxLength={4} onChange={e => setEditForm(f => ({ ...f, cvc: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.expiresAt')}</Label>
                <Input type="month" value={editForm.expiresAt} onChange={e => setEditForm(f => ({ ...f, expiresAt: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.owner')}</Label>
                <select
                  className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm"
                  value={editForm.ownerId}
                  onChange={e => setEditForm(f => ({ ...f, ownerId: e.target.value }))}
                >
                  <option value="">{t('cards.noOwner')}</option>
                  {users.filter(u => (u as any).role !== 'admin').map(u => (
                    <option key={u.id} value={u.id}>{u.username}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t('common.note')}</Label>
                <Input value={editForm.note} onChange={e => setEditForm(f => ({ ...f, note: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>{t('cards.billingAddress')}</Label>
                <div className="space-y-2">
                  <Input value={editForm.billingAddress.line1} onChange={e => setEditForm(f => ({ ...f, billingAddress: { ...f.billingAddress, line1: e.target.value } }))} placeholder="Street Address (e.g. 3401 N. Miami Ave. Ste 230)" />
                  <Input value={editForm.billingAddress.line2} onChange={e => setEditForm(f => ({ ...f, billingAddress: { ...f.billingAddress, line2: e.target.value } }))} placeholder="Address Line 2 (optional)" />
                  <Input value={editForm.billingAddress.line3} onChange={e => setEditForm(f => ({ ...f, billingAddress: { ...f.billingAddress, line3: e.target.value } }))} placeholder="Address Line 3 (optional)" />
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={editForm.billingAddress.city} onChange={e => setEditForm(f => ({ ...f, billingAddress: { ...f.billingAddress, city: e.target.value } }))} placeholder="City (e.g. Miami)" />
                    <Input value={editForm.billingAddress.state} onChange={e => setEditForm(f => ({ ...f, billingAddress: { ...f.billingAddress, state: e.target.value } }))} placeholder="State (e.g. Florida)" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={editForm.billingAddress.postal_code} onChange={e => setEditForm(f => ({ ...f, billingAddress: { ...f.billingAddress, postal_code: e.target.value } }))} placeholder="Postal Code (e.g. 33127)" />
                    <Input value={editForm.billingAddress.country} onChange={e => setEditForm(f => ({ ...f, billingAddress: { ...f.billingAddress, country: e.target.value } }))} placeholder="Country (e.g. United States)" />
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <Label>{t('cards.currency')}</Label>
                <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={editForm.currency} onChange={e => setEditForm(f => ({ ...f, currency: e.target.value }))}>
                  <option value="USD">USD ($)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="HKD">HKD (HK$)</option>
                </select>
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="submit">{t('common.save')}</Button>
                <Button type="button" variant="outline" onClick={() => setEditModal(null)}>{t('common.cancel')}</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl shadow-md py-16 text-center text-zinc-400 text-sm">
          {t('common.loading')}
        </div>
      ) : sorted.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-md py-16 text-center text-zinc-400 text-sm">
          {t('cards.noResults')}
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden sm:block bg-white rounded-2xl shadow-md overflow-hidden overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 border-b border-zinc-200">
                <tr>
                  <th className="text-left px-4 py-3 text-zinc-500 font-medium text-xs whitespace-nowrap">{t('cards.cardNumber')}</th>
                  <th className="text-left px-4 py-3 text-zinc-500 font-medium text-xs whitespace-nowrap">{t('cards.owner')}</th>
                  <th
                    onClick={toggleBalanceSort}
                    className="text-left px-4 py-3 text-zinc-500 font-medium text-xs whitespace-nowrap cursor-pointer select-none hover:text-zinc-900"
                    title={t('cards.sortByBalance')}
                  >
                    {t('cards.balance')}
                    <span className="ml-1 text-zinc-400">
                      {sortKey === 'balanceDesc' ? '▼' : sortKey === 'balanceAsc' ? '▲' : '↕'}
                    </span>
                  </th>
                  {[t('common.status'), t('cards.expiresAt'), t('cards.billingAddress'), t('common.note'), t('common.actions')].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-zinc-500 font-medium text-xs whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {sorted.map(card => (
                  <tr key={card.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3 font-mono text-xs">{card.card_number}</td>
                    <td className="px-4 py-3 text-zinc-600">
                      {card.owner_name || <span className="text-zinc-400">{t('cards.noOwner')}</span>}
                      {card.owner_telegram_id && <span className="ml-2 text-xs text-blue-600">(TG: {card.owner_telegram_id})</span>}
                    </td>
                    <td className="px-4 py-3 font-medium">{money(card.currency, card.balance)} <span className="text-zinc-400 text-xs font-normal">{card.currency}</span></td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${card.status === 'active' ? 'bg-gradient-to-br from-green-50 to-emerald-50 text-green-700 border border-green-100' : 'bg-gradient-to-br from-red-50 to-rose-50 text-red-700 border border-red-100'}`}>
                        {t(`common.${card.status as 'active' | 'frozen'}`)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-zinc-400 text-xs">{card.expires_at ? (() => { const p = card.expires_at.slice(0,7).split('-'); return `${p[1]}/${p[0]}` })() : '—'}</td>
                    <td className="px-4 py-3 text-zinc-400 text-xs max-w-[160px] truncate" title={card.billing_address || ''}>{card.billing_address || '—'}</td>
                    <td className="px-4 py-3 text-zinc-400 text-xs">{card.note || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => { setBalanceModal(card); setBalanceType('topup') }}>{t('cards.topup')}</Button>
                        <Button size="sm" variant="outline" onClick={() => openEdit(card)}>{t('common.edit')}</Button>
                        {card.provider !== 'bitnob' && <Button size="sm" variant="outline" onClick={() => openReplace(card)}>{t('cards.replace')}</Button>}
                        <Button size="sm" variant="outline" onClick={() => toggleStatus(card)}>
                          {card.status === 'active' ? t('cards.freeze') : t('cards.unfreeze')}
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => deleteCard(card.id)}>{t('common.delete')}</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked cards */}
          <div className="sm:hidden space-y-3">
            {sorted.map(card => (
              <div key={card.id} className="bg-white rounded-2xl shadow-md hover:shadow-lg transition-shadow duration-200 p-5">
                <div className="flex items-start justify-between mb-2">
                  <span className="font-mono text-xs">{card.card_number}</span>
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${card.status === 'active' ? 'bg-gradient-to-br from-green-50 to-emerald-50 text-green-700 border border-green-100' : 'bg-gradient-to-br from-red-50 to-rose-50 text-red-700 border border-red-100'}`}>
                    {t(`common.${card.status as 'active' | 'frozen'}`)}
                  </span>
                </div>
                <div className="text-lg font-medium mb-2">
                  {money(card.currency, card.balance)} <span className="text-zinc-400 text-xs font-normal">{card.currency}</span>
                </div>
                <div className="grid grid-cols-2 gap-y-1 text-xs text-zinc-500 mb-3">
                  <div>
                    {t('cards.owner')}: <span className="text-zinc-700">{card.owner_name || t('cards.noOwner')}</span>
                    {card.owner_telegram_id && <span className="ml-1 text-blue-600">(TG: {card.owner_telegram_id})</span>}
                  </div>
                  <div>{t('cards.expiresAt')}: <span className="text-zinc-700">{card.expires_at ? (() => { const p = card.expires_at!.slice(0,7).split('-'); return `${p[1]}/${p[0]}` })() : '—'}</span></div>
                  {card.billing_address && <div className="col-span-2 truncate">{t('cards.billingAddress')}: <span className="text-zinc-700">{card.billing_address}</span></div>}
                  {card.note && <div className="col-span-2">{t('common.note')}: <span className="text-zinc-700">{card.note}</span></div>}
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button size="sm" variant="outline" onClick={() => { setBalanceModal(card); setBalanceType('topup') }}>{t('cards.topup')}</Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(card)}>{t('common.edit')}</Button>
                  {card.provider !== 'bitnob' && <Button size="sm" variant="outline" onClick={() => openReplace(card)}>{t('cards.replace')}</Button>}
                  <Button size="sm" variant="outline" onClick={() => toggleStatus(card)}>
                    {card.status === 'active' ? t('cards.freeze') : t('cards.unfreeze')}
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => deleteCard(card.id)}>{t('common.delete')}</Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
