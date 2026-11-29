import { Gathering, GatheringType, GATHERING_TYPES } from '../types.ts';

/**
 * 공유 링크 형식 (v1)
 * 주소의 # 뒤에 `s=<접두사>.<base64url>` 로 담는다. # 뒤는 주소를 열 때 서버로 전송되지 않는다.
 * 짧은 주소(/s/<코드>)를 쓸 때는 같은 문자열을 서버에 저장한다 (shareApi.ts).
 *  - c1: deflate-raw 압축한 JSON
 *  - u1: 압축하지 않은 JSON (압축을 지원하지 않는 브라우저용)
 * JSON: { v, n(이름), t(타입), s(시작), e(종료), u(버림 단위),
 *         p: [[이름, 은행?, 계좌?]],
 *         r: [[제목, 금액, 결제자 번호, [제외 번호], [[번호, 부담 비율]]?]] }
 */

const HASH_PREFIX = '#s=';
const EXCLUSION_REASON = '미참여';

export interface SharedSettlement {
  gathering: Gathering;
  roundingUnit: number;
}

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (text: string): Uint8Array => {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
};

const pipeThrough = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> => {
  const writer = stream.writable.getWriter();
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
};

export const encodeShare = async (gathering: Gathering, roundingUnit: number): Promise<string> => {
  const indexOf = new Map(gathering.participants.map((p, i) => [p.id, i]));
  const payload = {
    v: 1,
    n: gathering.name,
    t: gathering.type,
    s: gathering.startDate,
    e: gathering.endDate,
    u: roundingUnit,
    p: gathering.participants.map((p) =>
      p.bankName || p.accountNumber ? [p.name, p.bankName || '', p.accountNumber || ''] : [p.name]
    ),
    r: gathering.rounds
      .filter((r) => indexOf.has(r.payerId))
      .map((r) => {
        const entry: unknown[] = [
          r.title,
          r.amount,
          indexOf.get(r.payerId),
          (r.excluded || []).map((e) => indexOf.get(e.participantId)).filter((i) => i !== undefined),
        ];
        const weights = Object.entries(r.weights || {})
          .filter(([id, w]) => indexOf.has(id) && w !== 1)
          .map(([id, w]) => [indexOf.get(id), w]);
        if (weights.length > 0) entry.push(weights);
        return entry;
      }),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream === 'undefined') {
    return `u1.${toBase64Url(bytes)}`;
  }
  return `c1.${toBase64Url(await pipeThrough(bytes, new CompressionStream('deflate-raw')))}`;
};

const isIndex = (value: unknown, length: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < length;

const toGathering = (payload: any): SharedSettlement | null => {
  if (!payload || payload.v !== 1 || typeof payload.n !== 'string') return null;
  if (!Array.isArray(payload.p) || !Array.isArray(payload.r)) return null;
  if (typeof payload.s !== 'number' || typeof payload.e !== 'number') return null;

  const participants = [];
  for (const [i, entry] of payload.p.entries()) {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string') return null;
    participants.push({
      id: `p${i}`,
      name: entry[0],
      bankName: typeof entry[1] === 'string' && entry[1] ? entry[1] : undefined,
      accountNumber: typeof entry[2] === 'string' && entry[2] ? entry[2] : undefined,
    });
  }

  const rounds = [];
  for (const [i, entry] of payload.r.entries()) {
    if (!Array.isArray(entry)) return null;
    const [title, amount, payer, excluded, weights = []] = entry;
    if (typeof title !== 'string' || typeof amount !== 'number' || !Number.isFinite(amount)) return null;
    if (!isIndex(payer, participants.length) || !Array.isArray(excluded)) return null;
    if (!excluded.every((x: unknown) => isIndex(x, participants.length))) return null;
    if (!Array.isArray(weights)) return null;
    const isWeight = (w: unknown) => Array.isArray(w) && isIndex(w[0], participants.length)
      && typeof w[1] === 'number' && Number.isFinite(w[1]) && w[1] > 0;
    if (!weights.every(isWeight)) return null;
    rounds.push({
      id: `r${i}`,
      title,
      amount,
      payerId: `p${payer}`,
      excluded: excluded.map((x: number) => ({ participantId: `p${x}`, reason: EXCLUSION_REASON })),
      ...(weights.length > 0 && { weights: Object.fromEntries(weights.map(([x, w]: [number, number]) => [`p${x}`, w])) }),
    });
  }

  const type: GatheringType = GATHERING_TYPES.some((g) => g.type === payload.t) ? payload.t : 'OTHER';
  return {
    gathering: {
      id: 'shared',
      name: payload.n,
      type,
      startDate: payload.s,
      endDate: payload.e,
      createdAt: payload.s,
      participants,
      rounds,
    },
    roundingUnit: typeof payload.u === 'number' && payload.u >= 1 ? payload.u : 1,
  };
};

export const decodeShare = async (token: string): Promise<SharedSettlement | null> => {
  try {
    const prefix = token.slice(0, 3);
    const body = token.slice(3);
    if (!body) return null;
    let bytes: Uint8Array;
    if (prefix === 'u1.') {
      bytes = fromBase64Url(body);
    } else if (prefix === 'c1.') {
      bytes = await pipeThrough(fromBase64Url(body), new DecompressionStream('deflate-raw'));
    } else {
      return null;
    }
    return toGathering(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
};

/** 압축된 링크인데 이 브라우저가 압축 해제를 지원하지 않으면 true */
export const isUnsupportedShare = (token: string): boolean =>
  token.startsWith('c1.') && typeof DecompressionStream === 'undefined';

export type ShareOutcome = 'shared' | 'cancelled' | 'copied' | 'failed';

/** 공유 창을 띄우고, 띄울 수 없으면 주소를 복사한다. 사용자가 공유 창을 닫은 경우는 'cancelled'. */
export const shareUrl = async (title: string, url: string): Promise<ShareOutcome> => {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
};

export const buildShareUrl = (origin: string, token: string): string => `${origin}/${HASH_PREFIX}${token}`;

export const readShareToken = (hash: string): string | null =>
  hash.startsWith(HASH_PREFIX) ? hash.slice(HASH_PREFIX.length) : null;

/** 서버에 저장한 정산의 짧은 주소: /s/<코드> */
const CODE_PATH_PREFIX = '/s/';

export const buildShortUrl = (origin: string, code: string): string => `${origin}${CODE_PATH_PREFIX}${code}`;

export const readShareCode = (pathname: string): string | null =>
  pathname.startsWith(CODE_PATH_PREFIX) && pathname.length > CODE_PATH_PREFIX.length
    ? pathname.slice(CODE_PATH_PREFIX.length).replace(/\/$/, '')
    : null;
