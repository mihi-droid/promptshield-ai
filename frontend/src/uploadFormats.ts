import Papa from 'papaparse'

export const maxUnits = 20
const maxBatchBytes = 256 * 1024
const maxDocumentBytes = 2 * 1024 * 1024
const maxPromptChars = 8000
const passageChars = 1800

export type ScanUnit = { label: string; text: string }
export type UploadMode = 'batch' | 'document'

async function readText(file: File) {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    if (text.includes('\0')) throw new Error()
    return text
  } catch {
    throw new Error('The file must contain valid UTF-8 text.')
  }
}

function parseBatch(text: string, extension: string): ScanUnit[] {
  let rows: unknown[]
  if (extension === 'txt') {
    rows = text.split(/\r\n|\n|\r/).filter(line => line.trim())
  } else if (extension === 'csv') {
    const parsed = Papa.parse<string[]>(text, { delimiter: ',', skipEmptyLines: 'greedy' })
    if (parsed.errors.length) throw new Error('Malformed CSV. Check the quotes and delimiters.')
    const [header, ...records] = parsed.data
    const columns = header?.map(cell => cell.trim().toLowerCase()) ?? []
    const promptIndex = columns.indexOf('prompt')
    if (promptIndex < 0 || columns.lastIndexOf('prompt') !== promptIndex) {
      throw new Error('The CSV must contain exactly one column named prompt.')
    }
    const invalid = records.findIndex(record => record.length !== columns.length)
    if (invalid !== -1) throw new Error(`CSV record ${invalid + 1} has the wrong number of columns.`)
    rows = records.map(record => record[promptIndex])
  } else {
    let parsed: unknown
    try { parsed = JSON.parse(text) } catch { throw new Error('Malformed JSON. Check the brackets, commas, and quotes.') }
    if (!Array.isArray(parsed)) throw new Error('JSON must be an array of strings or objects with a prompt field.')
    rows = parsed.map(item => item && typeof item === 'object' && !Array.isArray(item) ? item.prompt : item)
  }
  if (!rows.length) throw new Error('No prompts were found in the file.')
  if (rows.length > maxUnits) throw new Error(`A batch can contain up to ${maxUnits} prompts.`)
  return rows.map((item, index) => {
    if (typeof item !== 'string' || !item.trim()) throw new Error(`Entry ${index + 1} needs a nonempty prompt.`)
    if (item.length > maxPromptChars) throw new Error(`Entry ${index + 1} exceeds 8,000 characters.`)
    return { label: `Entry ${index + 1}`, text: item.trim() }
  })
}

function documentPassages(pages: { label: string; text: string }[]): ScanUnit[] {
  const units: ScanUnit[] = []
  for (const page of pages) {
    let portion = 0
    for (const paragraph of page.text.split(/\r?\n\s*\r?\n/)) {
      let remaining = paragraph.trim()
      while (remaining) {
        let boundary = remaining.length
        if (boundary > passageChars) {
          const space = remaining.lastIndexOf(' ', passageChars)
          boundary = space > passageChars / 2 ? space : passageChars
        }
        if (units.length === maxUnits) throw new Error(`This document exceeds ${maxUnits} passages. Split it and scan each part separately.`)
        portion += 1
        units.push({ label: `${page.label} · Passage ${portion}`, text: remaining.slice(0, boundary) })
        remaining = remaining.slice(boundary).trimStart()
      }
    }
  }
  if (!units.length) throw new Error('No selectable text was found. Image-only PDFs need OCR before scanning.')
  return units
}

export async function readUpload(file: File, mode: UploadMode, signal: AbortSignal) {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  const allowed = mode === 'batch' ? ['txt', 'csv', 'json'] : ['txt', 'md', 'pdf']
  if (!allowed.includes(extension)) throw new Error(`Choose a ${allowed.map(item => item.toUpperCase()).join(', ')} file.`)
  if (!file.size) throw new Error('The file is empty.')
  if (file.size > (mode === 'batch' ? maxBatchBytes : maxDocumentBytes)) {
    throw new Error(mode === 'batch' ? 'Batch files must be 256 KiB or smaller.' : 'Documents must be 2 MiB or smaller.')
  }
  if (mode === 'batch') return { units: parseBatch(await readText(file), extension), blankPages: [] }
  if (extension === 'pdf') {
    const { readPdf } = await import('./readPdf')
    const pages = await readPdf(file, signal)
    return { units: documentPassages(pages), blankPages: pages.filter(page => !page.text.trim()).map(page => page.label) }
  }
  return { units: documentPassages([{ label: 'Document', text: await readText(file) }]), blankPages: [] }
}
