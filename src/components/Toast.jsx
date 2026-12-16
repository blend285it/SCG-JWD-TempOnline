import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'

const VARIANTS = {
  success: {
    icon: CheckCircle2,
    iconClass: 'text-emerald-400',
    borderClass: 'border-emerald-500/25',
  },
  warning: {
    icon: TriangleAlert,
    iconClass: 'text-amber-400',
    borderClass: 'border-amber-500/25',
  },
  info: {
    icon: Info,
    iconClass: 'text-sky-400',
    borderClass: 'border-sky-500/25',
  },
}

export default function Toast({ toast, onClose }) {
  if (!toast) return null
  const variant = VARIANTS[toast.type] ?? VARIANTS.success
  const Icon = variant.icon

  return (
    <div className="fixed bottom-4 right-4 z-[70] w-[calc(100%-2rem)] max-w-sm animate-toast-in">
      <div
        role="status"
        aria-live="polite"
        className={`flex items-start gap-3 rounded-xl border ${variant.borderClass} bg-scada-sidebar/95 px-3.5 py-3 shadow-2xl backdrop-blur-xl`}
      >
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${variant.iconClass}`} />
        <p className="flex-1 text-[11px] leading-relaxed text-slate-200">{toast.message}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="rounded-md p-0.5 text-slate-500 transition hover:bg-scada-border hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
