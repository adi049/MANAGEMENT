import { useState } from 'react'
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { useToast } from '../../context/ToastContext'
import { useAuth } from '../../context/AuthContext'
import { getReportData } from '../../services/reports.service'
import { formatMoney } from '../../lib/memberStatus'
import { PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from '../../lib/constants'
import { downloadExcelXml, downloadSimplePdf } from '../../lib/exportReports'
import type { PaymentMethod, PaymentType } from '../../types'

function stamp() {
  return new Date().toISOString().slice(0, 10)
}

export function ReportsPage() {
  const { business } = useAuth()
  const toast = useToast()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState<'excel' | 'pdf' | null>(null)

  async function load() {
    const result = await getReportData({ from: from || undefined, to: to || undefined })
    if (result.error || !result.data) throw new Error(result.error ?? 'Unable to load report data.')
    return result.data
  }

  async function exportExcel() {
    setBusy('excel')
    try {
      const data = await load()
      const memberMap = new Map(data.members.map((m) => [m.id, m]))
      const membershipMap = new Map(data.memberships.map((m) => [m.id, m]))

      const memberRows = [
        ['Member ID', 'Name', 'Phone', 'Status', 'Memberships', 'Total Fees', 'Total Paid', 'Total Pending', 'Joined'],
        ...data.members.map((m) => {
          const memberships = data.memberships.filter((x) => x.member_id === m.id)
          const fee = memberships.reduce((sum, x) => sum + Number(x.fee_amount), 0)
          const paid = memberships.reduce((sum, membership) => (
            sum + data.payments
              .filter((p) => p.membership_id === membership.id && ['paid', 'partial'].includes(p.payment_status))
              .reduce((inner, p) => inner + Number(p.amount), 0)
          ), 0)
          return [m.member_code, m.name, m.phone, m.status, memberships.length, fee, paid, Math.max(fee - paid, 0), m.created_at]
        }),
      ]
      const expenseRows = [
        ['Date', 'Title', 'Category', 'Amount', 'Payment Method', 'Note'],
        ...data.expenses.map((e) => [e.expense_date, e.title, e.category, Number(e.amount), PAYMENT_METHOD_LABELS[e.payment_method as PaymentMethod] ?? e.payment_method, e.note ?? '']),
      ]
      const paymentRows = [
        ['Member ID', 'Member', 'Phone', 'Plan', 'Amount', 'Payment Date', 'Payment Type', 'Method', 'Status', 'Owner Note'],
        ...data.payments.map((p) => {
          const m = memberMap.get(p.member_id)
          const membership = p.membership_id ? membershipMap.get(p.membership_id) : null
          return [
            m?.member_code ?? '', m?.name ?? '', m?.phone ?? '', membership?.plan?.name ?? '',
            Number(p.amount), p.payment_date,
            PAYMENT_TYPE_LABELS[p.payment_type as PaymentType] ?? p.payment_type,
            PAYMENT_METHOD_LABELS[p.payment_method as PaymentMethod] ?? p.payment_method,
            p.payment_status, p.notes ?? '',
          ]
        }),
      ]
      downloadExcelXml(`luna-management-report-${stamp()}.xls`, [
        { name: 'Members', rows: memberRows },
        { name: 'Payments', rows: paymentRows },
        { name: 'Expenses', rows: expenseRows },
      ])
      toast.success('Excel report exported.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to export Excel.')
    } finally {
      setBusy(null)
    }
  }

  async function exportPdf() {
    setBusy('pdf')
    try {
      const data = await load()
      const totalFees = data.memberships.reduce((sum, m) => sum + Number(m.fee_amount), 0)
      const totalPaid = data.payments.filter((p) => ['paid', 'partial'].includes(p.payment_status)).reduce((sum, p) => sum + Number(p.amount), 0)
      const external = data.payments.filter((p) => p.payment_type === 'external').reduce((sum, p) => sum + Number(p.amount), 0)
      const expenses = data.expenses.reduce((sum, e) => sum + Number(e.amount), 0)

      const lines = [
        `Business: ${business?.name ?? 'LUNA MANAGEMENT'}`,
        `Generated: ${new Date().toLocaleString('en-IN')}`,
        `Payment period: ${from || 'start'} to ${to || 'today'}`,
        '',
        `Members: ${data.members.length}`,
        `Membership fees: ${formatMoney(totalFees)}`,
        `Collected: ${formatMoney(totalPaid)}`,
        `Pending (derived): ${formatMoney(Math.max(totalFees - totalPaid, 0))}`,
        `External payments: ${formatMoney(external)}`,
        `Expenses: ${formatMoney(expenses)}`,
        `Net after expenses (derived): ${formatMoney(totalPaid - expenses)}`,
        '',
        'PAYMENT HISTORY',
        'Date | Member | Amount | Type | Method | Status | Owner Note',
        ...data.payments.map((p) => {
          const member = data.members.find((m) => m.id === p.member_id)
          return `${new Date(p.payment_date).toLocaleDateString('en-IN')} | ${member?.name ?? ''} | ${formatMoney(Number(p.amount))} | ${PAYMENT_TYPE_LABELS[p.payment_type as PaymentType] ?? p.payment_type} | ${PAYMENT_METHOD_LABELS[p.payment_method as PaymentMethod] ?? p.payment_method} | ${p.payment_status} | ${p.notes ?? ''}`
        }),
      ]
      downloadSimplePdf(`luna-management-report-${stamp()}.pdf`, 'LUNA MANAGEMENT — Management Report', lines, 'LUNA MANAGEMENT')
      toast.success('PDF report exported.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to export PDF.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Reports & Export</h2>
        <p className="mt-1 text-sm text-zinc-500">Export members, memberships and payment history as Excel or PDF.</p>
      </div>

      <Card className="p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input type="date" label="Payment from" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" label="Payment to" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button onClick={() => void exportExcel()} disabled={busy !== null}>
            {busy === 'excel' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />}
            Export Excel
          </Button>
          <Button variant="secondary" onClick={() => void exportPdf()} disabled={busy !== null}>
            {busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            Export PDF
          </Button>
        </div>
        <p className="mt-4 text-xs text-zinc-600">Date filters apply to payment history. Member and membership records remain included in the report.</p>
      </Card>
    </div>
  )
}
