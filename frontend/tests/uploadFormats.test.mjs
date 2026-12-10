import assert from 'node:assert/strict'
import test from 'node:test'
import { readUpload } from '../src/uploadFormats.ts'

function read(name, contents, mode = 'batch') {
  return readUpload(new File([contents], name), mode, new AbortController().signal)
}

test('batch uploads support plain lines, quoted CSV fields, and JSON entries', async () => {
  const samples = [
    ['notes.txt', 'First note\r\n\r\nSecond note', ['First note', 'Second note']],
    ['notes.csv', 'type,prompt\nexample,"Comma, inside quotes"', ['Comma, inside quotes']],
    ['notes.json', '["First note", {"prompt":"Second note"}]', ['First note', 'Second note']],
  ]
  for (const [name, contents, expected] of samples) {
    const { units } = await read(name, contents)
    assert.deepEqual(units.map(unit => unit.text), expected)
  }
})

test('batch validation rejects malformed, empty, and oversized uploads', async () => {
  await assert.rejects(read('bad.csv', 'prompt\n"unterminated'), /Malformed CSV/)
  await assert.rejects(read('bad.csv', 'prompt,group\nhello'), /wrong number of columns/)
  await assert.rejects(read('bad.json', '[invalid'), /Malformed JSON/)
  await assert.rejects(read('bad.json', '[{"prompt":false}]'), /nonempty prompt/)
  await assert.rejects(read('bad.txt', ''), /empty/)
  await assert.rejects(read('bad.txt', new Uint8Array([0xff])), /UTF-8/)
  await assert.rejects(read('large.txt', 'x'.repeat(256 * 1024 + 1)), /256 KiB/)
  await assert.rejects(read('long.json', JSON.stringify(['x'.repeat(8001)])), /8,000 characters/)
  await assert.rejects(read('many.txt', 'hello\n'.repeat(21)), /20 prompts/)
})

test('text documents are divided into bounded passages', async () => {
  const { units } = await read('notes.md', 'First paragraph\n\nSecond paragraph', 'document')
  assert.deepEqual(units.map(unit => unit.text), ['First paragraph', 'Second paragraph'])
  await assert.rejects(read('many.txt', 'paragraph\n\n'.repeat(21), 'document'), /20 passages/)
  await assert.rejects(read('large.md', 'x'.repeat(2 * 1024 * 1024 + 1), 'document'), /2 MiB/)
})
