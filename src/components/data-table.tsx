'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { Search } from 'lucide-react'
import { Input } from './ui/input'
import { cn } from '@/lib/utils'

export interface DataTableColumn<T> {
  key: string
  label: string
  render?: (row: T) => ReactNode
  align?: 'left' | 'right' | 'center'
  className?: string
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  emptyText?: string
  onRowClick?: (row: T) => void
  /** 提供后显示行内搜索过滤（对每行返回可搜索文本） */
  searchText?: (row: T) => string
  searchPlaceholder?: string
}

export default function DataTable<T>({
  columns,
  rows,
  rowKey,
  emptyText = '—',
  onRowClick,
  searchText,
  searchPlaceholder,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    if (!searchText) return rows
    const term = query.trim().toLowerCase()
    if (!term) return rows
    return rows.filter((row) => searchText(row).toLowerCase().includes(term))
  }, [rows, searchText, query])

  const alignClass = (align?: string) =>
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'

  return (
    <div>
      {searchText && (
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder ?? 'Search'}
            className="pl-9"
          />
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-border bg-muted/50">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'whitespace-nowrap px-4 py-3 text-xs font-medium text-muted-foreground',
                    alignClass(col.align),
                    col.className,
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn('transition-colors hover:bg-muted/40', onRowClick && 'cursor-pointer')}
              >
                {columns.map((col) => (
                  <td key={col.key} className={cn('px-4 py-3 align-middle', alignClass(col.align), col.className)}>
                    {col.render ? col.render(row) : (row as Record<string, ReactNode>)[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center text-sm text-muted-foreground">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
