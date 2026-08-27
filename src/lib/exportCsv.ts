/**
 * Minimal CSV export (client-side, no dependencies).
 * Used by the pre-delete "Export member history" affordance.
 */

// UTF-8 BOM via codepoint (avoids invisible literals / escape ambiguity) —
// keeps spreadsheet tools that assume ANSI reading the file as UTF-8.
const UTF8_BOM = String.fromCharCode(0xfeff)

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const s = String(value)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function downloadCsv(filename: string, lines: (string | number | null)[][]): void {
  const body = lines.map((row) => row.map(csvCell).join(',')).join('\r\n')
  const blob = new Blob([UTF8_BOM + body], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
