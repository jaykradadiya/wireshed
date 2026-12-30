import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'

type Listener = (message: unknown, sender: unknown, respond: (r: unknown) => void) => boolean

// Runs the real extension worker with a stand-in for the Chrome API.
function loadWorker(fetchMock: unknown): Listener {
  let listener: Listener | undefined
  const anything: unknown = new Proxy(() => undefined, {
    get: (_t, key) => (key === 'then' ? undefined : anything),
    apply: () => undefined,
  })
  const chrome = {
    runtime: { onMessage: { addListener: (fn: Listener) => (listener = fn) }, onInstalled: anything, onStartup: anything },
    storage: anything,
    action: anything,
  }
  runInNewContext(readFileSync(new URL('../../../extension/background.js', import.meta.url), 'utf8'), {
    chrome, fetch: fetchMock, console: { info() {}, warn() {}, error() {} },
    Headers, URL, AbortController, performance, atob, setTimeout, clearTimeout,
  })
  return listener!
}

it.each([
  ['original bytes for a body that is not text', { raw_body: 'a\ufffd\ufffd', raw_body_base64: 'YQD/' }, [0x61, 0x00, 0xff]],
  ['text for a normal body', { raw_body: '{"a":1}' }, '{"a":1}'],
])('extension forwards %s', async (_name, body, want) => {
  const fetchMock = vi.fn().mockResolvedValue({ status: 200, text: async () => 'ok', headers: { forEach() {} } })
  const respond = vi.fn()
  loadWorker(fetchMock)({ action: 'forward', payload: { url: 'http://localhost:3000', method: 'POST', event_id: 'e', ...body } }, {}, respond)
  await vi.waitFor(() => expect(respond).toHaveBeenCalled())
  const sent = fetchMock.mock.calls[0]![1].body
  expect(typeof sent === 'string' ? sent : Array.from(sent as Uint8Array)).toEqual(want)
  expect(respond.mock.calls[0]![0]).toMatchObject({ status_code: 200, error: '' })
})
