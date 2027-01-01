'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import DataTable from '@/components/data-table'
import PageHeader from '@/components/page-header'
import { money } from '@/lib/currency'

interface Transaction {
  id: number
  card_number: string
  currency: string
  type: string
  amount: number
  balance_after: number
  note: string
  created_at: string
}

const selectClass =
  'flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:w-auto'

export default function PortalTransactionsPage() {
  const t = useTranslations()
  const [transactions, setTransactions] = useState<Transaction[]>([])

  useEffect(() => {
    fetch('/api/transactions')
      .then(r => r.json())
      .then((data) => setTransactions(Array.isArray(data) ? data : []))
      .catch(() => setTransactions([]))
  }, [])

  return (
    <div>
      <PageHeader title={t('transactions.title')} />
      <DataTable
        rows={transactions}
        rowKey={(tx) => tx.id}
        emptyText="—"
        searchText={(tx) => `${tx.card_number} ${tx.type} ${tx.note || ''}`}
        searchPlaceholder={t('common.search')}
        columns={[
          { key: 'cardNumber', label: t('transactions.cardNumber'), render: (tx) => <span className="font-mono text-xs">{tx.card_number}</span> },
          { key: 'type', label: t('transactions.type') },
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
          {
            key: 'createdAt',
            label: t('common.createdAt'),
            render: (tx) => (
              <span className="whitespace-nowrap text-xs text-muted-foreground">
                {new Date(tx.created_at.endsWith('Z') ? tx.created_at : tx.created_at + 'Z').toLocaleString()}
              </span>
            ),
          },
        ]}
      />
    </div>
  )
}
