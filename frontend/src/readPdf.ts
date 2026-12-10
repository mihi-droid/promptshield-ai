import { getDocument, GlobalWorkerOptions, PasswordException } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export async function readPdf(file: File, signal: AbortSignal) {
  const data = new Uint8Array(await file.arrayBuffer())
  if (new TextDecoder().decode(data.subarray(0, 5)) !== '%PDF-') throw new Error('This file is not a valid PDF.')
  signal.throwIfAborted()
  const task = getDocument({ data, useWasm: false, enableXfa: false, stopAtErrors: true })
  const cancel = () => { void task.destroy().catch(() => {}) }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const pdf = await task.promise
    if (pdf.numPages > 12) throw new Error('PDFs can contain up to 12 pages.')
    const pages: { label: string; text: string }[] = []
    let total = 0
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      signal.throwIfAborted()
      const page = await pdf.getPage(pageNumber)
      const stream = page.streamTextContent().getReader()
      let text = ''
      try {
        for (;;) {
          const { done, value } = await stream.read()
          if (done) break
          for (const item of value.items) {
            if (!('str' in item)) continue
            total += item.str.length + 1
            if (total > 36000) throw new Error('This PDF exceeds the extracted text limit. Split it into smaller files.')
            text += item.str + (item.hasEOL ? '\n' : ' ')
          }
        }
      } finally {
        await stream.cancel().catch(() => {})
      }
      pages.push({ label: `Page ${pageNumber}`, text })
    }
    return pages
  } catch (error) {
    signal.throwIfAborted()
    if (error instanceof PasswordException) throw new Error('Password-protected PDFs are not supported.')
    if (error instanceof Error && (error.message.startsWith('PDFs can') || error.message.startsWith('This PDF exceeds'))) throw error
    throw new Error('Could not extract text from this PDF. Check that it opens correctly and has selectable text.')
  } finally {
    signal.removeEventListener('abort', cancel)
    await task.destroy().catch(() => {})
  }
}
