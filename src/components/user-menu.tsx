'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown, KeyRound, LogOut, Send } from 'lucide-react'
import { Button } from './ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'
import { Input, Label } from './ui/input'

interface UserMenuProps {
  username: string
  locale: string
}

export default function UserMenu({ username, locale }: UserMenuProps) {
  const t = useTranslations()
  const [showChangePw, setShowChangePw] = useState(false)
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' })
  const [pwError, setPwError] = useState('')
  const [showTelegram, setShowTelegram] = useState(false)
  const [tgLink, setTgLink] = useState('')
  const [tgLoading, setTgLoading] = useState(false)

  const initials = username.slice(0, 2).toUpperCase()

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    window.location.href = `/${locale}/login`
  }

  async function openTelegram() {
    setShowTelegram(true)
    setTgLink('')
    setTgLoading(true)
    const res = await fetch('/api/telegram')
    if (res.ok) {
      const data = await res.json()
      setTgLink(data.url)
    }
    setTgLoading(false)
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    setPwError('')
    if (pwForm.next !== pwForm.confirm) {
      setPwError(t('common.passwordMismatch'))
      return
    }
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: pwForm.current, newPassword: pwForm.next }),
    })
    if (res.ok) {
      setShowChangePw(false)
      setPwForm({ current: '', next: '', confirm: '' })
    } else {
      const data = await res.json()
      setPwError(data.error === 'Current password incorrect' ? t('common.wrongPassword') : data.error)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
              {initials}
            </span>
            <span className="hidden max-w-28 truncate sm:inline">{username}</span>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{username}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setShowChangePw(true)}>
            <KeyRound className="h-4 w-4" />
            {t('common.changePassword')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void openTelegram()}>
            <Send className="h-4 w-4" />
            {t('common.bindTelegram')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void logout()}>
            <LogOut className="h-4 w-4" />
            {t('common.logout')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={showTelegram} onOpenChange={setShowTelegram}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('common.telegramTitle')}</DialogTitle>
            <DialogDescription>{t('common.telegramDesc')}</DialogDescription>
          </DialogHeader>
          {tgLoading && <p className="text-sm text-muted-foreground">{t('common.telegramGenerating')}</p>}
          {tgLink && (
            <a
              href={tgLink}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full rounded-lg bg-sky-500 py-2 text-center text-sm font-medium text-white transition-colors hover:bg-sky-600"
            >
              {t('common.telegramOpen')}
            </a>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowTelegram(false)}>
              {t('common.cancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showChangePw}
        onOpenChange={(open) => {
          setShowChangePw(open)
          if (!open) setPwError('')
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('common.changePassword')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={changePassword} className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('common.currentPassword')}</Label>
              <Input type="password" value={pwForm.current} onChange={(e) => setPwForm((f) => ({ ...f, current: e.target.value }))} required />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.newPassword')}</Label>
              <Input type="password" value={pwForm.next} onChange={(e) => setPwForm((f) => ({ ...f, next: e.target.value }))} required />
            </div>
            <div className="space-y-1.5">
              <Label>{t('common.confirmPassword')}</Label>
              <Input type="password" value={pwForm.confirm} onChange={(e) => setPwForm((f) => ({ ...f, confirm: e.target.value }))} required />
            </div>
            {pwError && <p className="text-sm text-destructive">{pwError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowChangePw(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit">{t('common.save')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
