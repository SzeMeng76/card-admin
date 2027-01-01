import { getTranslations } from 'next-intl/server'
import { CreditCard, CheckCircle2, Wallet, Activity, TrendingUp } from 'lucide-react'
import { getSession } from '@/lib/auth'
import { db, fmtAmountByCurrency } from '@/lib/db'
import PageHeader from '@/components/page-header'
import StatCard from '@/components/stat-card'
import PortalCards from './PortalCards'

export default async function PortalPage() {
  const t = await getTranslations()
  const session = await getSession()
  if (!session) return null

  const cards = db.cards.listByOwner(session.id)
  const activeCards = cards.filter(c => c.status === 'active').length
  const allTx = db.transactions.listByOwner(session.id)
  const todayCount = db.transactions.todayCountByOwner(session.id)

  // Group balance by currency
  const balanceByCurrency: Record<string, number> = {}
  for (const c of cards) {
    const cur = c.currency || 'USD'
    balanceByCurrency[cur] = (balanceByCurrency[cur] || 0) + c.balance
  }
  const balanceStr = fmtAmountByCurrency(Object.entries(balanceByCurrency).map(([currency, total]) => ({ currency, total })))
  const todayAmtStr = fmtAmountByCurrency(db.transactions.todayAmountByCurrencyByOwner(session.id))

  const stats = [
    { label: t('portal.myCardCount'), value: cards.length, icon: CreditCard, toneClassName: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400' },
    { label: t('portal.activeCards'), value: activeCards, icon: CheckCircle2, toneClassName: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400' },
    { label: t('portal.totalBalance'), value: balanceStr, icon: Wallet, toneClassName: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400' },
    { label: t('portal.txCount'), value: allTx.length, icon: TrendingUp, toneClassName: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400' },
    { label: t('portal.todayAmount'), value: `${todayCount} ${t('portal.txUnit')}`, sub: todayAmtStr, icon: Activity, toneClassName: 'bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-400' },
  ]

  return (
    <div>
      <PageHeader title={t('portal.title')} />

      {/* Stats */}
      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        {stats.map((s) => (
          <StatCard key={s.label} label={s.label} icon={s.icon} toneClassName={s.toneClassName} value={s.value} sub={'sub' in s ? s.sub : undefined} />
        ))}
      </div>

      {/* Cards list (client) */}
      <PortalCards />
    </div>
  )
}
