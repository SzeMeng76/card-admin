'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  ArrowLeftRight,
  CornerDownRight,
  CreditCard,
  Globe,
  Landmark,
  Layers,
  LayoutDashboard,
  Megaphone,
  Menu,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import Footer from './Footer'
import ThemeToggle from './theme-toggle'
import UserMenu from './user-menu'
import { cn } from '@/lib/utils'

interface NavLink {
  href: string
  labelKey: string
  icon: LucideIcon
  exact?: boolean
}

interface NavGroup {
  labelKey: string
  links: NavLink[]
}

interface AppShellProps {
  role: 'admin' | 'user'
  username: string
  locale: string
  children: ReactNode
}

export default function AppShell({ role, username, locale, children }: AppShellProps) {
  const t = useTranslations()
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)

  const base = `/${locale}`
  const groups: NavGroup[] =
    role === 'admin'
      ? [
          {
            labelKey: 'nav.groupOverview',
            links: [{ href: `${base}/dashboard`, labelKey: 'nav.dashboard', icon: LayoutDashboard, exact: true }],
          },
          {
            labelKey: 'nav.groupCards',
            links: [
              { href: `${base}/dashboard/cards`, labelKey: 'nav.cards', icon: CreditCard },
              { href: `${base}/dashboard/bitnob-cards`, labelKey: 'nav.bitnobCards', icon: Layers },
            ],
          },
          {
            labelKey: 'nav.groupFinance',
            links: [
              { href: `${base}/dashboard/wallet`, labelKey: 'nav.wallet', icon: Wallet },
              { href: `${base}/dashboard/transactions`, labelKey: 'nav.transactions', icon: ArrowLeftRight },
              { href: `${base}/dashboard/bitnob-transactions`, labelKey: 'nav.bitnobTransactions', icon: Landmark },
            ],
          },
          {
            labelKey: 'nav.groupSystem',
            links: [
              { href: `${base}/dashboard/users`, labelKey: 'nav.users', icon: Globe },
              { href: `${base}/dashboard/bitnob-customers`, labelKey: 'nav.bitnobCustomers', icon: CornerDownRight },
              { href: `${base}/dashboard/announce`, labelKey: 'nav.announce', icon: Megaphone },
            ],
          },
        ]
      : [
          {
            labelKey: 'nav.groupMain',
            links: [
              { href: `${base}/portal`, labelKey: 'nav.portal', icon: LayoutDashboard, exact: true },
              { href: `${base}/portal/transactions`, labelKey: 'nav.transactions', icon: ArrowLeftRight },
            ],
          },
        ]

  const allLinks = groups.flatMap((g) => g.links)
  const currentLabel =
    allLinks.find((l) => (l.exact ? pathname === l.href : pathname === l.href || pathname.startsWith(`${l.href}/`)))?.labelKey ??
    'nav.dashboard'

  function switchLocale() {
    const next = locale === 'zh' ? 'en' : 'zh'
    const newPath = pathname === `/${locale}` ? `/${next}` : pathname.replace(`/${locale}/`, `/${next}/`)
    router.push(newPath)
  }

  function isActive(link: NavLink) {
    return link.exact ? pathname === link.href : pathname === link.href || pathname.startsWith(`${link.href}/`)
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center gap-2.5 border-b border-border px-4 pr-12 lg:pr-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
          <CreditCard className="h-4 w-4" />
        </span>
        <span className="min-w-0 truncate text-sm font-semibold tracking-tight text-foreground">
          SM ONE <span className="hidden text-primary lg:inline">CARD MANAGER</span>
        </span>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.labelKey}>
            <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t(group.labelKey)}
            </p>
            <div className="space-y-0.5">
              {group.links.map((link) => {
                const Icon = link.icon
                const active = isActive(link)
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
                      active
                        ? 'bg-accent font-medium text-accent-foreground'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-accent-foreground',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{t(link.labelKey)}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-border p-3">
        <p className="truncate px-2 text-xs text-muted-foreground">
          {role === 'admin' ? t('roles.admin') : t('roles.user')} · {username}
        </p>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* 桌面端侧边栏 */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border bg-card lg:block">
        {sidebarContent}
      </aside>

      {/* 移动端抽屉 */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-border bg-card shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label={t('common.closeMenu')}
              className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-border bg-background/80 px-3 backdrop-blur sm:px-4">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label={t('common.openMenu')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <h2 className="truncate text-sm font-semibold text-foreground">{t(currentLabel)}</h2>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <button
              type="button"
              onClick={switchLocale}
              className="inline-flex h-9 items-center rounded-lg px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              {locale === 'zh' ? 'EN' : '中文'}
            </button>
            <UserMenu username={username} locale={locale} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6">{children}</main>
        <Footer />
      </div>
    </div>
  )
}
