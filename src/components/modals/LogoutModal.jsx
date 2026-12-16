import { LogOut, ShieldAlert } from 'lucide-react'
import Modal from '../Modal'

export default function LogoutModal({ open, onClose, onConfirm }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={LogOut}
      title="Sign out"
      subtitle="End the current monitoring session"
      size="max-w-md"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-scada-border bg-scada-card px-3 py-1.5 text-[11px] font-medium text-slate-300 transition hover:bg-scada-border hover:text-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-red-500"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      }
    >
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3.5 py-3">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div>
          <p className="text-[11px] font-semibold text-slate-200">
            Sign out of the monitoring console?
          </p>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
            Live telemetry will keep recording on the gateway, but alarms and dashboards will not
            be visible until you sign back in.
          </p>
        </div>
      </div>
    </Modal>
  )
}
