import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import AppShell from '@/components/app-shell'

export default async function DashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const session = await getSession()
  if (!session || session.role !== 'admin') redirect(`/${locale}/login`)

  return (
    <AppShell role="admin" username={session.username} locale={locale}>
      {children}
    </AppShell>
  )
}
