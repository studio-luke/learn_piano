// ===== 코드 초견 — 무작위 코드 모드의 [화성] 코드 생성 (순수 함수) =====
// 8마디 코드진행이 아니라 "무작위 코드" 탭(improv/random.js)에서 코드 8개씩 끝없이 이어 만드는 것(harmonyPhrase).
// 코드를 고르는 방법은 8마디와 같은 문법(eight-bars.js generateGrammar)을 빌려 씀 — 화성 범위(STAGES)로 역할만 걸러서.
import { pickBy } from "./util.js";
import { keyPc, sameKey, scaleOf, chooseKey } from "./chord-functions.js";
import { nextKey, makeEnv } from "./modulate.js";
import { generateGrammar } from "./eight-bars.js";

// ---------- 무작위 코드 모드의 화성 모드 (2026-11-16) ----------
// 코드 생성 방식 [화성]: 코드 종류·베이스를 고르지 않고 키·기능 문법(난이도 1~4)으로 끝없이.
// 화성 범위(누적) 0 다이아토닉 · 1 세컨더리 도미넌트 · 2 SubV7 · 3 SDM · 4 Diminished · 5 모달 인터체인지 (처음 3)
//   다이아토닉 = 난이도 1(장·단조, V7sus4, 머니코드) · 세컨더리 = 2(+ Related II, Extended) · SubV7·SDM·Diminished = 난이도 3을 셋으로 나눔 · 모달 = 4(+ 7alt)
// 코드 8개를 한 묶음으로 만들고(4번째 반종지 · 8번째 종지 — 개연성 1), 다음 묶음은 앞 묶음의 마지막 코드에서 이어짐. 강약은 코드 순서대로 번갈아.
// 키 고정 Off: 어느 코드에서나 전조할 수 있음 — 한 키에 최소 MOD_MIN코드 머문 뒤, 코드마다 MOD_ODDS (평균 약 8코드마다 한 번 — 측정해서 맞춘 값).
//   키 고르기·넘어가는 방법·새 키 확인은 난이도 5와 같음(nextKey · MOD_HOW · CONFIRM). 묶음의 첫 코드에서는 바뀌지 않음(앞 묶음과 이어지는 자리라서)
export const STAGES = ["dia", "sec", "subv", "sdm", "dim", "modal"];
const STAGE_LEVEL = [1, 2, 3, 3, 3, 4];
export const STAGE_DIM = 4;
const MOD_MIN = 2;
const MOD_ODDS = 0.16;
// 다이아토닉 연속 줄이기 (2026-11-16, 화성 범위가 세컨더리 이상일 때): 다이아토닉이 2개 이어진 뒤부터 다음 다이아토닉 점수를 하나마다 ×0.4
//   (3번째 ×0.4 · 4번째 ×0.16 · 5번째 ×0.064 …). 묶음을 넘어서도 이어서 셈.
//   패턴도: 패턴 안에서 가장 길게 이어지는 다이아토닉 L개(묶음 첫 자리면 앞에서 이어진 수까지 더함)마다 0.4^(L−2)의 확률로만 넣음 — 1-6-2-5 16% · 2-5-1 40% · 하행 베이스 0.4%
export const DIA_DECAY = 0.4;
/** 화성 모드에서 다이아토닉으로 세는 코드: 역할이 다이아토닉이고, 코드 구성음과 베이스가 모두 그 키의 음계 안(단조는 이끔음도) — 텐션 음은 보지 않음.
 *  Dm7/G·FM7/G는 다이아토닉, D/C·Fm/G·B°7/C는 아님 (2026-11-16) */
export function diatonicIn(q, key) {
  if (q.kind !== "dia" || !key) return false;
  const sc = scaleOf(key);
  if (key.minor) sc.add((keyPc(key) + 11) % 12);
  return q.tones.every(t => t.role !== "chord" || sc.has(t.pc)) && (q.bassPc == null || sc.has(q.bassPc));
}
// 디미니시드·SubV7 비중 (2026-11-16 — 목표 SubV7 약 7.5% · 디미니시드 약 5%, 개연성마다 같게): 패턴이 정하지 않은 자리마다 아래 확률로
//   그 자리에 올 수 있는(점수가 있는) 디미니시드 / SubV7 중에서 점수 비율대로 고름. 저절로 나오는 몫을 빼고 측정해서 맞춘 값. 화성 범위에 들어 있을 때만
export const PICK_ODDS = { dim: { 1: 0.155, 2: 0.065, 3: 0.025 }, subv: { 1: 0.045, 2: 0.035, 3: 0.045 } };
/** 화성 범위로 역할 거르기 (SubV7 단계는 SDM·디미니시드 없이, SDM 단계는 디미니시드 없이) */
export function stageRoles(roles, stage, key) {
  if (stage == null) return roles;
  if (stage === 2) roles = roles.filter(r => r.kind !== "dim" && r.id !== "viio" && r.kind !== "sdm");
  if (stage === 3) roles = roles.filter(r => r.kind !== "dim" && r.id !== "viio");
  // SDM부터 mM7·augM7을 원형 코드 자리의 드문 코드 종류로 (아래 LINE_TYPE)
  if (stage >= 3) roles = roles.map(r => (lineType(r, key) && !r.types.some(t => t[0] === lineType(r, key)) ? { ...r, types: [...r.types, [lineType(r, key), LINE_W]] } : r));
  return roles;
}
// ---------- 화성 모드의 mM7·augM7 (2026-11-16) ----------
// 라인 클리셰 대신: SDM 범위부터 아래 자리의 코드 종류로 드물게(LINE_W), 그리고 같은 근음의 원형 코드와 이웃할 확률을 높임 —
//   앞: 원형 코드(Am7·Am6·Am, CM7·C6·C) 다음 자리가 LINE_FWD로 같은 근음의 mM7·augM7 (Am7 – AmM7)
//   뒤: mM7·augM7 다음 자리가 LINE_BACK으로 같은 근음의 원형 코드 (AmM7 – Am7)
// 자리: mM7 = 장조 IIm7·IIIm7·VIm7 · SDM IVm, 단조 Im·IVm / augM7 = 장조 I·IV, 단조 ♭III·♭VI. 비율은 측정해서 맞춘 값
const LINE_TYPE = { major: { II: "mM7", III: "mM7", VI: "mM7", I: "augM7", IV: "augM7" }, minor: { i: "mM7", iv: "mM7", bIII: "augM7", bVI: "augM7" } };
const LINE_W = 0.012, LINE_FWD = 0.022, LINE_BACK = 0.5;
/** 그 역할 자리에 쓸 mM7·augM7 (없으면 null) */
export function lineType(role, key) {
  if (role.kind === "dia") return LINE_TYPE[key.minor ? "minor" : "major"][role.id] || null;
  return role.kind === "sdm" && role.id === "iv" && !key.minor ? "mM7" : null;
}
/** 바로 앞 코드 q(역할 role)를 보고 이번 자리를 같은 근음의 mM7·augM7 / 원형 코드로 할지 — 코드 종류 id 또는 null */
export function lineNeighbor(q, role, key, rnd) {
  const lt = role && q && q.slash !== "hybrid" && lineType(role, key);
  if (!lt) return null;
  const plain = role.types.filter(t => t[0] !== lt);
  if (q.type === lt) return rnd() < LINE_BACK ? pickBy(plain, t => t[1], rnd)[0] : null;
  return plain.some(t => t[0] === q.type) && rnd() < LINE_FWD ? lt : null;
}
const STREAM_ENVS = new Map();
/** 화성 모드의 키 env — 묶음이 바뀌어도 같은 역할 객체를 쓰게(앞 묶음의 마지막 코드에서 이어 가려고) 캐시 */
export function streamEnv(key, o) {
  const id = key.name + "|" + o.stage + "|" + o.chance;
  if (!STREAM_ENVS.has(id)) STREAM_ENVS.set(id, makeEnv(key, o));
  return STREAM_ENVS.get(id);
}
/**
 * 화성 모드의 코드 8개 (한 묶음).
 * @param h      { stage 0~5, chance 1~3, tension, slash, tenUp·slashUp(비중 높이기), key: 고정 키(없으면 키 고정 Off) }
 * @param state  이어 가기 상태 { key, since(이 키에서 지난 코드 수), before(앞 묶음의 마지막 코드), count(지금까지 낸 코드 수) } — 이 함수가 바꿈. 처음엔 {}
 * @returns [q × 8]
 */
export function harmonyPhrase(h, state, rnd = Math.random) {
  const N = 8;
  if (h.key) state.key = h.key;
  if (!state.key || (h.key && !sameKey(state.key, h.key))) { state.key = h.key || chooseKey(rnd, 1); state.since = 0; state.before = null; }
  const keys = [state.key], at = [];
  let since = state.since || 0;
  for (let n = 0; n < N; n++) {
    if (!h.key && n > 0 && since >= MOD_MIN && rnd() < MOD_ODDS) { keys.push(nextKey(keys.at(-1), [keys.at(-1)], rnd)); since = 0; }
    at.push(keys.length - 1); since++;
  }
  const count = state.count || 0;
  const slots = Array.from({ length: N }, (_, n) => [{ len: 4, start: 0, strong: (count + n) % 2 === 0 }]);
  const o = { tension: h.tension, slash: h.slash, tenUp: !!h.tenUp, slashUp: !!h.slashUp, level: STAGE_LEVEL[h.stage], stage: h.stage, chance: h.chance, stream: { keys, at, before: state.before || null, diaRun: state.diaRun || 0 } };
  const g = generateGrammar(o, slots, rnd);
  const chords = g.chords.flat();
  let diaRun = state.diaRun || 0;
  chords.forEach((q, n) => { diaRun = diatonicIn(q, keys[at[n]]) ? diaRun + 1 : 0; });
  Object.assign(state, { key: keys[at[N - 1]], since, before: chords[N - 1], count: count + N, diaRun });
  return chords;
}
