import { describe, it, expect } from 'vitest'
import { calculateBalances, resolveDebts } from '../utils/calculator'
import type { Participant, SettlementRound } from '../types'

describe('calculateBalances', () => {
  it('참여자별 지불/부담 금액을 계산해야 함', () => {
    const participants: Participant[] = [
      { id: '1', name: '철수' },
      { id: '2', name: '영희' },
      { id: '3', name: '민수' },
    ]

    const rounds: SettlementRound[] = [
      { id: 'r1', title: '1차', amount: 30000, payerId: '1', excluded: [] },
    ]

    const balances = calculateBalances(participants, rounds)

    // 철수가 30000원 지불, 모두 10000원씩 부담
    expect(balances).toHaveLength(3)

    const 철수 = balances.find(b => b.name === '철수')!
    expect(철수.totalPaid).toBe(30000)
    expect(철수.totalOwed).toBe(10000)
    expect(철수.netBalance).toBe(20000) // 받아야 할 돈

    const 영희 = balances.find(b => b.name === '영희')!
    expect(영희.totalPaid).toBe(0)
    expect(영희.totalOwed).toBe(10000)
    expect(영희.netBalance).toBe(-10000) // 줘야 할 돈
  })

  it('제외된 참여자는 부담금에서 제외해야 함', () => {
    const participants: Participant[] = [
      { id: '1', name: '철수' },
      { id: '2', name: '영희' },
      { id: '3', name: '민수' },
    ]

    const rounds: SettlementRound[] = [
      {
        id: 'r1',
        title: '1차',
        amount: 20000,
        payerId: '1',
        excluded: [{ participantId: '3', reason: '미참여' }]
      },
    ]

    const balances = calculateBalances(participants, rounds)

    // 철수가 20000원 지불, 철수&영희만 10000원씩 부담
    const 철수 = balances.find(b => b.name === '철수')!
    expect(철수.totalOwed).toBe(10000)
    expect(철수.netBalance).toBe(10000)

    const 영희 = balances.find(b => b.name === '영희')!
    expect(영희.totalOwed).toBe(10000)
    expect(영희.netBalance).toBe(-10000)

    const 민수 = balances.find(b => b.name === '민수')!
    expect(민수.totalOwed).toBe(0)
    expect(민수.netBalance).toBe(0)
  })
})

describe('resolveDebts', () => {
  it('송금 내역을 계산해야 함', () => {
    const participants: Participant[] = [
      { id: '1', name: '철수' },
      { id: '2', name: '영희' },
      { id: '3', name: '민수' },
    ]

    const rounds: SettlementRound[] = [
      { id: 'r1', title: '1차', amount: 30000, payerId: '1', excluded: [] },
    ]

    const balances = calculateBalances(participants, rounds)
    const debts = resolveDebts(balances)

    console.log('Balances:', balances)
    console.log('Debts:', debts)

    // 영희와 민수가 철수에게 각각 10000원 보내야 함
    expect(debts).toHaveLength(2)

    const 영희송금 = debts.find(d => d.from === '영희')
    expect(영희송금).toBeDefined()
    expect(영희송금!.to).toBe('철수')
    expect(영희송금!.amount).toBe(10000)

    const 민수송금 = debts.find(d => d.from === '민수')
    expect(민수송금).toBeDefined()
    expect(민수송금!.to).toBe('철수')
    expect(민수송금!.amount).toBe(10000)
  })

  it('여러 라운드에서 복잡한 송금 내역을 계산해야 함', () => {
    const participants: Participant[] = [
      { id: '1', name: '철수' },
      { id: '2', name: '영희' },
    ]

    const rounds: SettlementRound[] = [
      { id: 'r1', title: '1차', amount: 20000, payerId: '1', excluded: [] },
      { id: 'r2', title: '2차', amount: 10000, payerId: '2', excluded: [] },
    ]

    const balances = calculateBalances(participants, rounds)
    const debts = resolveDebts(balances)

    console.log('Balances:', balances)
    console.log('Debts:', debts)

    // 총 30000원, 각자 15000원 부담
    // 철수: 20000 지불, 15000 부담 → +5000
    // 영희: 10000 지불, 15000 부담 → -5000
    // 영희가 철수에게 5000원 보내야 함
    expect(debts).toHaveLength(1)
    expect(debts[0].from).toBe('영희')
    expect(debts[0].to).toBe('철수')
    expect(debts[0].amount).toBe(5000)
  })

  it('모두 균등하게 지불한 경우 송금 내역이 없어야 함', () => {
    const participants: Participant[] = [
      { id: '1', name: '철수' },
      { id: '2', name: '영희' },
    ]

    const rounds: SettlementRound[] = [
      { id: 'r1', title: '1차', amount: 10000, payerId: '1', excluded: [] },
      { id: 'r2', title: '2차', amount: 10000, payerId: '2', excluded: [] },
    ]

    const balances = calculateBalances(participants, rounds)
    const debts = resolveDebts(balances)

    console.log('Balances:', balances)
    console.log('Debts:', debts)

    // 각자 10000원씩 지불, 각자 10000원 부담 → 모두 0
    expect(debts).toHaveLength(0)
  })
})

describe('원 단위 정산 (나누어떨어지지 않는 금액)', () => {
  const participants: Participant[] = [
    { id: '1', name: '철수' },
    { id: '2', name: '영희' },
    { id: '3', name: '민수' },
    { id: '4', name: '지수' },
  ]

  it('남는 금액은 결제자가 부담하고 송금 합계와 받을 금액이 일치해야 함', () => {
    const three = participants.slice(0, 3)
    const rounds: SettlementRound[] = [
      { id: 'r1', title: '1차', amount: 100000, payerId: '1', excluded: [] },
    ]

    const balances = calculateBalances(three, rounds)
    const debts = resolveDebts(balances)

    expect(balances.find(b => b.name === '영희')!.totalOwed).toBe(33333)
    expect(balances.find(b => b.name === '민수')!.totalOwed).toBe(33333)
    expect(balances.find(b => b.name === '철수')!.totalOwed).toBe(33334)
    expect(balances.find(b => b.name === '철수')!.netBalance).toBe(66666)
    expect(debts.map(d => d.amount)).toEqual([33333, 33333])
    expect(debts.reduce((sum, d) => sum + d.amount, 0)).toBe(66666)
  })

  it('결제자가 제외된 지출은 남는 금액을 참여자 앞 순서부터 1원씩 더해야 함', () => {
    const rounds: SettlementRound[] = [
      { id: 'r1', title: '2차', amount: 10000, payerId: '1', excluded: [{ participantId: '1', reason: '미참여' }] },
    ]

    const balances = calculateBalances(participants, rounds)
    const debts = resolveDebts(balances)

    expect(balances.map(b => b.totalOwed)).toEqual([0, 3334, 3333, 3333])
    expect(debts.reduce((sum, d) => sum + d.amount, 0)).toBe(10000)
  })

  it('여러 지출이 섞여도 모든 금액이 정수이고 순잔액 합이 0이어야 함', () => {
    const rounds: SettlementRound[] = [
      { id: 'r1', title: '1차', amount: 100000, payerId: '1', excluded: [] },
      { id: 'r2', title: '2차', amount: 55000, payerId: '2', excluded: [{ participantId: '4', reason: '미참여' }] },
      { id: 'r3', title: '택시', amount: 12345, payerId: '3', excluded: [{ participantId: '3', reason: '미참여' }] },
    ]

    const balances = calculateBalances(participants, rounds)
    const debts = resolveDebts(balances)

    balances.forEach(b => expect(Number.isInteger(b.netBalance)).toBe(true))
    debts.forEach(d => expect(Number.isInteger(d.amount)).toBe(true))
    expect(balances.reduce((sum, b) => sum + b.netBalance, 0)).toBe(0)
    const toReceive = balances.filter(b => b.netBalance > 0).reduce((sum, b) => sum + b.netBalance, 0)
    expect(debts.reduce((sum, d) => sum + d.amount, 0)).toBe(toReceive)
  })
})

describe('차등 정산 (부담 비율)', () => {
  const participants: Participant[] = [
    { id: '1', name: '철수' },
    { id: '2', name: '영희' },
    { id: '3', name: '민수' },
  ]
  const owedOf = (rounds: SettlementRound[]) =>
    calculateBalances(participants, rounds).map(b => b.totalOwed)

  it('절반만 부담하는 사람은 다른 사람의 절반을 내야 함', () => {
    const rounds: SettlementRound[] = [
      { id: 'r1', title: '술', amount: 30000, payerId: '1', excluded: [], weights: { '3': 0.5 } },
    ]

    expect(owedOf(rounds)).toEqual([12000, 12000, 6000])
  })

  it('나누어떨어지지 않아도 부담 합이 지출 금액과 같고 남는 금액은 결제자가 부담해야 함', () => {
    const rounds: SettlementRound[] = [
      { id: 'r1', title: '술', amount: 10000, payerId: '1', excluded: [], weights: { '2': 0.5, '3': 0.5 } },
    ]

    // 1 : 0.5 : 0.5 → 5000, 2500, 2500
    expect(owedOf(rounds)).toEqual([5000, 2500, 2500])

    const odd: SettlementRound[] = [
      { id: 'r1', title: '술', amount: 10001, payerId: '2', excluded: [], weights: { '3': 0.5 } },
    ]
    const owed = owedOf(odd)
    expect(owed.reduce((a, b) => a + b, 0)).toBe(10001)
    expect(owed).toEqual([4000, 4001, 2000])
  })

  it('제외된 사람의 비율은 무시하고, 비율이 없으면 기존과 같이 똑같이 나눠야 함', () => {
    const rounds: SettlementRound[] = [
      { id: 'r1', title: '술', amount: 30000, payerId: '1', excluded: [{ participantId: '3', reason: '미참여' }], weights: { '3': 0.5 } },
    ]

    expect(owedOf(rounds)).toEqual([15000, 15000, 0])
  })
})
