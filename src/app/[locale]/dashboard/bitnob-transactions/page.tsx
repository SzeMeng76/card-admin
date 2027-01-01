'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import DataTable from '@/components/data-table'
import PageHeader from '@/components/page-header'

const selectClass =
  'flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring'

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
        return 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400'
      case 'pending':
        return 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400'
      case 'failed':
        return 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400'
      default:
        return 'bg-muted text-muted-foreground border-border'
    }
  }

  const totalSpent = rows
    .filter(r => r.type === 'purchase' && r.status === 'completed')
    .reduce((sum, r) => sum + (Number(r.display_amount) || 0), 0)

  return (
    <div>
      <PageHeader
        title={t('bitnobTransactions.title')}
        description={t('bitnobTransactions.subtitle', { count: pageInfo?.total ?? rows.length })}
        actions={
          <div className="text-sm text-muted-foreground">
            {t('bitnobTransactions.spentInView')}: <span className="font-semibold text-foreground">${totalSpent.toFixed(2)}</span>
          </div>
        }
      />

      {error && <div className="mb-4 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400">{error}</div>}

      <form onSubmit={submitFilters} className="bg-card border border-border rounded-2xl shadow-sm p-5 mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <Label>{t('bitnobTransactions.search')}</Label>
            <Input value={filters.search} onChange={e => setFilters(f => ({ ...f, search: e.target.value }))} placeholder={t('bitnobTransactions.searchPlaceholder')} />
          </div>
          <div className="space-y-1">
            <Label>{t('wallet.txType')}</Label>
            <select className={selectClass} value={filters.type} onChange={e => setFilters(f => ({ ...f, type: e.target.value }))}>
              <option value="">{t('bitnobTransactions.allTypes')}</option>
              {TX_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label>{t('common.status')}</Label>
            <select className={selectClass} value={filters.status} onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}>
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
        <div className="bg-card border border-border rounded-2xl py-16 text-center text-muted-foreground text-sm">{t('common.loading')}</div>
      ) : rows.length === 0 ? (
        <div className="bg-card border border-border rounded-2xl py-16 text-center text-muted-foreground text-sm">{t('wallet.noTransactions')}</div>
      ) : (
        <>
          <div className="hidden sm:block">
            <DataTable
              columns={[
                {
                  key: 'createdAt',
                  label: t('common.createdAt'),
                  render: (tx) => <span className="whitespace-nowrap text-xs text-muted-foreground">{new Date(tx.created_at).toLocaleString()}</span>,
                },
                { key: 'cardNumber', label: t('cards.cardNumber'), render: (tx) => <span className="font-mono text-xs">{tx.last_four_digit ? `\u2022\u2022\u2022\u2022 ${tx.last_four_digit}` : '\u2014'}</span> },
                { key: 'cardholder', label: t('cards.cardholder'), render: (tx) => <span className="text-xs text-muted-foreground">{tx.cardholder_name || '\u2014'}</span> },
                { key: 'type', label: t('wallet.txType'), render: (tx) => <span className="text-xs capitalize text-muted-foreground">{tx.type}</span> },
                { key: 'amount', label: t('wallet.txAmount'), align: 'right', render: (tx) => <span className="text-xs font-medium">${tx.display_amount} {tx.currency}</span> },
                {
                  key: 'status',
                  label: t('common.status'),
                  render: (tx) => (
                    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium border ${statusStyle(tx.status)}`}>{tx.status}</span>
                  ),
                },
                { key: 'merchant', label: t('bitnobTransactions.merchant'), render: (tx) => <span className="text-xs text-muted-foreground">{tx.merchant_name || '\u2014'}</span> },
                {
                  key: 'note',
                  label: t('common.note'),
                  render: (tx) => (
                    <span className="block max-w-[16rem] truncate text-xs text-muted-foreground" title={tx.description}>
                      {tx.description || '\u2014'}
                    </span>
                  ),
                },
              ]}
              rows={rows}
              rowKey={(tx) => tx.id}
            />
          </div>

          <div className="sm:hidden space-y-3">
            {rows.map(tx => (
              <div key={tx.id} className="rounded-2xl border border-border bg-card p-4 shadow-sm">
                <div className="flex items-start justify-between mb-1">
                  <div>
                    <p className="text-sm font-semibold">${tx.display_amount} <span className="text-muted-foreground text-xs font-normal">{tx.currency}</span></p>
                    <p className="text-xs capitalize text-muted-foreground">{tx.type} · {tx.cardholder_name || '—'}</p>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${statusStyle(tx.status)}`}>{tx.status}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1">{new Date(tx.created_at).toLocaleString()}</p>
                {tx.merchant_name && <p className="text-xs text-muted-foreground mt-1">{tx.merchant_name}</p>}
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
