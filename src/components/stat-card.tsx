import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  icon: LucideIcon
  /** 图标底色与文字色的组合类，如 "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10" */
  toneClassName: string
  value?: ReactNode
  lines?: string[]
  sub?: string
  /** 趋势差值文案（如 +12%），P2 阶段接入；为空不展示 */
  trend?: string
  trendUp?: boolean
}

export default function StatCard({ label, icon: Icon, toneClassName, value, lines, sub, trend, trendUp }: StatCardProps) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className={cn('mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl', toneClassName)}>
        <Icon className="h-5 w-5" />
      </div>
      <p className="mb-1 text-xs text-muted-foreground">{label}</p>
      {lines ? (
        lines.length === 0 ? (
          <p className="text-2xl font-bold text-card-foreground">—</p>
        ) : (
          <div className="space-y-0.5">
            {lines.map((line) => (
              <p key={line} className="break-all text-lg font-bold leading-tight text-card-foreground">{line}</p>
            ))}
          </div>
        )
      ) : (
        <p className="truncate text-2xl font-bold text-card-foreground">{value}</p>
      )}
      {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
      {trend && (
        <p className={cn('mt-1 text-xs font-medium', trendUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400')}>
          {trendUp ? '▲' : '▼'} {trend}
        </p>
      )}
    </div>
  )
}
