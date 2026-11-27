'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'

interface CardTransaction {
  id: string
  card_id: string
  type: string
  status: string
  amount: string
  currency: string
  display_amount: number
  reference: string
  description: string
  cardholder_name: string
  last_four_digit?: string
  merchant_name?: string
  created_at: string
}

interface PageInfo {
  has_next_page: boolean
  next_cursor: string
  total: number
}

const TX_TYPES = ['purchase', 'refund', 'funding', 'withdrawal', 'fee'] as const
const TX_STATUSES = ['completed', 'pending', 'failed'] as const

export default function BitnobTransactionsPage() {
  const t = useTranslations()

  const [rows, setRows] = useState<CardTransaction[]>([])
  const [pageInfo, setPageInfo] = useState<PageInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  const [filters, setFilters] = useState({
    search: '',
    type: '',
    status: '',
    cardholderName: '',
    lastFour: '',
    startDate: '',
    endDate: '',
  })

  const buildQuery = useCallback(
    (cursor?: string) => {
      const qs = new URLSearchParams()
      qs.set('limit', '100')
      if (cursor) qs.set('cursor', cursor)
      if (filters.search) qs.set('search', filters.search)
      if (filters.type) qs.set('type', filters.type)
      if (filters.status) qs.set('status', filters.status)
      if (filters.cardholderName) qs.set('cardholderName', filters.cardholderName)
      if (filters.lastFour) qs.set('lastFour', filters.lastFour)
      if (filters.startDate) qs.set('startDate', filters.startDate)
      if (filters.endDate) qs.set('endDate', filters.endDate)
      return qs.toString()
    },
    [filters],
  )

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/bitnob/cards/transactions?${buildQuery()}`)
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        setError(d.error || t('bitnobTransactions.loadFailed'))
        return
      }
      const data = await res.json()
      setRows(data.transactions ?? [])
      setPageInfo(data.page_info ?? null)
    } catch {
      setError(t('bitnobTransactions.loadFailed'))
    } finally {
      setLoading(false)
    }
  }

  async function loadMore() {
    if (!pageInfo?.has_next_page || !pageInfo.next_cursor) return
    setLoadingMore(true)
    try {
      const res = await fetch(`/api/bitnob/cards/transactions?${buildQuery(pageInfo.next_cursor)}`)
      if (!res.ok) return
      const data = await res.json()
      setRows(prev => [...prev, ...(data.transactions ?? [])])
      setPageInfo(data.page_info ?? null)
    } finally {
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function submitFilters(e: React.FormEvent) {
    e.preventDefault()
    load()
  }

  function resetFilters() {
    setFilters({ search: '', type: '', status: '', cardholderName: '', lastFour: '', startDate: '', endDate: '' })
    setTimeout(load, 0)
  }

  function statusStyle(status: string) {
    switch (status) {
      case 'completed':
        return 'bg-green-50 text-green-700 border-green-100'
      case 'pending':
        return 'bg-amber-50 text-amber-700 border-amber-100'
      case 'failed':
        return 'bg-red-50 text-red-700 border-red-100'
      default:
        return 'bg-zinc-50 text-zinc-600 border-zinc-200'
    }
  }

  const totalSpent = rows
    .filter(r => r.type === 'purchase' && r.status === 'completed')
    .reduce((sum, r) => sum + (Number(r.display_amount) || 0), 0)

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">{t('bitnobTransactions.title')}</h1>
          <p className="text-sm text-zinc-500 mt-1">
            {t('bitnobTransactions.subtitle', { count: pageInfo?.total ?? rows.length })}
          </p>
        </div>
        <div className="text-sm text-zinc-500">
          {t('bitnobTransactions.spentInView')}: <span className="font-semibold text-zinc-900">${totalSpent.toFixed(2)}</span>
        </div>
      </div>

      {error && <div className="mb-4 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2">{error}</div>}

      <form onSubmit={submitFilters} className="bg-white rounded-2xl shadow-md p-5 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label>{t('bitnobTransactions.search')}</Label>
            <Input value={filters.search} onChange={e => setFilters(f => ({ ...f, search: e.target.value }))} placeholder={t('bitnobTransactions.searchPlaceholder')} />
          </div>
          <div className="space-y-1">
            <Label>{t('wallet.txType')}</Label>
            <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}>
              <option value="">{t('bitnobTransactions.allTypes')}</option>
              {TX_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label>{t('common.status')}</Label>
            <select className="flex h-10 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm" value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
              <option value="">{t('bitnobTransactions.allStatuses')}</option>
              {TX_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label>{t('bitnobTransactions.cardholder')}</Label>
            <Input value={filters.cardholderName} onChange={e => setFilters(f => ({ ...f, cardholderName: e.target.value }))} />
          </div>
          <div className="space-y-1">
            <Label>{t('bitnobTransactions.lastFour')}</Label>
            <Input maxLength={4} value={filters.lastFour} onChange={e => setFilters(f => ({ ...f, lastFour: e.target.value.replace(/\D/g, '') }))} />
          </div>
          <div className="space-y-1">
            <Label>{t('bitnobTransactions.from')}</Label>
            <Input type="date" value={filters.startDate} onChange={e => setFilters(f => ({ ...f, startDate: e.target.value }))} />
          </div>
          <div className="space-y-1">
            <Label>{t('bitnobTransactions.to')}</Label>
            <Input type="date" value={filters.endDate} onChange={e => setFilters(f => ({ ...f, endDate: e.target.value }))} />
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" disabled={loading}>{t('common.search')}</Button>
            <Button type="button" variant="outline" onClick={resetFilters}>{t('common.reset')}</Button>
          </div>
        </div>
      </form>

      {loading ? (
        <div className="bg-white rounded-2xl shadow-md py-16 text-center text-zinc-400 text-sm">{t('common.loading')}</div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-md py-16 text-center text-zinc-400 text-sm">{t('wallet.noTransactions')}</div>
      ) : (
        <>
          <div className="hidden sm:block bg-white rounded-2xl shadow-md overflow-hidden overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 border-b border-zinc-200">
                <tr>
                  {[
                    t('common.createdAt'),
                    t('cards.cardNumber'),
                    t('cards.cardholder'),
                    t('wallet.txType'),
                    t('wallet.txAmount'),
                    t('common.status'),
                    t('bitnobTransactions.merchant'),
                    t('common.note'),
                  ].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-zinc-500 font-medium text-xs whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map(tx => (
                  <tr key={tx.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3 text-zinc-400 text-xs whitespace-nowrap">{new Date(tx.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3 font-mono text-xs">{tx.last_four_digit ? `•••• ${tx.last_four_digit}` : '—'}</td>
                    <td className="px-4 py-3 text-zinc-600 text-xs">{tx.cardholder_name || '—'}</td>
                    <td className="px-4 py-3 text-zinc-600 text-xs capitalize">{tx.type}</td>
                    <td className="px-4 py-3 font-medium text-xs">${tx.display_amount} {tx.currency}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${statusStyle(tx.status)}`}>{tx.status}</span>
                    </td>
                    <td className="px-4 py-3 text-zinc-600 text-xs">{tx.merchant_name || '—'}</td>
                    <td className="px-4 py-3 text-zinc-400 text-xs max-w-[16rem] truncate" title={tx.description}>{tx.description || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="sm:hidden space-y-3">
            {rows.map(tx => (
              <div key={tx.id} className="bg-white rounded-2xl shadow-md p-4">
                <div className="flex items-start justify-between mb-1">
                  <div>
                    <p className="text-sm font-semibold">${tx.display_amount} <span className="text-zinc-400 text-xs font-normal">{tx.currency}</span></p>
                    <p className="text-xs text-zinc-500 capitalize">{tx.type} · {tx.cardholder_name || '—'}</p>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${statusStyle(tx.status)}`}>{tx.status}</span>
                </div>
                <p className="text-xs text-zinc-400 mt-1">{new Date(tx.created_at).toLocaleString()}</p>
                {tx.merchant_name && <p className="text-xs text-zinc-500 mt-1">{tx.merchant_name}</p>}
              </div>
            ))}
          </div>

          {pageInfo?.has_next_page && (
            <div className="flex justify-center mt-4">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? t('common.loading') : t('bitnobTransactions.loadMore')}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
