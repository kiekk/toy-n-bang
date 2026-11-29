/**
 * 짧은 공유 링크용 서버 API.
 * 서버가 응답하지 않아도 앱은 동작해야 하므로, 실패는 예외 대신 값으로 돌려준다.
 */

const API_URL = import.meta.env.VITE_API_URL || 'https://api.n-bang.kr';
const TIMEOUT_MS = 4000;

export interface Snapshot {
  payload: string;
  paidKeys: string[];
}

const request = async (path: string, init?: RequestInit): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${API_URL}/api/shared/snapshots${path}`, {
      ...init,
      // 본문이 있을 때만 붙인다 (조회 요청에 붙이면 브라우저가 사전 확인 요청을 한 번 더 보낸다)
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
};

/** 정산 내용을 서버에 저장하고 짧은 코드를 받는다. 실패하면 null */
export const createSnapshot = async (payload: string): Promise<string | null> => {
  try {
    const response = await request('', { method: 'POST', body: JSON.stringify({ payload }) });
    if (!response.ok) return null;
    const { code } = await response.json();
    return typeof code === 'string' ? code : null;
  } catch {
    return null;
  }
};

/** 코드로 정산 내용을 불러온다. 없는 코드는 'not_found', 서버 문제는 'unavailable' */
export const fetchSnapshot = async (code: string): Promise<Snapshot | 'not_found' | 'unavailable'> => {
  try {
    const response = await request(`/${encodeURIComponent(code)}`);
    if (response.status === 404) return 'not_found';
    if (!response.ok) return 'unavailable';
    const { payload, paidKeys } = await response.json();
    return { payload, paidKeys: Array.isArray(paidKeys) ? paidKeys : [] };
  } catch {
    return 'unavailable';
  }
};

/** 송금 항목을 보냄/안 보냄으로 표시하고 최신 목록을 받는다. 실패하면 null */
export const setPaid = async (code: string, paymentKey: string, paid: boolean): Promise<string[] | null> => {
  try {
    const response = await request(`/${encodeURIComponent(code)}/payments/${paymentKey}`, {
      method: 'PUT',
      body: JSON.stringify({ paid }),
    });
    if (!response.ok) return null;
    const { paidKeys } = await response.json();
    return Array.isArray(paidKeys) ? paidKeys : null;
  } catch {
    return null;
  }
};
