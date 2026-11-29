
import { SettlementRound, Participant, UserBalance, DebtLink } from '../types.ts';

/** 지출에서 참여자의 부담 비율. 지정하지 않았으면 1 */
export const getWeight = (round: SettlementRound, participantId: string): number =>
  round.weights?.[participantId] ?? 1;

export const calculateBalances = (
  participants: Participant[],
  rounds: SettlementRound[]
): UserBalance[] => {
  const balances: Record<string, { paid: number; owed: number }> = {};

  participants.forEach((p) => {
    balances[p.id] = { paid: 0, owed: 0 };
  });

  rounds.forEach((round) => {
    if (balances[round.payerId]) {
      balances[round.payerId].paid += round.amount;
    }

    const excludedIds = (round.excluded || []).map((e) => e.participantId);
    const inclusionList = participants.filter((p) => !excludedIds.includes(p.id));

    if (inclusionList.length > 0) {
      // 비율대로 원 단위로 나누고, 남는 금액은 결제자가 부담 (결제자가 제외됐으면 앞 순서부터 1원씩)
      // 비율은 소수 오차를 피하려고 100배 정수로 계산
      const units = inclusionList.map((p) => Math.round(getWeight(round, p.id) * 100));
      const totalUnits = units.reduce((sum, u) => sum + u, 0);
      let remainder = round.amount;
      inclusionList.forEach((p, k) => {
        const share = Math.floor((round.amount * units[k]) / totalUnits);
        balances[p.id].owed += share;
        remainder -= share;
      });
      if (inclusionList.some((p) => p.id === round.payerId)) {
        balances[round.payerId].owed += remainder;
      } else {
        for (let k = 0; k < remainder; k++) {
          balances[inclusionList[k].id].owed += 1;
        }
      }
    }
  });

  return participants.map((p) => ({
    participantId: p.id,
    name: p.name,
    totalPaid: balances[p.id].paid,
    totalOwed: balances[p.id].owed,
    netBalance: balances[p.id].paid - balances[p.id].owed,
  }));
};

export const resolveDebts = (balances: UserBalance[]): DebtLink[] => {
  const creditors = balances
    .filter((b) => b.netBalance > 0.01)
    .map((b) => ({ ...b }))
    .sort((a, b) => b.netBalance - a.netBalance);
    
  const debtors = balances
    .filter((b) => b.netBalance < -0.01)
    .map((b) => ({ ...b }))
    .sort((a, b) => a.netBalance - b.netBalance);

  const debts: DebtLink[] = [];

  let i = 0; // debtor index
  let j = 0; // creditor index

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];

    const amount = Math.min(Math.abs(debtor.netBalance), creditor.netBalance);
    
    debts.push({
      from: debtor.name,
      to: creditor.name,
      toParticipantId: creditor.participantId,
      fromParticipantId: debtor.participantId,
      amount: amount,
    });

    debtor.netBalance += amount;
    creditor.netBalance -= amount;

    if (Math.abs(debtor.netBalance) < 0.01) i++;
    if (Math.abs(creditor.netBalance) < 0.01) j++;
  }

  return debts;
};

export const applyRoundingUnit = (debts: DebtLink[], roundingUnit: number): DebtLink[] =>
  roundingUnit > 1
    ? debts
        .map((debt) => ({ ...debt, amount: Math.floor(debt.amount / roundingUnit) * roundingUnit }))
        .filter((debt) => debt.amount > 0)
    : debts;
