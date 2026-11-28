// ===== 코드 초견 코드진행 문법 — 난이도 5: 다른 키로 전조 (순수 함수) =====
// 키 계획(keyPlan: 자리마다 어느 키로 읽을지), 다음 키 고르기(nextKey), 키가 바뀌는 자리의 코드(MOD_HOW: 피벗·새 키의 V7이나 II·직접 이동)과 새 키 확인(CONFIRM),
// 키마다 쓸 역할·점수 묶음(makeEnv). 화성 모드(harmony-mode.js)와 난이도 6(atonal.js)도 이 함수들을 씀.
import { Engine } from "../../core/engine.js";
import { pickBy } from "./util.js";
import { MAJOR_KEYS, MINOR_KEYS, parseName, keyPc, sameKey, TABLE_MAJOR, TABLE_MINOR, rowsFor, buildRoles } from "./chord-functions.js";
import { stageRoles } from "./harmony-mode.js";

// ---------- 난이도 5: 다른 키로 전조 (2026-11-14) ----------
// 1마디는 처음 키 X, 2~7마디는 다른 키 Y만 또는 Y → Z, 8마디는 다시 X(X 문법으로 1마디에 이어짐). 키가 바뀌는 자리는 정해 두지 않음(keyPlan).
// 다른 키 고르기: 지금 키 으뜸음에서 위로 잰 반음 → 키 하나의 가중치 — 미디언트(장3도·단3도 위아래) 13 · 완전5도 위아래 11 · 장2도 7 · 단2도 5 · 증4도 4.
//   장·단조는 같은 조 80% · 반대 조 20% (반대 조가 나란한조면 그 몫도 같은 조로 — 구성음이 같아 전조로 안 들려서).
//   Z는 Y에서 같은 규칙으로(X·Y와 같은 키는 빼고). Z → X 복귀는 도착 키가 정해져 있어 이 확률을 쓰지 않음
export const KEY_STEP = { 3: 13, 4: 13, 8: 13, 9: 13, 5: 11, 7: 11, 2: 7, 10: 7, 1: 5, 11: 5, 6: 4 };
const OTHER_MODE = 0.2;
const TWO_KEYS = 0.5;   // 다른 키가 둘(Y → Z)일 비율
/** 으뜸음 pc의 키 — 철자는 조 목록(MAJOR_KEYS·MINOR_KEYS)의 이름 (G♭장조·F♯단조 등) */
function keyOfPc(pc, minor) {
  const [name] = (minor ? MINOR_KEYS : MAJOR_KEYS).find(([n]) => { const p = parseName(n); return Engine.pcOf(p.l, p.a) === pc; });
  return { ...parseName(name), minor, name: name + (minor ? "m" : "") };
}
export function nextKey(from, avoid, rnd) {
  const list = [];
  for (const [step, w] of Object.entries(KEY_STEP)) {
    const pc = (keyPc(from) + +step) % 12;
    const relative = +step === (from.minor ? 3 : 9);
    list.push([keyOfPc(pc, from.minor), w * (relative ? 1 : 1 - OTHER_MODE)]);
    if (!relative) list.push([keyOfPc(pc, !from.minor), w * OTHER_MODE]);
  }
  return pickBy(list.filter(([k]) => !avoid.some(a => sameKey(a, k))), x => x[1], rnd)[0];
}

// 키가 바뀌는 자리: 2마디 첫 박 ~ 8마디 첫 박 사이의 코드 자리(마디 첫 박은 ×2). 첫 전조는 4마디 첫 박까지, X로 돌아오는 건 6마디 첫 박부터(다른 키가 2마디 이상 들리게).
// 전조 사이 최소 간격(docs §10.4): 개연성 1 2마디 · 2 1마디 · 3 반 마디 — 그리고 코드 2개 이상
const MIN_GAP = { 1: 2, 2: 1, 3: 0.5 };
/** 자리마다 쓸 키: { keys: [X, Y, (Z)], at: [자리마다 keys의 번호] }. 난이도 4까지는 모두 X (난수를 쓰지 않음 — 예전 진행과 똑같이) */
export function keyPlan(X, flat, slots, o, rnd) {
  const keys = [X];
  if (o.level < 5) return { keys, at: flat.map(() => 0) };
  keys.push(nextKey(X, keys, rnd));
  if (rnd() < TWO_KEYS) keys.push(nextKey(keys[1], keys, rnd));
  const order = [...keys.keys(), 0];   // X → Y (→ Z) → X
  const m = order.length - 1;
  const pos = n => flat[n].bar + flat[n].start / slots[flat[n].bar].reduce((a, s) => a + s.len, 0);
  const cands = flat.map((_, n) => n).filter(n => pos(n) >= 1 && pos(n) <= 7);
  const gap = MIN_GAP[o.chance] || 0.5;
  let pts = null;
  for (let t = 0; t < 300 && !pts; t++) {
    const p = Array.from({ length: m }, () => pickBy(cands, n => (flat[n].idx === 0 ? 2 : 1), rnd)).sort((a, b) => a - b);
    if (pos(p[0]) <= 3 && pos(p[m - 1]) >= 5 && p.every((x, i) => !i || (x - p[i - 1] >= 2 && pos(x) - pos(p[i - 1]) >= gap))) pts = p;
  }
  pts = pts || (m === 2 ? [1, 6] : [1, 4, 7]).map(b => flat.findIndex(s => s.bar === b));
  return { keys, at: flat.map((_, n) => order[pts.filter(p => p <= n).length]) };
}

// 키가 바뀌는 자리의 코드 (2026-11-14 — 셋 다 씀): 피벗 · 새 키의 V7이나 II로 들어가기 · 직접 이동(새 키 토닉) 비율 — 개연성 3은 직접 이동을 더 자주
//   피벗: 앞 키의 문법으로 고른 코드가 새 키에도 있는 코드(근음·코드 종류가 같음)면 새 키의 그 기능으로 다시 읽음 — 점수 × 새 키에서의 기능 흔함(COMMON, docs §10.2)
//   피벗이 될 코드가 없으면 V7·II로
export const MOD_HOW = { 1: [0.5, 0.4, 0.1], 2: [0.45, 0.35, 0.2], 3: [0.35, 0.3, 0.35] };
export const COMMON = { dia: 1, sec: 0.8, ii: 0.7, sdm: 0.6, subv: 0.5, modal: 0.4, dim: 0.4 };
// 새 키 확인(docs §10.4): 바뀐 코드부터 3코드 안에 새 키의 토닉·V7(sus)·V7의 II가 나오도록 점수 ×4 — 개연성 1은 반드시(못 하면 다시 만듦) · 2 70% · 3 30%
export const CONFIRM = { 1: 1, 2: 0.7, 3: 0.3 };
/** 앞 키의 역할 r을 새 키에서 다시 읽기 → [새 키의 역할, 같은 코드 종류, 흔함] (가장 흔한 기능 하나), 없으면 null */
export function reread(r, roles) {
  let best = null;
  for (const x of roles) {
    const t = x.root.pc === r.root.pc && r.types.find(([id]) => x.types.some(([j]) => j === id));
    const w = x.kind === "ii" && x.dominant.startsWith("subv") ? COMMON.subv * COMMON.ii : COMMON[x.kind] || 0;   // SubV7의 Related II는 0.35
    if (t && w > (best?.[2] || 0)) best = [x, t[0], w];
  }
  return best;
}
/** 키 하나에서 쓸 것들: 역할·표·패턴 */
export function makeEnv(key, o) {
  const roles = stageRoles(buildRoles(key, o.level), o.stage, key);
  const byId = Object.fromEntries(roles.map(r => [r.id, r]));
  const ctx = { table: key.minor ? TABLE_MINOR : TABLE_MAJOR, rows: rowsFor(key.minor), byId, level: o.level, chance: o.chance, count: f => roles.filter(f).length || 1 };
  const tonic = byId[key.minor ? "i" : "I"];
  const iiV = roles.find(r => (r.iiOf || []).includes("V") || (r.kind === "ii" && r.dominant === "V"));
  return { key, roles, byId, ctx, tonic, iiV, confirms: r => r === tonic || r === byId.V || r === byId.Vsus || r === iiV };
}
