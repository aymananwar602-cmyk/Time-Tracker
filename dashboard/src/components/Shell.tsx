import { BarChart3, CalendarRange, Clock3, LayoutDashboard, LogOut, Menu, Moon, Sun, X, type LucideIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useLiveUpdates } from '../lib/live';
import { supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { Avatar, Button, cx } from './ui';

const LINKS: { to: string; label: string; short: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Dashboard', short: 'Today', icon: LayoutDashboard },
  { to: '/entries', label: 'Time entries', short: 'Entries', icon: Clock3 },
  { to: '/shifts', label: 'Shift planner', short: 'Shifts', icon: CalendarRange },
  { to: '/reports', label: 'Reports', short: 'Reports', icon: BarChart3 },
];

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      <img src="/icon.svg" alt="" className="size-9 rounded-[0.625rem] ring-1 ring-line" />
      <span className={cx('font-display text-lg font-extrabold tracking-tight', compact && 'lg:block md:hidden')}>Time Tracker</span>
    </span>
  );
}

export function Shell() {
  const { me } = useAuth();
  const live = useLiveUpdates();
  const [theme, toggleTheme] = useTheme();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  // The open menu covers the page: Escape closes it and the page behind it stays still.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-[100rem]">
      <div
        aria-hidden
        className={cx(
          'fixed inset-0 z-30 bg-[#0a0f19]/60 backdrop-blur-sm transition-opacity duration-300 md:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={() => setOpen(false)}
      />

      <aside
        id="menu"
        aria-label="Menu"
        {...(open && { role: 'dialog', 'aria-modal': true })}
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] shrink-0 flex-col border-r border-line p-4 transition-[translate,box-shadow] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] max-md:bg-raised',
          open && 'max-md:shadow-2xl',
          'md:sticky md:top-0 md:h-dvh md:w-[4.75rem] md:translate-x-0 lg:w-60',
          open ? 'translate-x-0' : 'max-md:invisible max-md:-translate-x-full',
        )}
      >
        <div className="mb-8 flex items-center justify-between px-0.5">
          <Logo compact />
          <Button look="bare" small icon={X} aria-label="Close menu" className="md:hidden" onClick={() => setOpen(false)} />
        </div>

        <nav className="space-y-1">
          {LINKS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={label}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cx(
                  'flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition',
                  isActive ? 'glass text-ink' : 'border border-transparent text-soft hover:bg-well hover:text-ink',
                )
              }
            >
              <Icon aria-hidden className="size-[1.125rem] shrink-0" />
              <span className="md:hidden lg:inline">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto space-y-3">
          <p className="flex items-center gap-2 px-3 text-xs text-faint" title={live ? 'Changes appear as they happen' : 'Refreshes every minute'}>
            <span className={cx('size-2 shrink-0 rounded-full', live ? 'bg-working' : 'bg-over')} />
            <span className="md:hidden lg:inline">{live ? 'Live updates on' : 'Refreshing every minute'}</span>
          </p>
          <div className="flex gap-1 md:flex-col lg:flex-row">
            <Button look="bare" icon={theme === 'dark' ? Sun : Moon} aria-label={`Use the ${theme === 'dark' ? 'light' : 'dark'} theme`} onClick={toggleTheme} />
            <Button look="bare" icon={LogOut} aria-label="Sign out" onClick={() => void supabase.auth.signOut()} />
          </div>
          {me && (
            <div className="flex items-center gap-3 border-t border-line px-0.5 pt-4">
              <Avatar name={me.name} url={me.avatarUrl} size={38} />
              <span className="min-w-0 md:hidden lg:block">
                <span className="block truncate text-sm font-semibold">{me.name}</span>
                <span className="block text-xs text-faint capitalize">{me.role}</span>
              </span>
            </div>
          )}
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 pt-4 pb-28 sm:px-6 md:pt-7 md:pb-12 lg:px-9">
        <div className="sticky top-0 z-20 -mx-4 mb-4 flex items-center justify-between border-b border-line bg-canvas/80 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6 md:hidden">
          <Logo />
          <Button icon={Menu} aria-label="Open menu" aria-expanded={open} aria-controls="menu" onClick={() => setOpen(true)} />
        </div>
        {/* Each page fades in as it opens. */}
        <div key={pathname} className="enter">
          <Outlet />
        </div>
      </main>

      {/* On phones the pages are one thumb away, at the bottom. */}
      <nav
        aria-label="Pages"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 grid grid-cols-4 rounded-2xl border border-line bg-raised/95 p-1.5 shadow-[var(--shade)] backdrop-blur-xl md:hidden"
      >
        {LINKS.map(({ to, short, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cx(
                'flex h-14 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl text-[0.6875rem] font-semibold transition active:scale-95',
                isActive ? 'bg-good-fill text-good' : 'text-soft',
              )
            }
          >
            <Icon aria-hidden className="size-5" />
            {short}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function PageHeader({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-extrabold tracking-tight">{title}</h1>
        {children && <p className="mt-1 text-sm text-soft">{children}</p>}
      </div>
      {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
    </header>
  );
}
