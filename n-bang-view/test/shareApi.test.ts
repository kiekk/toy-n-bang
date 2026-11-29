import { describe, it, expect, vi, afterEach } from 'vitest'
import { createSnapshot, fetchSnapshot, setPaid } from '../utils/shareApi'

const json = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response

describe('공유 서버 API', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('정산 내용을 저장하면 서버가 준 코드를 돌려줘야 함', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { code: 'abc123XYZ0', payload: 'c1.x', paidKeys: [] }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await createSnapshot('c1.x')).toBe('abc123XYZ0')
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/api\/shared\/snapshots$/)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ payload: 'c1.x' })
  })

  it('서버 오류나 연결 실패 시 저장 결과는 null이어야 함', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(500, {})))
    expect(await createSnapshot('c1.x')).toBeNull()

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')))
    expect(await createSnapshot('c1.x')).toBeNull()
  })

  it('코드로 조회하면 정산 내용과 송금 표시를 돌려줘야 함', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(200, { code: 'abc', payload: 'c1.x', paidKeys: ['1-0'] })))

    expect(await fetchSnapshot('abc')).toEqual({ payload: 'c1.x', paidKeys: ['1-0'] })
  })

  it('없는 코드와 서버 문제를 구분해야 함', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(404, {})))
    expect(await fetchSnapshot('nope')).toBe('not_found')

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(503, {})))
    expect(await fetchSnapshot('abc')).toBe('unavailable')

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')))
    expect(await fetchSnapshot('abc')).toBe('unavailable')
  })

  it('송금 표시를 바꾸면 최신 목록을 돌려주고, 실패하면 null이어야 함', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, { paidKeys: ['2-0'] }))
    vi.stubGlobal('fetch', fetchMock)

    expect(await setPaid('abc', '2-0', true)).toEqual(['2-0'])
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/api\/shared\/snapshots\/abc\/payments\/2-0$/)
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body)).toEqual({ paid: true })

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(429, {})))
    expect(await setPaid('abc', '2-0', true)).toBeNull()
  })
})
