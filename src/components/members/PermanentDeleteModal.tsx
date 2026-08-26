import { useEffect, useState } from 'react'
import { AlertTriangle, Download } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { useToast } from '../../context/ToastContext'
import * as membersService from '../../services/members.service'
import * as retentionService from '../../services/retention.service'
import { removeMemberPhotoStrict } from '../../services/photos.service'
import { formatDate, formatTimestamp, todayISO } from '../../lib/dates'
import { downloadCsv } from '../../lib/exportCsv'

/**
 * Permanent member deletion — the strongest confirmation in the app.
 * Requires typing DELETE exactly; offers an optional CSV export first
 * (member info + membership history + payment history; government ID is
 * deliberately excluded). The backend RPC re-gates archived+retention+owner;
 * the photo object is cleaned best-effort AFTER the row is deleted and any
 * storage failure is surfaced to the owner, never hidden.
 */
export function PermanentDeleteModal({
  open,
  onClose,
  member,
  onDeleted,
}: {
  open: boolean
  onClose: () => void
  member: { id: string; name: string; member_code: string }
  onDeleted: () => void
}) {
  const toast = useToast()
  const [typed, setTyped] = useState('')
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTyped('')
      setExporting(false)
      setDeleting(false)
      setError(null)
    }
  }, [open])

  async function exportHistory() {
    setExporting(true)
    setError(null)
    const result = await membersService.getMemberProfile(member.id)
    setExporting(false)
    if (result.error || !result.data) {
      setError(result.error ?? 'Unable to export right now.')
      return
    }
    const { member: m, memberships, payments } = result.data
    const lines: (string | number | null)[][] = [
      ['# Member'],
      ['Member ID', m.id],
      ['Member code', m.member_code],
      ['Name', m.name],
      ['Phone', m.phone],
      ['Address', m.address ?? ''],
      ['Status', m.status],
      ['Member since', formatTimestamp(m.created_at)],
      [],
      ['# Membership history'],
      ['Plan', 'Start', 'End', 'Duration (months)', 'Fee', 'Status'],
      ...memberships.map((ms) => [
        ms.plan_name ?? '—',
        formatDate(ms.start_date),
        formatDate(ms.end_date),
        ms.duration_months,
        Number(ms.fee_amount),
        ms.status,
      ]),
      [],
      ['# Payment history'],
      ['Date', 'Amount', 'Method', 'Status', 'Notes'],
      ...payments.map((p) => [
        formatTimestamp(p.payment_date),
        Number(p.amount),
        p.payment_method,
        p.payment_status,
        p.notes ?? '',
      ]),
    ]
    downloadCsv(`${m.member_code}-history-${todayISO()}.csv`, lines)
    toast.success('Member history exported.')
  }

  async function doDelete() {
    if (typed !== 'DELETE' || deleting) return
    setDeleting(true)
    setError(null)
    const result = await retentionService.deleteMemberPermanently(member.id)
    if (result.error || !result.data?.success) {
      setDeleting(false)
      setError(result.error ?? 'Deletion failed.')
      return
    }
    // Storage cleanup AFTER deletion; failures are reported, never hidden.
    if (result.data.photo_path) {
      const cleaned = await removeMemberPhotoStrict(result.data.photo_path)
      if (!cleaned) {
        toast.error(
          'Member deleted, but their photo file could not be removed — clear it from Storage when convenient.',
        )
      }
    }
    setDeleting(false)
    toast.success('Member permanently deleted.')
    onClose()
    onDeleted()
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!deleting) onClose()
      }}
      title="Permanently delete member"
      description="Irreversible action"
      width="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => void doDelete()}
            disabled={typed !== 'DELETE'}
            loading={deleting}
            loadingText="Deleting…"
          >
            Permanently delete
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-3 rounded-xl border border-rose-500/20 bg-rose-500/[0.06] p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" aria-hidden />
          <p className="text-[13px] leading-relaxed text-rose-200/90">
            This permanently deletes{' '}
            <span className="font-semibold text-rose-100">
              {member.name} ({member.member_code})
            </span>{' '}
            and their membership, payment, and notification history. This cannot be undone.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-ink-850/70 px-4 py-3">
          <div>
            <p className="text-[13px] font-medium text-zinc-200">Export member history first</p>
            <p className="mt-0.5 text-[11.5px] text-zinc-500">
              CSV with member, membership and payment records — government ID excluded.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void exportHistory()}
            loading={exporting}
            loadingText="Preparing…"
            disabled={deleting}
          >
            <Download className="h-4 w-4" aria-hidden />
            Export CSV
          </Button>
        </div>

        <Input
          label='Type DELETE to confirm'
          placeholder="DELETE"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          disabled={deleting}
          error={typed.length > 0 && typed !== 'DELETE' ? 'Must match DELETE exactly.' : undefined}
        />

        {error && (
          <p role="alert" className="text-[13px] text-rose-400">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
