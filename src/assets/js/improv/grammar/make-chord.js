// ===== 코드 초견 코드진행 문법 — 역할을 실제 코드 이름으로 (순수 함수) =====
// 고른 역할(예: V)을 코드 종류·텐션·7alt를 붙인 코드(예: G7(♭9))로 만듦. 철자·구성음은 엔진(core/engine.js)이 정함.
//   하이브리드 코드(F/G, B°7/G 등), 베이스 라인(분수코드 — 전위형 베이스가 순차로 이어지게), 개연성 3의 뜬금없는 코드(surprise)
import { Engine } from "../../core/engine.js";
import { iv, pickBy } from "./util.js";
import { tidy, spell, keyPc } from "./chord-functions.js";
import { isDominant, MINORISH } from "./next-chord.js";
import { STAGE_DIM } from "./harmony-mode.js";

// ---------- 코드 만들기 ----------
const BASS = { "3": null, "5": null, b7: [10, 7], "7": [11, 7], "6": [9, 6] };
/** 코드 종류의 3음·5음 (근음에서 반음 수) — 전위형 베이스를 코드 구성음으로 (m7(♭5)의 5음은 ♭5: Am7(♭5)/E♭, 2026-11-13 버그 수정) */
const thirdOf = typeId => (MINORISH.includes(typeId) || /^dim/.test(typeId) ? 3 : 4);
const fifthOf = typeId => (/^(m7b5|dim)/.test(typeId) ? 6 : /^aug/.test(typeId) ? 8 : 7);

// ---------- 하이브리드 코드 (2026-11-13) ----------
// 모양: [위 코드 근음이 베이스에서 위로 몇 반음, 도수, 위 코드 종류, 비율] — 베이스 = 그 자리 코드의 근음(무작위 코드 모드 slash.js HYBRIDS와 같은 모양)
// 서스 도미넌트형 (베이스 = 도미넌트 근음): IV/V(F/G) IVM7/V IIm7/V(Dm7/G) IVm/V IIm7(♭5)/V IIm/V(Am/D형)
const SUS_HYBRIDS = [[10, 7, "maj", 3, "IV/V"], [10, 7, "M7", 1.5], [7, 5, "m7", 1], [10, 7, "min", 0.7], [7, 5, "m7b5", 0.25], [7, 5, "min", 0.25]];
// 페달형 (베이스 = 토닉·IV 근음): 리디안 II/I(D/C) · V/I(G/C) · dim7(D°7/C · B°7/C)
const PEDAL_HYBRIDS = [[2, 2, "maj", 2], [7, 5, "maj", 2], [2, 2, "dim7", 0.5], [11, 7, "dim7", 0.5]];
// 화성 모드 (2026-11-16): 하이브리드로 바꾸는 확률 20% — SDM부터 서스 도미넌트형(V7·세컨더리 자리) · D/C·G/C(토닉·IV 자리),
//   Diminished부터 dim7 페달형(토닉·IV 자리 D°7/C·B°7/C, 장조 IIm7·VIm7 자리 C♯°7/D·E°7/D · G♯°7/A·B°7/A)과
//   도미넌트 7(♭9) 대체(G 위의 dim7 — B°7/G 2 : A♭°7/G 1 : F°7/G 0.5 : D°7/G 0.5, 서스 도미넌트형과 합쳐 그 비율의 절반 몫으로)
const HARMONY_SWAP = 0.2;
const DIM_PEDAL = [[11, 7, "dim7", 2], [2, 2, "dim7", 1]];   // 목표 코드의 이끔음 dim7을 그 근음 위에 (C♯°7/D — 철자만 다른 E°7/D)
const DOM_DIM = [[4, 3, "dim7", 1], [1, 2, "dim7", 0.5], [10, 7, "dim7", 0.25], [7, 5, "dim7", 0.25]];   // G7(♭9) = B°7/G · A♭°7/G · F°7/G · D°7/G
/** V7sus4 자리가 하이브리드가 될 확률과 모양: 1 IV/V만 40% · 2 서스 도미넌트형 6종 30% · 3 20% · 4~6 IV/V를 뺀 5종 20% */
const susHybrids = level => (level <= 1 ? SUS_HYBRIDS.slice(0, 1) : level >= 4 ? SUS_HYBRIDS.slice(1) : SUS_HYBRIDS);
const SUS_HYBRID_ODDS = { 1: 0.4, 2: 0.3, 3: 0.2 };
/** V7·세컨더리 도미넌트 자리(서스 도미넌트형), 토닉·IV 자리(페달형)가 하이브리드로 바뀔 확률: 3 0% · 4 2% · 5~6 5% */
const SWAP_ODDS = { 4: 0.02, 5: 0.05, 6: 0.05 };

/** 하이브리드 코드 하나 — 베이스는 role의 근음 */
function makeHybrid(role, shapes, o, rnd) {
  const [semi, deg, type] = pickBy(shapes, h => h[3], rnd);
  // dim7 모양은 구성음의 겹변화표를 허용 (A♭°7/G = A♭ C♭ E𝄫 G𝄫 — 기호에는 안 보임, 2026-11-16)
  const q = makeChord({ ...role, root: spell(role.root, semi, deg), sus: false }, type, null, { ...o, tension: "off", loose: type === "dim7" }, rnd);
  return q && Object.assign(q, { bass: role.root.name, bassPc: role.root.pc, slash: "hybrid", why: "hybrid", symbol: q.symbol + "/" + role.root.name });
}

// ---------- 베이스 라인 (분수코드, 2026-11-13) ----------
// 화성(역할·코드 종류)을 다 정한 뒤 베이스 라인을 따로 다듬음 — "몇 %가 분수코드" 같은 목표는 없음.
// 용법이 있는 전위형(난이도 1부터, 2전위 포함): 경과(앞·뒤 베이스와 같은 방향으로 순차) · 같은 코드 안의 전위(C – C/G) · 종지 6/4(C/G – G7) · 페달(앞 베이스 유지: C – F/C)
//   개연성에 따라 그 자리에서 쓸 확률 높음 70% · 중간 50% · 낮음 35%
// 용법이 없는 전위형(낯선 소리): 난이도 2부터 코드마다 3% · 6% · 8% · 10% · 12%
// 지켜야 할 해결: 7음 베이스는 다음 베이스가 반음·온음 아래(페달로 그대로도 됨), 도미넌트의 3음(이끔음) 베이스는 다음 베이스가 반음 위
const USE_ODDS = { 1: 0.7, 2: 0.5, 3: 0.35, 4: 0.7 };   // 4 = 개연성 랜덤의 난이도 0 (그 밖의 랜덤은 RANDOM_INV) — 2026-11-17, 빠져 있어서 0%였음
const FREE_ODDS = { 2: 0.03, 3: 0.06, 4: 0.08, 5: 0.1, 6: 0.12 };
const RANDOM_INV = 0.2;   // 개연성 랜덤: 용법·해결과 상관없이 코드마다 20%
// 화성 모드 [더보기]의 분수코드 비중 높이기(o.slashUp, 2026-11-16): 용법 있는 전위형 95% · 용법 없는 전위형 25%(세컨더리부터) · 하이브리드로 바꾸는 확률 60%(SDM부터)
const UP_USE = 0.95, UP_FREE = 0.25, UP_SWAP = 0.6;
const hasMinor7 = typeId => /^(dom7|dom9|dom13|m7|m9|m11|m7b5|7sus4)$/.test(typeId);

// 텐션 (2026-11-13) — 출제 설정의 텐션 옵션을 켰을 때만, 코드 진행 난이도에 따라:
//   텐션이 붙는 비율(붙일 수 있는 코드 중): 0·1·2 10% · 3 15% · 4 20% · 5 40% · 6 60% (난이도 0의 "8마디에 하나까지"는 2026-11-17에 없앰)
//   괄호 안 텐션 2개: 옵션이 '최대 2개'·HARD이면 어느 난이도든 (2026-11-17 — 예전엔 3부터) — 텐션이 붙는 코드 중 0~3 10% · 4 20% · 5 30% · 6 47%
//     m7(♭5)는 ♭5가 이미 괄호에 있어서 텐션을 붙이면 괄호 안 2개 → '2개'가 뽑혔을 때만 m7(♭5,9)·m7(♭5,11)·m7(♭5,♭13)
//   난이도 0·1은 조의 음계 음(단조는 자연단음계)인 텐션만 — G7(9)·G7(13)은 되고 G7(♭9)는 안 됨, 7alt는 난이도 4부터(아래)
//   텐션 코드(HARD — M9·13·m11 …): 어느 난이도든(2026-11-17, 예전엔 3부터), 텐션이 붙는 코드 중 0~3 5% · 4 10% · 5 20% · 6 50%. 괄호 텐션은 '2개'가 뽑혔을 때만 하나 더(CM9(13))
const TEN_ODDS = { 0: 0.1, 1: 0.1, 2: 0.1, 3: 0.15, 4: 0.2, 5: 0.4, 6: 0.6 };
const TWO_ODDS = { 0: 0.1, 1: 0.1, 2: 0.1, 3: 0.1, 4: 0.2, 5: 0.3, 6: 0.47 };
const HARD_ODDS = { 0: 0.05, 1: 0.05, 2: 0.05, 3: 0.05, 4: 0.1, 5: 0.2, 6: 0.5 };
const ALT_ODDS = { 4: 0.1, 5: 0.3, 6: 0.5 };
const AUG7_ODDS = 0.3;    // 7(♭13) → aug7
const FLAT5_ODDS = 0.3;   // HARD: ♭13 → ♯5, ♯11 → ♭5
// 화성 모드(무작위 코드 모드, o.stage)는 화성 범위와 상관없이 (2026-11-16 — 무작위 코드라 8마디보다 자주):
//   텐션이 붙는 비율 35% · 그중 괄호 안 2개 40%('최대 2개'·HARD) · HARD 텐션 코드 25%(다이아토닉부터)
//   HARD 7alt(SubV7부터): 마이너로 해결하는 도미넌트 7(SubV7·모달 도미넌트 제외)은 텐션 대신 바로 25%, 그 밖에는 alt 조건이 맞으면 35%
//   다이아토닉 범위(난이도 1)는 지금처럼 조의 음계 음인 텐션만
//   [더보기]의 텐션 비중 높이기(o.tenUp): 텐션 75% · HARD 텐션 코드 35% · 마이너로 해결하는 도미넌트 7의 7alt 50% (2개·그 밖 7alt는 같음)
const H_TEN = 0.35, H_TWO = 0.4, H_HARD = 0.25, H_ALT = 0.35, H_ALT_MINOR = 0.25;
const UP_TEN = 0.75, UP_HARD = 0.35, UP_ALT_MINOR = 0.5;

/**
 * 역할 + 코드 종류 → 엔진 코드 (q). 텐션은 위 규칙대로, 베이스("3" 등)가 있으면 분수코드.
 * o.scale = 조의 음계 pc 집합(난이도 0·1의 텐션 거르기용)
 * @returns q 또는 null(엔진이 쓰지 않는 철자)
 */
export function makeChord(role, typeId, bass, o, rnd) {
  let type = Engine.BY_ID[typeId];
  let tens = [], alt = false;
  const level = o.level ?? 6;
  // 텐션 (7화음만). 마이너로 해결하는 도미넌트는 ♭9·♯9·♭13, 메이저로 해결하면 9·13·♯11·♭9
  const H = o.stage != null;   // 화성 모드 (위 H_TEN 등)
  const twoOk = o.tension === "2" || o.tension === "hard";
  const must = o.must;   // 8마디 보장(ensureTension)이 다시 만들 때: "1" 텐션 · "2" 괄호 안 2개 · "hard" 텐션 코드
  const two = twoOk && (must === "2" || rnd() < (H ? H_TWO : TWO_ODDS[level] || 0));   // 이 코드는 괄호 안 2개까지
  const canTen = type.seventh && !role.sus && typeId !== "dim7" && typeId !== "mM7" && (typeId !== "m7b5" || two);
  // 화성 모드 HARD: 마이너로 해결하는 도미넌트 7은 텐션 대신 바로 7alt (위 H_ALT_MINOR)
  if (H && o.tension === "hard" && o.stage >= 2 && typeId === "dom7" && !role.sus && !role.lyd && role.targetMinor && rnd() < (o.tenUp ? UP_ALT_MINOR : H_ALT_MINOR)) alt = true;
  else if (o.tension !== "off" && canTen && (must || rnd() < (H ? (o.tenUp ? UP_TEN : H_TEN) : TEN_ODDS[level] ?? 0.6))) {
    {
      let pool = type.ten.slice();
      // SubV7·모달 도미넌트 7은 리디안 도미넌트(9·♯11·13)
      if (typeId === "dom7") pool = pool.filter(t => (role.lyd ? ["9", "#11", "13"] : role.targetMinor ? ["b9", "#9", "b13"] : ["9", "13", "#11", "b9"]).includes(t));
      if (level <= 1 && o.scale) pool = pool.filter(t => o.scale.has((role.root.pc + Engine.TEN[t][0]) % 12));
      const n = two && type.maxTen !== 1 ? 2 : 1;   // m7(♭5)는 텐션 1개 = 괄호 안 2개
      while (tens.length < n && pool.length) {
        const t = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
        if (tens.every(u => Engine.TEN[u][1] !== Engine.TEN[t][1])) tens.push(t);
      }
      tens.sort((p, q) => Engine.TEN_ORDER.indexOf(p) - Engine.TEN_ORDER.indexOf(q));
      // HARD: 9·13·11을 텐션 코드 이름으로 (M7+9 → M9, 7+13 → 13, m7+11 → m11 …), 텐션 코드는 추가 텐션 1개까지
      if (o.tension === "hard" && (must === "hard" || rnd() < (H ? (o.tenUp ? UP_HARD : H_HARD) : HARD_ODDS[level] || 0))) {
        const conv = { M7: [["13", "M13"], ["9", "M9"]], m7: [["11", "m11"], ["9", "m9"]], dom7: [["13", "dom13"], ["9", "dom9"]] }[typeId] || [];
        const hit = conv.find(([t]) => tens.includes(t));
        if (hit) { type = Engine.BY_ID[hit[1]]; tens = tens.filter(t => t !== hit[0] && (hit[0] !== "13" || t !== "9")).slice(0, 1); }
      }
      // 7alt (2026-11-13): 난이도 4부터, 텐션이 alt 조건(♭9·♯9·♭13 중 하나 이상, 9·13 없음)이면 4 10% · 5 30% · 6 50% (HARD면 +10%)
      const altOk = type.id === "dom7" && tens.some(t => ["b9", "#9", "b13"].includes(t)) && !tens.some(t => ["9", "13"].includes(t));
      if (altOk && (H && o.tension === "hard" ? o.stage >= 2 && rnd() < H_ALT : level >= 4 && rnd() < ALT_ODDS[Math.min(level, 6)] + (o.tension === "hard" ? 0.1 : 0))) { alt = true; tens = []; }
      // aug7 (2026-11-15): 도미넌트 7에 ♭13 하나만 붙었으면 30%로 aug7(진행의 기호 표기에 따라 aug7 또는 +7) — 텐션 옵션이 켜져 있으면 난이도 상관없이
      if (!alt && type.id === "dom7" && tens.length === 1 && tens[0] === "b13" && rnd() < AUG7_ODDS) { type = Engine.BY_ID.aug7; tens = []; }
      // HARD에서만 ♯5·♭5 표기 (2026-11-15): 도미넌트 계열(7·9·13)에 ♭13·♯11 중 하나만 있으면 30%로 ♭13 → ♯5, ♯11 → ♭5 (둘 다 있으면 그대로)
      if (!alt && o.tension === "hard" && type.dominant) {
        const swaps = [["b13", "#5"], ["#11", "b5"]].filter(([a]) => tens.includes(a));
        if (swaps.length === 1 && rnd() < FLAT5_ODDS) {
          tens = tens.map(t => (t === swaps[0][0] ? swaps[0][1] : t));
          tens.sort((p, q) => Engine.TEN_ORDER.indexOf(p) - Engine.TEN_ORDER.indexOf(q));
        }
      }
    }
  }
  const m = type.std[0].match(/^(.*)\((.*)\)$/);
  const head = alt ? "7alt" : m ? m[1] : type.std[0];
  const items = alt ? [] : (m ? m[2].split(",") : []).concat(tens.map(Engine.tenText));
  const q = Engine.rebuild({ l: role.root.l, a: role.root.a, type: type.id, tens, alt, head, items }, { optE: true, loose: !!o.loose });
  if (!q) return null;
  q.rootName = role.root.name; q.symbol = q.rootName + q.label;   // 철자 정리(tidy)한 근음 이름으로
  q.bassPc = q.rootPc;
  if (bass && o.slash) {
    const [semi, deg] = bass === "3" ? [thirdOf(type.id), 3] : bass === "5" ? [fifthOf(type.id), 5] : BASS[bass];
    const b = spell(role.root, semi, deg);
    // 베이스가 실제 구성음일 때만 (7alt는 완전5도가 없어 G7alt/D가 되면 틀린 코드 — 그때는 기본형으로)
    if (q.tones.some(t => t.pc === b.pc)) Object.assign(q, { bass: b.name, bassPc: b.pc, slash: "inv", symbol: q.symbol + "/" + b.name });
  }
  return q;
}

/**
 * 역할을 코드로 (기본형): 코드 종류를 비율대로. 분수코드 허용이면 V7sus4 자리·(난이도 4부터) 도미넌트·토닉·IV 자리를 가끔 하이브리드로.
 * 전위형은 여기서 붙이지 않음 — bassLine이 진행을 다 만든 뒤에. forced = 패턴이 정한 { type, bass }(라인 클리셰)
 */
export function realize(role, o, rnd, forced) {
  const typeId = forced?.type || pickBy(role.types, t => t[1], rnd)[0];
  const h = forced ? null : hybridFor(role, o, rnd);
  if (h !== null) return h || null;
  const q = makeChord(role, typeId, forced?.bass || null, o, rnd);
  if (q?.bass) q.why = "pattern";
  return q;
}

/** 이 역할 자리를 하이브리드로 바꿀지 — 하이브리드 q(철자가 안 되면 undefined/false) 또는 null(바꾸지 않음) */
export function hybridFor(role, o, rnd) {
  if (!o.slash) return null;
  const hyb = (...a) => makeHybrid(...a) || false;   // 철자가 안 되는 하이브리드는 false — realize가 null을 돌려 다시 뽑게(예전 그대로)
  if (role.sus && rnd() < (SUS_HYBRID_ODDS[o.level] ?? 0.2)) return hyb(role, susHybrids(o.level), o, rnd);
  const harmony = o.stage != null, dims = harmony && o.stage >= STAGE_DIM;   // 화성 모드 (위 HARMONY_SWAP)
  const swap = harmony ? (o.stage >= 3 ? (o.slashUp ? UP_SWAP : HARMONY_SWAP) : 0) : SWAP_ODDS[o.level] || 0;
  if (swap && rnd() < swap) {
    if (isDominant(role) && !role.sus && (role.id === "V" || role.kind === "sec")) return hyb(role, dims ? [...susHybrids(o.level), ...DOM_DIM] : susHybrids(o.level), o, rnd);
    if (role.kind === "dia" && ["I", "i", "IV", "iv"].includes(role.id)) return hyb(role, harmony && !dims ? PEDAL_HYBRIDS.filter(h => h[2] !== "dim7") : PEDAL_HYBRIDS, o, rnd);
    if (dims && role.kind === "dia" && ["II", "VI"].includes(role.id)) return hyb(role, DIM_PEDAL, o, rnd);
  }
  return null;
}

const step = (a, b) => { const d = iv(a, b); return d === 1 || d === 2 ? 1 : d === 10 || d === 11 ? -1 : 0; };   // 순차 상행 1 · 하행 -1 · 아니면 0

/** 전위형 후보: [베이스 종류, 근음에서 반음, 도수] — sus는 3음 없음, M7의 7음 베이스(CM7/B)·6음 베이스는 부딪혀서 안 씀, dim7·aug는 전위 안 함 */
export function inversionsOf(q) {
  const t = q.type;
  if (q.alt || /^(dim7|aug)/.test(t)) return [];
  const list = [];
  if (!/sus/.test(t)) list.push(["3", thirdOf(t), 3]);
  list.push(["5", fifthOf(t), 5]);
  if (hasMinor7(t)) list.push(["b7", 10, 7]);
  return list;
}

/** 이 베이스(전위형)가 다음 베이스에 요구하는 해결 — 지키면 true */
function resolves(kind, role, bass, next) {
  if (kind === "b7") return next === bass || step(bass, next) === -1;          // 7음 베이스: 아래로 순차 (페달이면 그대로)
  if (kind === "3" && role && isDominant(role)) return iv(bass, next) === 1;    // 도미넌트의 이끔음 베이스: 반음 위로
  return true;
}

/**
 * 베이스 라인 단계: 기본형으로 만든 진행에 전위형을 붙임 (위 설명 참고). 같은 마디의 같은 이름 코드(C – C)는 반드시 전위형으로 바꿈.
 * @param chords  [q] 진행 순서대로 (q.roleObj = 역할), 이 함수가 q를 바꿈
 * @param flat    자리 목록 { bar, idx, len … }
 * @param keys    자리마다 그 키 (페달의 토닉·도미넌트)
 * @param random  개연성 랜덤 — 용법·해결 없이 코드마다 RANDOM_INV
 */
export function bassLine(chords, flat, o, rnd, fits, keys, random = false) {
  if (!o.slash) return;
  const n = chords.length;
  const upper = c => c.rootName + c.label;   // 베이스를 뺀 코드 이름
  for (let i = 0; i < n; i++) {
    const tonic = keyPc(keys[i]), dominant = (tonic + 7) % 12;
    // 화성 모드(o.stream): 첫 코드의 앞은 앞 묶음의 마지막 코드, 마지막 코드의 뒤는 아직 모름(한 바퀴 돌지 않음)
    const q = chords[i], role = q.roleObj, prev = i ? chords[i - 1] : o.stream?.before || undefined, nextQ = o.stream && i === n - 1 ? { bassPc: NaN } : chords[(i + 1) % n];
    const sameBarPrev = i && flat[i - 1].bar === flat[i].bar ? prev : null;
    const must = !!(sameBarPrev && sameBarPrev.symbol === q.symbol);   // C – C (같은 마디) → 이름이 달라지게
    if (q.bass || !role || /^cliche/.test(q.pattern || "")) continue;   // 하이브리드·라인 클리셰는 그대로
    const prevBass = prev ? prev.bassPc : null, next = nextQ.bassPc;
    // 앞 코드의 전위가 이 코드의 베이스에 기대고 있으면(7음·이끔음 해결, 경과 베이스의 방향) 그걸 깨는 전위는 안 됨
    const before2 = i >= 2 ? chords[i - 2] : null;
    const prevNeeds = b => !prev || prev.slash !== "inv" || random ||
      (resolves(prev.invKind, prev.roleObj, prev.bassPc, b) && (prev.why !== "passing" || (before2 && step(before2.bassPc, prev.bassPc) === step(prev.bassPc, b))));
    const opts = inversionsOf(q).map(([kind, semi, deg]) => ({ kind, semi, deg, pc: (q.rootPc + semi) % 12 }))
      .filter(x => q.tones.some(t => t.pc === x.pc) && prevNeeds(x.pc) && (random || resolves(x.kind, role, x.pc, next)));
    let pick = null;
    if (random) {
      if (opts.length && (must || rnd() < RANDOM_INV)) pick = { ...opts[Math.floor(rnd() * opts.length)], why: "random" };
    } else {
      const uses = [];
      for (const x of opts) {
        if (prevBass != null && step(prevBass, x.pc) && step(prevBass, x.pc) === step(x.pc, next)) uses.push({ ...x, why: "passing" });
        else if (prev && upper(prev) === upper(q)) uses.push({ ...x, why: "same" });   // 같은 코드 안의 전위 (C – C/G)
        else if (o.level === 0) continue;   // 난이도 0: 순차 베이스와 같은 코드 안의 전위만 (2026-11-15)
        else if (x.kind === "5" && /^(I|i)$/.test(q.role) && isDominant(nextQ.roleObj || {}) && nextQ.rootPc === x.pc) uses.push({ ...x, why: "cad64" });
        // 페달: 토닉 베이스를 유지(C – F/C), 또는 도미넌트 베이스를 유지하고 다음도 그 베이스(G – C/G – G7)
        else if (prevBass === x.pc && (x.pc === tonic || (x.pc === dominant && next === dominant))) uses.push({ ...x, why: "pedal" });
      }
      if (must && opts.length) pick = (uses.length ? uses : opts.map(x => ({ ...x, why: "same" })))[Math.floor(rnd() * (uses.length || opts.length))];
      else if (uses.length && rnd() < (o.slashUp ? UP_USE : USE_ODDS[o.chance] || 0)) pick = uses[Math.floor(rnd() * uses.length)];
      else if (opts.length && rnd() < (o.slashUp && o.stage >= 1 ? UP_FREE : FREE_ODDS[o.level] || 0)) pick = { ...opts[Math.floor(rnd() * opts.length)], why: "free" };
    }
    if (!pick) continue;
    const b = spell(role.root, pick.semi, pick.deg);
    const inv = { ...q, bass: b.name, bassPc: b.pc, slash: "inv", invKind: pick.kind, why: pick.why, symbol: q.symbol + "/" + b.name };
    // 긴 코드 자리 규칙: 이 마디의 다른 코드(앞·뒤 모두 — 화성은 이미 다 정해짐)와 함께 검사
    const barOthers = chords.filter((_, k) => k !== i && flat[k].bar === flat[i].bar);
    if (!fits(inv, flat[i], barOthers)) continue;
    if (sameBarPrev && sameBarPrev.symbol === inv.symbol) continue;
    Object.assign(q, inv);
  }
}

/** 개연성 3의 "뜬금없는" 코드: 아무 근음의 dim7(어센딩처럼) 또는 도미넌트 7(완전5도 아래로 가려 함) */
export function surprise(rnd, level) {
  const r0 = Math.floor(rnd() * 12);
  const root = tidy(Engine.spellTone({ l: 0, a: 0 }, r0, [1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 7, 7][r0]));   // C D♭ D E♭ E F G♭ G A♭ A B♭ B
  return level >= 3 && rnd() < 0.5   // dim7은 난이도 3부터
    ? { id: "surprise", root, types: [["dim7", 1]], kind: "surprise", fn: "D", target: (r0 + 1) % 12, dimKind: "asc" }
    : { id: "surprise", root, types: [["dom7", 1]], kind: "surprise", fn: "D", target: (r0 + 5) % 12 };
}
