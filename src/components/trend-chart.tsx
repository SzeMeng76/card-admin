import { cn } from '@/lib/utils'

export interface TrendPoint {
  /** 完整日期 YYYY-MM-DD，轴标签只显示 MM-DD */
  label: string
  value: number
  /** 悬停提示附加文本，如金额 */
  detail?: string
}

interface TrendChartProps {
  title: string
  subtitle?: string
  data: TrendPoint[]
  className?: string
}

/** 自绘 SVG 面积趋势图（无图表依赖），颜色走主题变量，深色模式自动适配。 */
export default function TrendChart({ title, subtitle, data, className }: TrendChartProps) {
  const width = 640
  const height = 220
  const padL = 32
  const padR = 12
  const padT = 14
  const padB = 28
  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const max = Math.max(...data.map((d) => d.value), 1)
  const n = data.length
  const x = (i: number) => padL + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1))
  const y = (v: number) => padT + (1 - v / max) * innerH

  const linePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ')
  const areaPath = `${linePath} L${x(n - 1).toFixed(1)},${(padT + innerH).toFixed(1)} L${x(0).toFixed(1)},${(padT + innerH).toFixed(1)} Z`
  const gridFractions = [0, 0.5, 1]
  const labelIdx = [...new Set([0, Math.floor((n - 1) / 2), n - 1])].filter((i) => i >= 0 && i < n)

  return (
    <div className={cn('h-full rounded-2xl border border-border bg-card p-5 shadow-sm', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {data.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">—</p>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 h-auto w-full" role="img" aria-label={title}>
          {gridFractions.map((f) => (
            <g key={f}>
              <line
                x1={padL}
                x2={width - padR}
                y1={padT + (1 - f) * innerH}
                y2={padT + (1 - f) * innerH}
                className="stroke-border"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={padT + (1 - f) * innerH}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="14"
                className="fill-muted-foreground"
              >
                {Math.round(max * f)}
              </text>
            </g>
          ))}
          <path d={areaPath} className="fill-primary/15" />
          <path d={linePath} fill="none" className="stroke-primary" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {data.map((d, i) => (
            <circle key={d.label} cx={x(i)} cy={y(d.value)} r="3" className="fill-primary">
              <title>{`${d.label}: ${d.value}${d.detail ? ` · ${d.detail}` : ''}`}</title>
            </circle>
          ))}
          {labelIdx.map((i) => (
            <text
              key={data[i].label}
              x={x(i)}
              y={height - 8}
              textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}
              fontSize="14"
              className="fill-muted-foreground"
            >
              {data[i].label.slice(5)}
            </text>
          ))}
        </svg>
      )}
    </div>
  )
}

export interface CurrencyTotal {
  label: string
  total: number
  display: string
}

interface CurrencyBarsProps {
  title: string
  items: CurrencyTotal[]
  className?: string
}

/** 按币种余额构成（条宽相对最大值，不跨币种求和，避免口径误导）。 */
export function CurrencyBars({ title, items, className }: CurrencyBarsProps) {
  const max = Math.max(...items.map((i) => i.total), 0)
  return (
    <div className={cn('h-full rounded-2xl border border-border bg-card p-5 shadow-sm', className)}>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      {items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">—</p>
      ) : (
        <div className="mt-4 space-y-3">
          {items.map((item) => (
            <div key={item.label} className="flex items-center gap-3">
              <span className="w-10 shrink-0 text-xs font-medium text-muted-foreground">{item.label}</span>
              <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: max > 0 ? `${Math.max(4, (item.total / max) * 100)}%` : '0%' }}
                />
              </div>
              <span className="w-24 shrink-0 truncate text-right text-sm font-medium text-foreground">{item.display}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
