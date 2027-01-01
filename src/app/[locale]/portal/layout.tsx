import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import AppShell from '@/components/app-shell'

export default async function PortalLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const session = await getSession()
  if (!session) redirect(`/${locale}/login`)
  if (session.role === 'admin') redirect(`/${locale}/dashboard`)

  return (
    <AppShell role="user" username={session.username} locale={locale}>
      {children}
    </AppShell>
  )
}
