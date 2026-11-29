import { describe, it, expect, vi, afterEach } from 'vitest'
import { encodeShare, decodeShare, buildShareUrl, buildShortUrl, readShareCode, readShareToken, shareUrl } from '../utils/shareLink'
import type { Gathering } from '../types'

const makeGathering = (participantCount: number, roundCount: number): Gathering => {
  const participants = Array.from({ length: participantCount }, (_, i) => ({
    id: `id-${i}`,
    name: `참여자${i + 1}`,
    bankName: i % 2 === 0 ? '카카오뱅크' : undefined,
    accountNumber: i % 2 === 0 ? `3333-0${i}-1234567` : undefined,
  }))
  const rounds = Array.from({ length: roundCount }, (_, i) => ({
    id: `round-${i}`,
    title: `${i + 1}차 고깃집 회식`,
    amount: 123400 + i * 1000,
    payerId: participants[i % participantCount].id,
    excluded: i % 3 === 0 ? [{ participantId: participants[(i + 1) % participantCount].id, reason: '미참여' }] : [],
  }))
  return {
    id: 'g1',
    name: '2026 송년회',
    type: 'DINING',
    startDate: 1798675200000,
    endDate: 1798761600000,
    createdAt: 1798675200000,
    participants,
    rounds,
  }
}

describe('공유 링크', () => {
  it('인코딩한 모임을 디코딩하면 같은 내용이 나와야 함', async () => {
    const gathering = makeGathering(4, 3)

    const token = await encodeShare(gathering, 100)
    const decoded = await decodeShare(token)

    expect(decoded).not.toBeNull()
    expect(decoded!.roundingUnit).toBe(100)
    const g = decoded!.gathering
    expect(g.name).toBe('2026 송년회')
    expect(g.type).toBe('DINING')
    expect(g.startDate).toBe(gathering.startDate)
    expect(g.endDate).toBe(gathering.endDate)
    expect(g.participants.map(p => [p.name, p.bankName, p.accountNumber])).toEqual(
      gathering.participants.map(p => [p.name, p.bankName, p.accountNumber])
    )
    expect(g.rounds.map(r => [r.title, r.amount])).toEqual(gathering.rounds.map(r => [r.title, r.amount]))
    // 결제자·제외 인원은 이름으로 대조 (id는 새로 부여됨)
    const nameOf = (src: Gathering, id: string) => src.participants.find(p => p.id === id)!.name
    g.rounds.forEach((r, i) => {
      expect(nameOf(g, r.payerId)).toBe(nameOf(gathering, gathering.rounds[i].payerId))
      expect(r.excluded.map(e => nameOf(g, e.participantId))).toEqual(
        gathering.rounds[i].excluded.map(e => nameOf(gathering, e.participantId))
      )
    })
  })

  it('참여자 10명, 지출 15건인 모임의 링크가 2,000자 이하여야 함', async () => {
    const token = await encodeShare(makeGathering(10, 15), 1)
    const url = buildShareUrl('https://www.n-bang.kr', token)

    expect(url.startsWith('https://www.n-bang.kr/#s=')).toBe(true)
    expect(url.length).toBeLessThanOrEqual(2000)
  })

  it('주소의 # 뒷부분에서 공유 토큰을 읽어야 함', () => {
    expect(readShareToken('#s=c1.abc')).toBe('c1.abc')
    expect(readShareToken('')).toBeNull()
    expect(readShareToken('#other')).toBeNull()
  })

  it('형식이 깨진 링크는 null을 돌려줘야 함', async () => {
    const valid = await encodeShare(makeGathering(3, 2), 1)
    const toToken = (obj: unknown) =>
      'u1.' + btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    expect(await decodeShare('')).toBeNull()
    expect(await decodeShare('garbage')).toBeNull()
    expect(await decodeShare('c1.@@@@')).toBeNull()
    expect(await decodeShare('z9.' + valid.slice(3))).toBeNull()
    expect(await decodeShare(valid.slice(0, valid.length - 10))).toBeNull()
    expect(await decodeShare(toToken({ hello: 'world' }))).toBeNull()
    // 결제자 번호가 참여자 범위를 벗어난 경우
    expect(await decodeShare(toToken({ v: 1, n: 'x', t: 'OTHER', s: 0, e: 0, u: 1, p: [['a']], r: [['1차', 1000, 5, []]] }))).toBeNull()
  })
})

describe('공유 링크의 부담 비율', () => {
  it('절반 부담 설정이 링크를 거쳐도 유지되어야 함', async () => {
    const gathering = makeGathering(3, 1)
    gathering.rounds[0].excluded = []
    gathering.rounds[0].weights = { 'id-2': 0.5 }

    const decoded = await decodeShare(await encodeShare(gathering, 1))

    expect(decoded!.gathering.rounds[0].weights).toEqual({ p2: 0.5 })
  })

  it('비율이 없는 지출은 weights 없이 복원되어야 함', async () => {
    const decoded = await decodeShare(await encodeShare(makeGathering(3, 1), 1))

    expect(decoded!.gathering.rounds[0].weights).toBeUndefined()
  })
})

describe('짧은 주소', () => {
  it('코드로 만든 주소에서 코드를 다시 읽을 수 있어야 함', () => {
    const url = new URL(buildShortUrl('https://www.n-bang.kr', 'abc123XYZ0'))

    expect(url.pathname).toBe('/s/abc123XYZ0')
    expect(readShareCode(url.pathname)).toBe('abc123XYZ0')
    expect(readShareCode('/s/abc123XYZ0/')).toBe('abc123XYZ0')
  })

  it('짧은 주소가 아닌 경로에서는 null이어야 함', () => {
    expect(readShareCode('/')).toBeNull()
    expect(readShareCode('/s/')).toBeNull()
    expect(readShareCode('/other')).toBeNull()
  })
})

describe('링크 공유 동작', () => {
  const url = 'https://www.n-bang.kr/#s=c1.abc'
  const stubNavigator = (share: unknown, writeText: unknown) =>
    vi.stubGlobal('navigator', { share, clipboard: { writeText } })

  afterEach(() => vi.unstubAllGlobals())

  it('공유 창을 띄울 수 있으면 공유 창을 호출해야 함', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const writeText = vi.fn()
    stubNavigator(share, writeText)

    expect(await shareUrl('제목', url)).toBe('shared')
    expect(share).toHaveBeenCalledWith({ title: '제목', url })
    expect(writeText).not.toHaveBeenCalled()
  })

  it('공유 창이 없으면 주소를 복사해야 함', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubNavigator(undefined, writeText)

    expect(await shareUrl('제목', url)).toBe('copied')
    expect(writeText).toHaveBeenCalledWith(url)
  })

  it('사용자가 공유 창을 닫으면 복사하지 않고 끝나야 함', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('cancel', 'AbortError'))
    const writeText = vi.fn()
    stubNavigator(share, writeText)

    expect(await shareUrl('제목', url)).toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
  })

  it('공유 창이 실패하면 주소 복사로 넘어가야 함', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'))
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubNavigator(share, writeText)

    expect(await shareUrl('제목', url)).toBe('copied')
    expect(writeText).toHaveBeenCalledWith(url)
  })

  it('공유와 복사가 모두 실패하면 실패를 알려야 함', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'))
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    stubNavigator(share, writeText)

    expect(await shareUrl('제목', url)).toBe('failed')
  })
})
