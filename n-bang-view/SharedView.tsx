import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Check, ChevronRight, Copy, CreditCard, Layers, Receipt, Users } from 'lucide-react';
import { DebtLink, GATHERING_TYPES, SettlementRound } from './types.ts';
import { applyRoundingUnit, calculateBalances, getWeight, resolveDebts } from './utils/calculator.ts';
import { decodeShare, isUnsupportedShare, SharedSettlement } from './utils/shareLink.ts';
import { fetchSnapshot, setPaid } from './utils/shareApi.ts';
import { useToast } from './contexts/ToastContext.tsx';

interface SharedViewProps {
  /** 주소에 담긴 정산 내용 (긴 링크) */
  token?: string;
  /** 서버에 저장된 정산의 코드 (짧은 링크). 있으면 송금 표시를 쓸 수 있다 */
  code?: string;
  onStart: () => void;
}

type LoadError = 'invalid' | 'unsupported' | 'unavailable';

const ERROR_MESSAGES: Record<LoadError, [string, string]> = {
  invalid: ['주소가 잘렸거나 형식이 올바르지 않습니다.', '보낸 분에게 링크를 다시 받아 주세요.'],
  unsupported: ['이 브라우저에서는 링크를 열 수 없습니다.', '브라우저를 업데이트하거나 다른 브라우저에서 열어 주세요.'],
  unavailable: ['서버에 연결하지 못했습니다.', '잠시 후 다시 열어 주세요.'],
};

const formatDate = (timestamp: number) => new Date(timestamp).toLocaleDateString('ko-KR');

const SharedView: React.FC<SharedViewProps> = ({ token, code, onStart }) => {
  const { showToast } = useToast();
  const [shared, setShared] = useState<SharedSettlement | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<LoadError>('invalid');
  const [paidKeys, setPaidKeys] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setShared(undefined);
    const load = async (): Promise<[SharedSettlement | null, LoadError, string[]]> => {
      let payload = token ?? '';
      let paid: string[] = [];
      if (code) {
        const snapshot = await fetchSnapshot(code);
        if (snapshot === 'unavailable') return [null, 'unavailable', []];
        if (snapshot === 'not_found') return [null, 'invalid', []];
        payload = snapshot.payload;
        paid = snapshot.paidKeys;
      }
      return [await decodeShare(payload), isUnsupportedShare(payload) ? 'unsupported' : 'invalid', paid];
    };
    load().then(([result, error, paid]) => {
      if (cancelled) return;
      setLoadError(error);
      setPaidKeys(paid);
      setShared(result);
    });
    return () => { cancelled = true; };
  }, [token, code]);

  const result = useMemo(() => {
    if (!shared) return null;
    const { gathering, roundingUnit } = shared;
    const balances = calculateBalances(gathering.participants, gathering.rounds);
    return {
      balances,
      debts: applyRoundingUnit(resolveDebts(balances), roundingUnit),
      totalSpent: gathering.rounds.reduce((sum, r) => sum + r.amount, 0),
    };
  }, [shared]);

  const startButton = (
    <button onClick={onStart} className="w-full bg-indigo-600 text-white rounded-2xl py-5 font-black text-lg hover:bg-indigo-700 shadow-xl shadow-indigo-100 transition-all active:scale-95">
      나도 정산 만들기
    </button>
  );

  if (shared === undefined) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-400 font-bold">정산 내용을 불러오는 중...</div>;
  }

  if (!shared || !result) {
    return (
      <div className="min-h-screen bg-slate-50 p-6 flex items-center justify-center">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 max-w-md w-full text-center space-y-6 shadow-sm">
          <h1 className="text-2xl font-black text-slate-900">링크를 열 수 없습니다</h1>
          <p className="text-slate-500 font-medium leading-relaxed">{ERROR_MESSAGES[loadError][0]}<br />{ERROR_MESSAGES[loadError][1]}</p>
          {startButton}
        </div>
      </div>
    );
  }

  const { gathering } = shared;
  const typeInfo = GATHERING_TYPES.find((t) => t.type === gathering.type);
  const nameOf = (id: string) => gathering.participants.find((p) => p.id === id)?.name || '?';
  const halfNamesOf = (r: SettlementRound) => {
    const excluded = r.excluded.map((e) => e.participantId);
    return gathering.participants.filter((p) => !excluded.includes(p.id) && getWeight(r, p.id) === 0.5).map((p) => p.name).join(', ');
  };

  // 송금 항목 키: "보내는 사람 번호-받는 사람 번호"
  const indexOf = (id: string) => gathering.participants.findIndex((p) => p.id === id);
  const paymentKeyOf = (d: DebtLink) => `${indexOf(d.fromParticipantId)}-${indexOf(d.toParticipantId)}`;

  const togglePaid = async (key: string, paid: boolean) => {
    if (!code) return;
    const updated = await setPaid(code, key, paid);
    if (updated) {
      setPaidKeys(updated);
    } else {
      showToast('error', '저장하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
  };

  const copyAccount = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast('success', '계좌 정보를 복사했습니다.');
    } catch {
      showToast('error', '복사하지 못했습니다. 계좌 정보를 직접 입력해 주세요.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-12 max-w-3xl mx-auto space-y-8 pb-16">
      <header className="flex items-center gap-4">
        <div className="w-12 h-12 bg-indigo-600 rounded-2xl shadow-sm flex items-center justify-center text-white"><Layers size={24} /></div>
        <div><p className="text-lg font-black text-slate-900 tracking-tight">N-Bang</p><p className="text-xs font-bold text-slate-400">공유받은 정산</p></div>
      </header>

      <section className="text-center space-y-3">
        <p className="text-sm font-bold text-slate-400">{typeInfo?.icon} {typeInfo?.label} · {formatDate(gathering.startDate)}{gathering.endDate !== gathering.startDate ? ` ~ ${formatDate(gathering.endDate)}` : ''}</p>
        <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tighter">{gathering.name}</h1>
        <p className="text-slate-500 font-medium">총 {result.totalSpent.toLocaleString()}원 · {gathering.participants.length}명</p>
      </section>

      <section className="bg-white rounded-3xl shadow-sm border border-slate-200 p-6 sm:p-10">
        <h2 className="text-xl font-black mb-6 flex items-center gap-3"><ArrowRightLeft className="text-indigo-600" size={24} /> 송금 가이드</h2>
        {result.debts.length === 0 ? (
          <p className="text-slate-500 font-medium">추가로 보낼 금액이 없습니다.</p>
        ) : (
          <div className="space-y-4">
            {result.debts.map((d, i) => {
              const receiver = gathering.participants.find((p) => p.id === d.toParticipantId);
              const paymentKey = paymentKeyOf(d);
              const isPaid = paidKeys.includes(paymentKey);
              return (
                <div key={i} className={`p-4 sm:p-6 border-2 rounded-2xl ${isPaid ? 'bg-green-50/60 border-green-100' : 'bg-indigo-50/40 border-indigo-50'}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0 font-black text-slate-700">
                      <span className="truncate">{d.from}</span>
                      <ChevronRight className="text-indigo-400 flex-shrink-0" size={18} />
                      <span className="truncate">{d.to}</span>
                    </div>
                    <span className="text-xl font-black text-indigo-600 whitespace-nowrap">{d.amount.toLocaleString()}원</span>
                  </div>
                  {receiver?.bankName && (
                    <button onClick={() => copyAccount(`${receiver.bankName} ${receiver.accountNumber || ''}`.trim())} className="w-full mt-3 flex items-center justify-between px-4 py-3 bg-white rounded-xl text-xs font-black text-slate-600 border border-slate-100 shadow-sm active:scale-95 transition-all">
                      <span className="flex items-center gap-2 min-w-0"><CreditCard size={16} className="text-indigo-400 flex-shrink-0" /><span className="truncate">{receiver.bankName} {receiver.accountNumber}</span></span>
                      <Copy size={14} className="text-slate-300 flex-shrink-0 ml-2" />
                    </button>
                  )}
                  {code && (
                    <button onClick={() => togglePaid(paymentKey, !isPaid)} className={`w-full mt-3 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-black active:scale-95 transition-all ${isPaid ? 'bg-green-600 text-white' : 'bg-white text-indigo-600 border border-indigo-200'}`}>
                      {isPaid ? <><Check size={16} /> 송금 완료 (누르면 취소)</> : '보냈어요'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="bg-white rounded-3xl shadow-sm border border-slate-200 p-6 sm:p-10">
        <h2 className="text-xl font-black mb-6 flex items-center gap-3"><Users className="text-indigo-600" size={24} /> 멤버별 요약</h2>
        <div className="space-y-3">
          {result.balances.map((b) => (
            <div key={b.participantId} className="flex items-center justify-between gap-3 p-4 bg-slate-50 rounded-2xl">
              <div className="min-w-0"><p className="font-black text-slate-800 truncate">{b.name}</p><p className="text-[11px] text-slate-400 font-bold mt-1">지불 {b.totalPaid.toLocaleString()}원 · 부담 {b.totalOwed.toLocaleString()}원</p></div>
              <p className={`text-lg font-black whitespace-nowrap ${b.netBalance > 0 ? 'text-green-600' : b.netBalance < 0 ? 'text-red-500' : 'text-slate-400'}`}>{b.netBalance > 0 ? '+' : ''}{b.netBalance.toLocaleString()}원</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white rounded-3xl shadow-sm border border-slate-200 p-6 sm:p-10">
        <h2 className="text-xl font-black mb-6 flex items-center gap-3"><Receipt className="text-indigo-600" size={24} /> 지출 내역</h2>
        <div className="space-y-3">
          {gathering.rounds.map((r) => (
            <div key={r.id} className="p-4 bg-slate-50 rounded-2xl">
              <div className="flex items-center justify-between gap-3">
                <p className="font-black text-slate-800 truncate">{r.title || '이름 없는 항목'}</p>
                <p className="font-black text-slate-700 whitespace-nowrap">{r.amount.toLocaleString()}원</p>
              </div>
              <p className="text-[11px] text-slate-400 font-bold mt-1">
                결제 {nameOf(r.payerId)}
                {halfNamesOf(r) && ` · 절반 ${halfNamesOf(r)}`}
                {r.excluded.length > 0 && ` · 제외 ${r.excluded.map((e) => nameOf(e.participantId)).join(', ')}`}
              </p>
            </div>
          ))}
        </div>
      </section>

      {startButton}
    </div>
  );
};

export default SharedView;
