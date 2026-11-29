import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, afterEach } from 'vitest'
import SharedView from '../SharedView'
import { ToastProvider } from '../contexts/ToastContext'
import { encodeShare } from '../utils/shareLink'
import type { Gathering } from '../types'

const gathering: Gathering = {
  id: 'g1',
  name: '팀 회식',
  type: 'DINING',
  startDate: 1798675200000,
  endDate: 1798675200000,
  createdAt: 1798675200000,
  participants: [
    { id: 'a', name: '김철수', bankName: '카카오뱅크', accountNumber: '3333-01-1234567' },
    { id: 'b', name: '이영희' },
    { id: 'c', name: '박민수' },
  ],
  rounds: [{ id: 'r1', title: '1차 고깃집', amount: 100000, payerId: 'a', excluded: [] }],
}

const renderView = (token: string, onStart = vi.fn()) =>
  render(<ToastProvider><SharedView token={token} onStart={onStart} /></ToastProvider>)

describe('SharedView', () => {
  it('링크로 연 화면에 모임, 지출, 요약, 송금 가이드, 계좌가 보기 전용으로 표시되어야 함', async () => {
    renderView(await encodeShare(gathering, 1))

    expect(await screen.findByRole('heading', { name: '팀 회식' })).toBeInTheDocument()
    expect(screen.getByText('1차 고깃집')).toBeInTheDocument()
    expect(screen.getByText('+66,666원')).toBeInTheDocument()
    expect(screen.getAllByText('33,333원')).toHaveLength(2)
    expect(screen.getAllByText('카카오뱅크 3333-01-1234567')).toHaveLength(2)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('"나도 정산 만들기"를 누르면 onStart가 호출되어야 함', async () => {
    const onStart = vi.fn()
    renderView(await encodeShare(gathering, 1), onStart)

    await userEvent.click(await screen.findByRole('button', { name: '나도 정산 만들기' }))

    expect(onStart).toHaveBeenCalledTimes(1)
  })

  it('형식이 깨진 링크는 안내 문구와 첫 화면으로 가는 버튼을 보여줘야 함', async () => {
    renderView('c1.broken-link')

    expect(await screen.findByText('링크를 열 수 없습니다')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '나도 정산 만들기' })).toBeInTheDocument()
  })

  it('절반만 부담하는 사람이 있으면 지출 내역에 표시하고 금액에 반영해야 함', async () => {
    const weighted: Gathering = {
      ...gathering,
      rounds: [{ id: 'r1', title: '2차 맥주', amount: 30000, payerId: 'a', excluded: [], weights: { c: 0.5 } }],
    }
    renderView(await encodeShare(weighted, 1))

    expect(await screen.findByText(/절반 박민수/)).toBeInTheDocument()
    expect(screen.getByText('12,000원')).toBeInTheDocument()
    expect(screen.getByText('6,000원')).toBeInTheDocument()
  })

  describe('브라우저 제약', () => {
    afterEach(() => vi.unstubAllGlobals())

    it('계좌 복사가 실패하면 성공 알림 대신 실패 알림을 보여줘야 함', async () => {
      const token = await encodeShare(gathering, 1)
      const user = userEvent.setup()
      vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
      renderView(token)

      await user.click((await screen.findAllByRole('button', { name: /카카오뱅크/ }))[0])

      expect(await screen.findByText(/복사하지 못했습니다/)).toBeInTheDocument()
      expect(screen.queryByText('계좌 정보를 복사했습니다.')).not.toBeInTheDocument()
    })

    it('압축 해제를 지원하지 않는 브라우저에서는 브라우저 안내를 보여줘야 함', async () => {
      const token = await encodeShare(gathering, 1)
      vi.stubGlobal('DecompressionStream', undefined)
      renderView(token)

      expect(await screen.findByText(/이 브라우저에서는 링크를 열 수 없습니다/)).toBeInTheDocument()
    })
  })
})
