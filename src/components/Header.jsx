import { useEffect, useState } from 'react'
import {
  CalendarClock,
  Clock3,
  LayoutDashboard,
  LogOut,
  ScrollText,
  SlidersHorizontal,
  UsersRound,
} from 'lucide-react'
import { formatClock, formatDay } from '../lib/format'

function LiveClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="hidden items-center gap-2 rounded-lg border border-scada-border/70 bg-scada-card/50 px-2.5 py-1.5 text-[10px] text-slate-300 xl:flex">
      <Clock3 className="h-3.5 w-3.5 text-sky-400" />
      <span className="font-mono font-semibold tabular-nums text-slate-200">{formatClock(now)}</span>
      <span className="text-slate-600">·</span>
      <span className="font-medium text-slate-400">{formatDay(now)}</span>
    </div>
  )
}

function NavButton({ icon: Icon, label, onClick, active = false, tone = 'default' }) {
  const base =
    'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition sm:px-2.5'
  const tones = {
    default:
      'border-scada-border bg-scada-card/70 text-slate-300 hover:border-sky-600/60 hover:bg-scada-border hover:text-white',
    defrost:
      'border-sky-800/60 bg-sky-950/40 text-sky-300 hover:border-sky-500/60 hover:bg-sky-900/40 hover:text-white',
    danger:
      'border-red-800/50 bg-red-900/30 text-red-200 hover:border-red-700 hover:bg-red-800/50 hover:text-white',
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`${base} ${
        active
          ? 'border-sky-400/50 bg-sky-500/15 text-white shadow-sm shadow-sky-900/50'
          : tones[tone]
      }`}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2} />
      <span className="hidden lg:inline">{label}</span>
    </button>
  )
}

export default function Header({
  activeModal,
  isAdministrator,
  onHome,
  onOpenModal,
  onLogout,
}) {
  return (
    <header className="sticky top-0 z-40 border-b border-scada-border/80 bg-scada-sidebar/90 backdrop-blur-xl">
      <div className="flex min-h-14 items-center justify-between gap-3 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onHome}
            aria-label="SCG JWD Logistics home"
            title="Home"
            className="flex h-9 w-[112px] shrink-0 items-center justify-center rounded-lg border border-transparent bg-transparent px-1 transition hover:border-scada-border hover:bg-scada-card/50 sm:w-[132px]"
          >
            <img
              src="/brand/scgjwd-logo-blue.png"
              alt=""
              className="h-7 w-full object-contain"
            />
          </button>

          <div className="hidden min-w-0 md:block">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded border border-sky-800 bg-sky-950/60 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-sky-400">
                Cold Storage SCADA
              </span>
              <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-emerald-300">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                </span>
                Live
              </span>
            </div>
            <h1 className="mt-0.5 truncate text-[13px] font-semibold text-slate-100">
              Pacific Cold Chain Monitoring System
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <LiveClock />

          <nav className="flex items-center gap-1 sm:gap-1.5" aria-label="Primary">
            <NavButton
              icon={LayoutDashboard}
              label="Home"
              onClick={onHome}
              active={!activeModal || activeModal === 'homeImages'}
            />
            {isAdministrator && (
              <>
                <NavButton
                  icon={UsersRound}
                  label="Users"
                  onClick={() => onOpenModal('users')}
                  active={activeModal === 'users'}
                />
                <NavButton
                  icon={SlidersHorizontal}
                  label="Setpoint"
                  onClick={() => onOpenModal('setpoint')}
                  active={activeModal === 'setpoint'}
                />
                <NavButton
                  icon={CalendarClock}
                  label="Defrost settings"
                  onClick={() => onOpenModal('defrostSettings')}
                  active={activeModal === 'defrostSettings'}
                />
                <NavButton
                  icon={ScrollText}
                  label="System logs"
                  onClick={() => onOpenModal('systemLogs')}
                  active={activeModal === 'systemLogs'}
                />
              </>
            )}
            <NavButton icon={LogOut} label="Logout" tone="danger" onClick={onLogout} />
          </nav>
        </div>
      </div>
    </header>
  )
}
