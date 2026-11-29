import { describe, it, expect } from 'vitest'
import { generateKakaoMessage } from '../services/messageService'
import type { Participant, SettlementRound } from '../types'

describe('카카오톡 메시지', () => {
  it('절반만 부담하는 사람을 지출 내역에 표시해야 함', () => {
    const participants: Participant[] = [
      { id: '1', name: '철수' },
      { id: '2', name: '영희' },
    ]
    const rounds: SettlementRound[] = [
      { id: 'r1', title: '2차 맥주', amount: 30000, payerId: '1', excluded: [], weights: { '2': 0.5 } },
      { id: 'r2', title: '택시', amount: 10000, payerId: '1', excluded: [] },
    ]

    const message = generateKakaoMessage('팀 회식', participants, rounds, [])

    expect(message).toContain('절반만 부담: 영희')
    expect(message.match(/절반만 부담/g)).toHaveLength(1)
  })
})
