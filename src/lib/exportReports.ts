export type ExportCell = string | number | null | undefined

function downloadBlob(filename: string, content: BlobPart, type: string) {
  const blob = new Blob([content], { type })

  // Keep the object URL alive until the browser has started the download.
  // Revoking it synchronously can silently cancel downloads in Chromium.
  const nav = navigator as Navigator & { msSaveOrOpenBlob?: (blob: Blob, defaultName?: string) => boolean }
  if (nav.msSaveOrOpenBlob) {
    nav.msSaveOrOpenBlob(blob, filename)
    return
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function downloadExcelXml(filename: string, sheets: Array<{ name: string; rows: ExportCell[][] }>) {
  const workbook = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#E5E7EB" ss:Pattern="Solid"/></Style>
 </Styles>
 ${sheets.map(sheet => `<Worksheet ss:Name="${xmlEscape(sheet.name.slice(0,31))}"><Table>${
   sheet.rows.map((row, r) => `<Row>${row.map(cell => {
     const value = cell == null ? '' : String(cell)
     const numeric = typeof cell === 'number' && Number.isFinite(cell)
     return `<Cell${r === 0 ? ' ss:StyleID="Header"' : ''}><Data ss:Type="${numeric ? 'Number' : 'String'}">${xmlEscape(value)}</Data></Cell>`
   }).join('')}</Row>`).join('')
 } </Table></Worksheet>`).join('')}
</Workbook>`
  downloadBlob(filename, workbook, 'application/vnd.ms-excel;charset=utf-8')
}

function pdfEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, '?')
}

function wrap(text: string, max = 92): string[] {
  const words = String(text).split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    if ((current + ' ' + word).trim().length > max && current) {
      lines.push(current)
      current = word
    } else {
      current = (current ? current + ' ' : '') + word
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

export function downloadSimplePdf(filename: string, title: string, lines: string[], watermark = 'LUNA MANAGEMENT') {
  const pageHeight = 842
  const pageWidth = 595
  const margin = 42
  const lineHeight = 12
  const usable = pageHeight - margin * 2 - 36
  const perPage = Math.max(1, Math.floor(usable / lineHeight))
  const expanded = lines.flatMap((line) => wrap(line))
  const pages: string[][] = []
  for (let i = 0; i < expanded.length; i += perPage) pages.push(expanded.slice(i, i + perPage))
  if (!pages.length) pages.push([])

  const objects: string[] = []
  const pageIds: number[] = []
  const contentIds: number[] = []
  const regularFontId = 3
  const boldFontId = 4

  objects.push('<< /Type /Catalog /Pages 2 0 R >>')
  objects.push('<< /Type /Pages /Kids [] /Count 0 >>')
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')

  pages.forEach((pageLines, pageIndex) => {
    const commands: string[] = []
    commands.push('q')
    // Soft diagonal watermark. It is intentionally visible but does not interfere with report text.
    commands.push('0.93 0.93 0.93 rg')
    commands.push('0.35 w')
    commands.push(`BT /F2 34 Tf 0.707 0.707 -0.707 0.707 90 280 Tm (${pdfEscape(watermark)}) Tj ET`)
    commands.push('Q')
    commands.push('BT')
    commands.push('/F2 16 Tf')
    commands.push(`${margin} ${pageHeight - margin} Td`)
    commands.push(`(${pdfEscape(title)}) Tj`)
    commands.push('/F1 9 Tf')
    commands.push('0 -18 Td')
    pageLines.forEach((line, index) => {
      if (index === 0) commands.push(`(${pdfEscape(line)}) Tj 0 -12 Td`)
      else commands.push(`(${pdfEscape(line)}) Tj 0 -12 Td`)
    })
    commands.push('ET')
    commands.push('BT')
    commands.push('/F1 8 Tf')
    commands.push(`(${pdfEscape(`LUNA MANAGEMENT · Page ${pageIndex + 1} of ${pages.length}`)}) Tj`)
    commands.push('ET')

    const stream = commands.join('\n')
    const streamObject = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
    contentIds.push(objects.length + 1)
    objects.push(streamObject)
    pageIds.push(objects.length + 1)
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentIds[contentIds.length - 1]} 0 R >>`)
  })

  const kids = pageIds.map((id) => `${id} 0 R`).join(' ')
  objects[1] = `<< /Type /Pages /Kids [${kids}] /Count ${pageIds.length} >>`

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((obj, i) => {
    offsets.push(pdf.length)
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`
  })
  const xref = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i < offsets.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  downloadBlob(filename, pdf, 'application/pdf;charset=us-ascii')
}

export function downloadPaymentReceiptPdf(input: {
  filename: string
  businessName: string
  memberName: string
  memberCode: string
  amount: number
  paymentDate: string
  paymentMethod: string
  paymentType: string
  status: string
  note?: string | null
}) {
  const lines = [
    `Member: ${input.memberName}`,
    `Member ID: ${input.memberCode}`,
    `Payment date: ${new Date(input.paymentDate).toLocaleDateString('en-IN')}`,
    `Payment type: ${input.paymentType}`,
    `Payment method: ${input.paymentMethod}`,
    `Status: ${input.status}`,
    `Amount paid: ₹${input.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`,
    ...(input.note ? ['', `Note: ${input.note}`] : []),
    '',
    'This receipt is generated by LUNA MANAGEMENT.',
  ]
  downloadSimplePdf(input.filename, `${input.businessName} — Payment Receipt`, lines, 'LUNA MANAGEMENT')
}
