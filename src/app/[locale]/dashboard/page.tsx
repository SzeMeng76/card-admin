import { getTranslations } from 'next-intl/server'
import { CreditCard, CheckCircle2, Wallet, TrendingUp, Activity, Users } from 'lucide-react'
import { db, fmtAmountByCurrency, balanceLines } from '@/lib/db'
import PageHeader from '@/components/page-header'
import StatCard from '@/components/stat-card'

export default async function DashboardPage() {
  const t = await getTranslations()

  const stats = db.cards.stats()
  const balanceLinesList = balanceLines(db.cards.balanceByCurrency())
  const maxBalanceLines = balanceLines(db.cards.maxBalanceByCurrency().map(r => ({ currency: r.currency, total: r.max })))
  const todayTx = db.transactions.todayCount()
  const todayAmtStr = fmtAmountByCurrency(db.transactions.todayAmountByCurrency())
  const userCount = db.users.list().length

  const items = [
    { label: t('dashboard.totalCards'), value: stats?.total ?? 0, icon: CreditCard, toneClassName: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400' },
    { label: t('dashboard.activeCards'), value: stats?.active ?? 0, icon: CheckCircle2, toneClassName: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' },
    { label: t('dashboard.totalBalance'), lines: balanceLinesList, icon: Wallet, toneClassName: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400' },
    { label: t('dashboard.maxBalance'), lines: maxBalanceLines, icon: TrendingUp, toneClassName: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400' },
    { label: t('dashboard.todayTransactions'), value: `${todayTx} ${t('dashboard.txUnit')}`, sub: todayAmtStr, icon: Activity, toneClassName: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400' },
    { label: t('dashboard.totalUsers'), value: userCount, icon: Users, toneClassName: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400' },
  ]

  return (
    <div>
      <PageHeader title={t('dashboard.title')} />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {items.map((item) => (
          <StatCard
            key={item.label}
            label={item.label}
            icon={item.icon}
            toneClassName={item.toneClassName}
            value={'value' in item ? item.value : undefined}
            lines={'lines' in item ? item.lines : undefined}
            sub={'sub' in item ? item.sub : undefined}
          />
        ))}
      </div>
    </div>
  )
}
