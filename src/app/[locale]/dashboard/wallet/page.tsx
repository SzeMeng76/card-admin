'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input, Label } from '@/components/ui/input'
import DataTable from '@/components/data-table'
import Modal from '@/components/modal'
import PageHeader from '@/components/page-header'

interface Account {
  account_id: string
  account_number: string
  currency: string
  ledger_balance: string
  available_balance: string
  ledger_balance_formatted: string
  available_balance_formatted: string
}

interface Address {
  id: string
  chain: string
  address: string
  status: string
  label: string | null
  created_at?: string
}

interface Transaction {
  transaction_id: string
  currency: string
  type: string
  state: string
  reference: string
  created_at: string
  amount_formatted: string
  fee_formatted: string
  side: 'Credit' | 'Debit'
}

const CHAINS = ['bitcoin', 'ethereum', 'base', 'arbitrum', 'optimism', 'polygon', 'bsc', 'avalanche', 'solana', 'stellar', 'tron', 'plasma']

export default function WalletPage() {
  const t = useTranslations()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [addresses, setAddresses] = useState<Address[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showGenerate, setShowGenerate] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState('')
  const [chain, setChain] = useState('bitcoin')
  const [label, setLabel] = useState('')
  const [copied, setCopied] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [balRes, addrRes, txRes] = await Promise.all([
        fetch('/api/bitnob/balances'),
        fetch('/api/bitnob/addresses'),
        fetch('/api/bitnob/transactions?limit=20'),
      ])
      const failed = [balRes, addrRes, txRes].find(r => !r.ok)
      if (failed) {
        const data = await failed.json().catch(() => ({}))
        setError(data.error || t('wallet.loadFailed'))
        return
      }
      setAccounts(await balRes.json())
      setAddresses(await addrRes.json())
      setTransactions((await txRes.json()).transactions)
    } catch {
      setError(t('wallet.loadFailed'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function generateAddress(e: React.FormEvent) {
    e.preventDefault()
    setGenerating(true)
    setGenError('')
    try {
      const res = await fetch('/api/bitnob/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chain, label: label || undefined }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setGenError(data.error || t('wallet.generateFailed'))
        return
      }
      setShowGenerate(false)
      setLabel('')
      load()
    } catch {
      setGenError(t('wallet.generateFailed'))
    } finally {
      setGenerating(false)
    }
  }

  function copyAddress(addr: string) {
    navigator.clipboard.writeText(addr)
    setCopied(addr)
    setTimeout(() => setCopied(''), 1500)
  }

  return (
    <div>
      <PageHeader
        title={t('wallet.title')}
        actions={<Button onClick={() => setShowGenerate(true)} className="w-full sm:w-auto">{t('wallet.generateAddress')}</Button>}
      />

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400">{error}</div>
      )}

      {/* Generate Address Modal */}
      <Modal open={showGenerate} onOpenChange={(open) => { setShowGenerate(open); if (!open) setGenError('') }} title={t('wallet.generateAddress')}>
        <form onSubmit={generateAddress} className="space-y-3">
              {genError && (
                <div className="rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm px-3 py-2 dark:bg-red-500/10 dark:border-red-500/20 dark:text-red-400">{genError}</div>
              )}
              <div className="space-y-1">
                <Label>{t('wallet.chain')}</Label>
                <select className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring" value={chain} onChange={e => setChain(e.target.value)}>
                  {CHAINS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t('wallet.label')}</Label>
                <Input value={label} onChange={e => setLabel(e.target.value)} placeholder={t('wallet.labelPlaceholder')} />
              </div>
              <div className="flex gap-2 pt-2">
          <Button type="submit" disabled={generating}>{generating ? t('cards.issuing') : t('common.confirm')}</Button>
          <Button type="button" variant="outline" onClick={() => { setShowGenerate(false); setGenError('') }}>{t('common.cancel')}</Button>
        </div>
        </form>
      </Modal>

      {loading ? (
        <div className="bg-card border border-border rounded-2xl py-16 text-center text-muted-foreground text-sm">{t('common.loading')}</div>
      ) : (
        <>
          <h2 className="text-sm font-semibold text-muted-foreground mb-3">{t('wallet.balances')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mb-8">
            {accounts.map(a => (
              <div key={a.account_id} className="rounded-2xl border border-border bg-card shadow-sm p-5">
                <p className="text-xs text-muted-foreground mb-1">{a.currency}</p>
                <p className="text-xl font-bold text-foreground">{a.available_balance_formatted}</p>
              </div>
            ))}
          </div>

          <h2 className="text-sm font-semibold text-muted-foreground mb-3">{t('wallet.depositAddresses')}</h2>
          {addresses.length === 0 ? (
            <div className="bg-card border border-border rounded-2xl py-16 text-center text-muted-foreground text-sm">{t('wallet.noAddresses')}</div>
          ) : (
            <DataTable
              columns={[
                { key: 'chain', label: t('wallet.chain'), render: (a) => <span className="text-xs font-medium uppercase text-muted-foreground">{a.chain}</span> },
                { key: 'address', label: t('wallet.address'), render: (a) => <span className="break-all font-mono text-xs">{a.address}</span> },
                { key: 'label', label: t('wallet.label'), render: (a) => <span className="text-xs text-muted-foreground">{a.label || '—'}</span> },
                {
                  key: 'status',
                  label: t('common.status'),
                  render: (a) => (
                    <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {a.status}
                    </span>
                  ),
                },
                {
                  key: 'actions',
                  label: t('common.actions'),
                  render: (a) => (
                    <Button size="sm" variant="outline" onClick={() => copyAddress(a.address)}>
                      {copied === a.address ? t('wallet.copied') : t('wallet.copy')}
                    </Button>
                  ),
                },
              ]}
              rows={addresses}
              rowKey={(a) => a.id}
            />
          )}

          <h2 className="text-sm font-semibold text-muted-foreground mb-3 mt-8">{t('wallet.recentTransactions')}</h2>
          {transactions.length === 0 ? (
            <div className="bg-card border border-border rounded-2xl py-16 text-center text-muted-foreground text-sm">{t('wallet.noTransactions')}</div>
          ) : (
            <DataTable
              columns={[
                { key: 'type', label: t('wallet.txType'), render: (tx) => <span className="text-xs text-muted-foreground">{tx.type}</span> },
                {
                  key: 'amount',
                  label: t('wallet.txAmount'),
                  align: 'right',
                  render: (tx) => (
                    <span className={`text-xs font-medium ${tx.side === 'Credit' ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground'}`}>
                      {tx.amount_formatted}
                    </span>
                  ),
                },
                {
                  key: 'status',
                  label: t('common.status'),
                  render: (tx) => (
                    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium border ${
                      tx.state === 'SETTLED'
                        ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400'
                        : tx.state === 'FAILED' || tx.state === 'REVERSED'
                          ? 'bg-red-500/10 text-red-600 border-red-500/20 dark:text-red-400'
                          : 'bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400'
                    }`}>
                      {tx.state}
                    </span>
                  ),
                },
                {
                  key: 'createdAt',
                  label: t('common.createdAt'),
                  render: (tx) => <span className="whitespace-nowrap text-xs text-muted-foreground">{new Date(tx.created_at).toLocaleString()}</span>,
                },
              ]}
              rows={transactions}
              rowKey={(tx) => tx.transaction_id}
            />
          )}
        </>
      )}
    </div>
  )
}
