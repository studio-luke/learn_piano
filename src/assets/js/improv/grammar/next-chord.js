// ===== 코드 초견 코드진행 문법 — 다음 코드 고르는 기준 (순수 함수) =====
// 지금 코드 다음에 무엇이 올지 매기는 것들. 실제로 하나씩 뽑는 반복은 eight-bars.js(attempt)에 있음.
//   점수: 도미넌트 해결·위종지, 근음 이동(MOTION), 유사 5도, 기능 진행(transition), 자기 자신 반복
//   패턴: 대중적 진행을 통째로(개연성 1·2), 라인 클리셰, 개연성별 온도(TEMPERATURE)
//   박 위치: 마디 안 자리의 강약(strong — progression.js도 씀)
import { iv } from "./util.js";
import { DEG_ID, byDeg, baseId } from "./chord-functions.js";

// ---------- 점수 ----------
// 모달 인터체인지의 도미넌트 7(modalDom)과 단조 Vm7(weak)은 도미넌트 해결 규칙에서 뺌
export const isDominant = r => r.fn === "D" && r.kind !== "dim" && !(r.kind === "dia" && r.id === "viio") && !r.weak;
const isBorrowed = r => r.kind === "sdm" || r.kind === "modal";

/**
 * 도미넌트 7 다음의 위종지 점수 (도미넌트 근음 기준 위로 잰 간격 → 점수, G7 기준 — 2026-11-11, 2026-11-13):
 * Am7 +2 m7 30 · Em7 +9 m7 20 · FM7 +10 M7 15 · A♭M7 +1 M7 10 · D♭M7 +6 M7 7.5 · B♭M7 +3 M7 7.5 · A7 +2 7 7 · E♭M7 +8 M7 5
 * 그 조에 없는 코드는 후보가 아니므로 모달(A♭M7 등)은 난이도 3·4부터
 */
const DECEPTIVE = [[2, "m", 30], [9, "m", 20], [10, "M", 15], [1, "M", 10], [6, "M", 7.5], [3, "M", 7.5], [2, "7", 7], [8, "M", 5]];
export const MINORISH = ["min", "m7", "m6", "madd9", "m7b5", "mM7", "m9", "m11", "m69"];
const quality = typeId => (MINORISH.includes(typeId) ? "m" : ["dom7", "7sus4", "dom9", "dom13"].includes(typeId) ? "7" : "M");

/**
 * 근음 이동 점수 (docs §3 — "그 밖"의 고정값 대신, 2026-11-13 조정 A):
 * 완전5도 하행 2 · 반음·온음 1.6 · 3도 하행 1.2 · 3도 상행 0.8 · 완전5도 상행 0.7 · 증4도 0.5, 다이아토닉 밖 코드는 절반.
 * 어그질러리 디미니시드는 같은 근음 다음에만. 난이도 3부터 증4도는 유사 5도(pseudoFifth) 점수와 큰 쪽
 */
export const MOTION = { 0: 1, 5: 2, 1: 1.6, 2: 1.6, 10: 1.6, 11: 1.6, 8: 1.2, 9: 1.2, 3: 0.8, 4: 0.8, 7: 0.7, 6: 0.5 };
function motion(a, b, roles, ctx) {
  if (b.dimKind === "aux" && b.root.pc !== a.root.pc) return 0;
  const s = MOTION[iv(a.root.pc, b.root.pc)] * (b.kind === "dia" ? 1 : 0.5);
  return Math.max(s, pseudoFifth(a, b, roles, ctx));
}

/**
 * 유사 5도 (증4도 근음 진행, 난이도 3부터 — docs 11-6): 두 코드가 도미넌트 7이 아니고, 도착 코드가 M7·m7, 공통음이 있고,
 * 코드스케일의 다른 음이 3개 이하 → 완전5도 하행 점수의 70%(개연성 1은 30%). 도착이 빌린 코드면 그 코드의 나오는 배율도 곱함
 */
export const CHORD = { M7: [0, 4, 7, 11], "6": [0, 4, 7, 9], maj: [0, 4, 7], m7: [0, 3, 7, 10], m6: [0, 3, 7, 9], min: [0, 3, 7], mM7: [0, 3, 7, 11], m7b5: [0, 3, 6, 10], dom7: [0, 4, 7, 10] };
const tonesOf = r => (CHORD[r.types[0][0]] || []).map(x => (r.root.pc + x) % 12);
function pseudoFifth(a, b, roles, ctx) {
  if (ctx.level < 3 || iv(a.root.pc, b.root.pc) !== 6 || !a.scale || !b.scale) return 0;
  if (isDominant(a) || a.modalDom || !["M7", "m7"].includes(b.types[0][0])) return 0;
  if (!tonesOf(a).some(x => tonesOf(b).includes(x)) || [...a.scale].filter(x => !b.scale.has(x)).length > 3) return 0;
  const fifth = roles.find(r => r.kind === "dia" && r.root.pc === (a.root.pc + 5) % 12);
  const f = fifth ? transition(a, fifth, roles, ctx) : MOTION[5];
  return (ctx.chance === 1 ? 0.3 : 0.7) * f * (isBorrowed(b) ? b.entry || 0.3 : 1);
}

/**
 * 지금 역할 a 다음에 역할 b가 올 점수 (박 위치·개연성 보정 전).
 * 도미넌트: 해결 65 · 위종지(DECEPTIVE) · 지연 해결 몫 · 새 II-V의 II · 그 밖 근음 이동 점수 (docs §4)
 */
export function transition(a, b, roles, ctx) {
  // 자기 자신으로: 아주 낮게 (2026-11-13 — 같은 마디 안에서는 이름이 달라야 함: C → C/G·CM7 → C6은 되고 C → C는 안 됨)
  if (a === b) return SELF;
  const base = ctx.table;
  // 디미니시드 다음: 목표로 85 · 다른 디미니시드 5 · 공통음 3개 도미넌트(근음 -4·-1·+2·+5) 2 (2026-11-13)
  if (a.kind === "dim") {
    if (a.dimKind === "aux") return b.root.pc === a.root.pc && b.kind === "dia" ? 90 : 1;
    if (b.root.pc === a.target && b.kind === "dia") return 85;
    if (b.kind === "dim") return 5;
    if (isDominant(b) && [8, 11, 2, 5].includes(iv(a.root.pc, b.root.pc))) return 2;
    return motion(a, b, roles, ctx);
  }
  // II-minor 다음: 자기 도미넌트 85 (난이도 3부터는 70 + 그 도미넌트의 SubV7 15 — Dm7 → D♭7)
  if (a.kind === "ii" || a.iiOf) {
    const dom = a.kind === "ii" ? [a.dominant] : a.iiOf;
    const subOf = id => "subv/" + ctx.byId[id]?.targetId;
    if (dom.includes(b.id)) return a.kind === "ii" ? (ctx.byId[subOf(a.dominant)] ? 70 : 85) : Math.max(base[baseId(a.id)]?.[baseId(b.id)] || 0, 10) * 1.5;
    if (b.kind === "subv" && dom.some(id => subOf(id) === b.id)) return a.kind === "ii" ? 15 : 3;
    if (a.kind === "ii") return motion(a, b, roles, ctx);
  }
  // 도미넌트 다음
  if (isDominant(a)) {
    if (a.sus && b.id === "V" && b.root.pc === a.root.pc) return ctx.chance === 1 ? 40 : 6;   // V7sus4 → V7 (개연성 1이면 V7·I만)
    if (a.sus && ctx.chance === 1 && b.root.pc !== a.target) return 0.2;
    // 해결: 목표 근음의 코드끼리 65를 나눔 — 빌린 코드(G7 → Cm7)는 6.5만
    if (b.root.pc === a.target && !b.sus && b.kind !== "dim") return isBorrowed(b) ? 6.5 : 65 / ctx.count(r => r.root.pc === a.target && !r.sus && r.kind !== "dim" && !isBorrowed(r));
    // Extended Dominant를 SubV7로: 목표에서 다시 5도 아래로 갈 도미넌트 대신 그 SubV7 (E7 → E♭7 → D7)
    if (b.kind === "subv" && b.target === (a.target + 5) % 12) return 10;
    const dec = DECEPTIVE.find(([gap, q]) => gap === iv(a.root.pc, b.root.pc) && q === quality(b.types[0][0]) && b.kind !== "dim");
    if (dec) return dec[2];
    if (b.kind === "ii" || b.iiOf) return 5 / 3;
    if (b.kind === "dia" && b.fn !== "D") return 8 / 4;   // 지연 해결 몫 (다음에 원래 목표가 오도록 ctx.pending)
    return motion(a, b, roles, ctx);
  }
  // 빌린 코드(서브도미넌트 마이너·모달) 다음: ROWS에 있으면 그 점수, 없으면 다이아토닉은 근음 이동 점수
  // (ROWS가 없는 빌린 코드는 빌려 온 조의 표 × 1.5 — 원래 조로 돌아가는 쪽에 가산)
  if (isBorrowed(a)) {
    const row = ctx.rows[a.id];
    const v = row?.[baseId(b.id)];
    if (v != null) return v;
    if (b.kind === "dia") return row ? motion(a, b, roles, ctx) : 1.5 * (byDeg(a.entryTbl, a.deg, b.deg) ?? 1);
  } else if (b.kind === "dia") return base[baseId(a.id)]?.[baseId(b.id)] ?? 1;
  return enter(a, b, roles, ctx);
}

/**
 * 토닉·서브도미넌트(빌린 코드 포함) 다음에 다이아토닉 밖 코드가 올 점수 (2026-11-13 조정 B — 앞 코드에 따라):
 *   세컨더리 0.3 × (지금 → 그 목표) · SubV7 0.15 × (지금 → 그 목표) · II-minor 0.25 × (지금 → 그 II-V가 도착할 코드), SubV7의 Related II는 0.125 ×
 *   디미니시드(어센딩·디센딩) 0.25 × (지금 → 그 목표) · 어그질러리는 같은 근음 다음에만 1.5
 *   빌린 코드: 배율 × 빌려 온 조 표의 (지금 도수 → 그 도수) 점수 (♭VM7은 0.3 고정), 유사 5도면 그 점수와 큰 쪽
 */
function enter(a, b, roles, ctx) {
  const dia = pc => roles.find(r => r.kind === "dia" && r.root.pc === pc && !r.sus);
  const toward = (t, k) => (t ? k * transition(a, t, roles, ctx) : 0);
  if (b.kind === "sec") return toward(dia(b.target), 0.3);
  if (b.kind === "subv") return toward(dia(b.target), 0.15);
  if (b.kind === "ii") { const d = ctx.byId[b.dominant]; return toward(dia(d.target), d.kind === "subv" ? 0.125 : 0.25); }
  if (b.kind === "dim") {
    if (b.dimKind === "aux") return b.root.pc === a.root.pc ? 1.5 : 0;
    return toward(dia(b.target), 0.25);
  }
  if (isBorrowed(b)) return Math.max(b.fixed ?? b.entry * (byDeg(b.entryTbl, a.deg, b.deg) ?? 1), pseudoFifth(a, b, roles, ctx));
  return motion(a, b, roles, ctx);
}

const SELF = 0.5;   // 자기 자신 (2026-11-13 0.4 → 0.5)
// 난이도 0·1, 분수코드 허용: C – C/E처럼 같은 코드에서 베이스만 바뀌는 진행을 진행의 약 10%에 한 번 (2026-11-15 — 전에는 1~16%로 들쭉날쭉).
// 진행마다 REPEAT_ODDS로 마디 안 두 번째 이후 자리 하나를 골라 앞 코드를 그대로 두고(베이스 라인 단계가 전위형으로 바꿈), 그 밖의 같은 마디 반복은 막음
export const REPEAT_ODDS = 0.1;

// ---------- 패턴 (대중적 진행 — 개연성 1·2에서 통째로) ----------
// 항목: 역할 id, 또는 [역할 id, 코드 종류(없으면 보통대로), 베이스("3"·"5"·"b7"·"7"·"6", 분수코드 허용일 때만)]
export const PATTERNS = {
  major: [
    { name: "1-5-6-4", seq: ["I", "V", "VI", "IV"] },
    { name: "6-4-1-5", seq: ["VI", "IV", "I", "V"] },
    { name: "1-6-4-5", seq: ["I", "VI", "IV", "V"] },
    { name: "1-6-2-5", seq: ["I", "VI", "II", "V"] },
    { name: "4-5-3-6", seq: ["IV", "V", "III", "VI"] },
    { name: "2-5-1", seq: ["II", "V", "I"] },
    { name: "3-6-2-5", seq: ["III", "VI", "II", "V"] },
    { name: "4-5-6", seq: ["IV", "V", "VI"] },
    // 캐논·하행 베이스: 분수코드(G/B 등)는 베이스 라인 단계(bassLine)가 경과 베이스로 붙임 — 패턴에 박아 두지 않음 (2026-11-13)
    { name: "canon", seq: ["I", "V", "VI", "III", "IV", "I", "IV", "V"] },
    { name: "desc-bass", seq: ["I", "V", "VI", "I", "IV", "I", "II", "V"] },
    { name: "sec-chain", seq: ["I", "V/VI", "VI", "V/V", "V"], level: 2 },
    // 난이도 3 (2026-11-13): 플라갈 마이너 · 백도어 · Extended · II – SubV – I
    { name: "plagal-minor", seq: ["IV", "iv", "I"], level: 3 },
    { name: "backdoor", seq: [["iv", "m7"], "bVII7", "I"], level: 3, alt: { seq: [["iv", "m7"], "bVII7sus4", "I"], w: 1 / 3 } },   // 가끔 ♭VII7sus4 (2026-11-28)
    { name: "extended", seq: ["V/VI", "V/II", "V/V", "V", "I"], level: 3 },
    { name: "2-subV-1", seq: ["II", "subv/I", "I"], level: 3 },
    // 난이도 4: 믹솔리디안 · 에올리안 종지
    { name: "mixolydian", seq: ["I", "bVIIM7", "IV", "I"], level: 4 },
    { name: "aeolian", seq: ["I", "bVI", "bVII7", "I"], level: 4 },
    // 난이도 0·1의 머니코드 (2026-11-15) — 위 목록에 없는 것만, 난이도 2부터는 안 씀
    ...["4-3-2-1", "1-5-6-3", "4-1-2-5", "6-2-5-1", "2-5-1-6", "2-4-6-5", "6-3-4-1", "4-2-6-5", "6-4-2-5"].map(n => byDegrees(n, "major")),
  ],
  minor: [
    { name: "andalusian", seq: ["i", "bVII", "bVI", "V"] },
    { name: "minor-2-5-1", seq: ["ii", "V", "i"] },
    { name: "6-7-1", seq: ["bVI", "bVII", "i"] },
    { name: "4-5-1", seq: ["iv", "V", "i"] },
    { name: "minor-2-subV-1", seq: ["ii", "subv/i", "i"], level: 3 },
    { name: "picardy", seq: ["iv", "V", "PicI"], level: 4 },
    // 난이도 1의 단조 머니코드 (2026-11-15) — "5m"은 Vm7
    ...["1-3-4-5", "1-4-7-1", "6-7-1-5m", "4-7-1-5m"].map(n => byDegrees(n, "minor")),
  ],
};
// 난이도 1: 장조 머니코드(난이도 0·1에 쓰는 장조 패턴 전부)를 단조에서도 같은 도수로 — 1 i · 2 ii · 3 ♭III · 4 iv · 5 V · 6 ♭VI (2026-11-15)
PATTERNS.minor.push(...PATTERNS.major.filter(p => !p.level).map(p => ({ name: p.name + "(m)", seq: p.seq.map(id => DEG_ID.minor[DEG_ID.major.indexOf(id)]), maxLevel: 1 })));
/** "6-2-5-1" → 머니코드 패턴 (난이도 0·1만) */
function byDegrees(name, mode) {
  return { name, seq: name.split("-").map(d => (d === "5m" ? "v" : DEG_ID[mode][+d])), maxLevel: 1 };
}

// ---------- 라인 클리셰 (2026-11-13) ----------
// 패턴과 따로: 진행 중에 아래 코드가 뽑히면 그 자리에서 클리셰로 늘어날 수 있음 (마디 첫 박에서 시작).
//   한 마디 안이면 1~7마디 어디서든, 2마디면 1·3·5·7마디, 2마디를 넘으면 1·5마디. 4박 마디의 2박짜리(1박 코드 둘)는 셋째 박에서도.
//   30%는 두 번째 코드(mM7·augM7)부터 시작 — 가장 짧으면 DmM7 – Dm7, m7을 건너뛴 DmM7 – Dm6도. 끝나면 원래 코드(마지막 코드의 역할)의 다음 후보로 이어짐
//   마이너: Im·IVm(단조) · IIm7·VIm7(장조) — 난이도 2부터(2026-11-17: 난이도 0·1에는 mM7·augM7 없음). m – mM7 – m7 – m6,
//     베이스 하행형(m – mM7/7 – m7/♭7 – m6/6)과 윗성부형 반반. 50%는 m7에서 끝남
//   메이저(윗성부형만): I·IV(장조), ♭III·♭VI(단조) — 난이도 2부터. M7 – augM7 – 6 – 7, 50%는 6에서 끝남.
//     7까지 가면 I7은 V7/IV로, IV7은 모달 인터체인지(난이도 4부터)로 이어짐. IV는 난이도 2·3, ♭III·♭VI는 늘 6에서 끝남
export const CLICHE_ODDS = { 1: 0.52, 2: 0.36, 3: 0.19 };   // 클리셰가 될 수 있는 코드가 뽑혔을 때 (개연성별 — 2026-11-13 1.5배쯤 늘림)
export const CLICHE_DEG = { i: 1, iv: 0.5, II: 0.6, VI: 0.6, I: 0.25, IV: 0.35, bIII: 0.35, bVI: 0.35 };   // 도수별 배율 — 마이너 총량은 예전(Im만)과 비슷하게, 메이저는 그 절반쯤
export const CLICHE_LONG = 0.12;   // 2마디를 넘게 걸치면 (코드 개수 최소 등) ×0.12 — 4마디짜리는 드물게 (2026-11-13 — 코드 개수 최소일 때 비율을 낮춤)
export const CLICHE_BAR_EACH = 0.25;   // 코드 둘이 한 마디씩 2마디(코드 개수 최소 등)면 ×0.25

/** 이 역할에서 시작하는 라인 클리셰 { name, items: [[역할 id, 코드 종류, 베이스]…] } 또는 null */
export function clicheFor(role, key, level, rnd) {
  if (role.kind !== "dia") return null;
  const minorDeg = key.minor ? ["i", "iv"] : ["II", "VI"], majorDeg = key.minor ? ["bIII", "bVI"] : ["I", "IV"];
  if (minorDeg.includes(role.id) && level >= 2) {
    const bass = rnd() < 0.5;
    let seq = bass ? [["min"], ["mM7", "7"], ["m7", "b7"], ["m6", "6"]] : [["min"], ["mM7"], ["m7"], ["m6"]];
    if (rnd() < 0.5) seq.pop();
    if (rnd() < CLICHE_SECOND) {
      seq.shift();   // 두 번째 코드부터 (DmM7 – Dm7 …)
      if (seq.length === 3 && rnd() < 1 / 3) seq.splice(1, 1);   // m7을 건너뛴 DmM7 – Dm6도
    }
    return { name: bass ? "cliche-bass" : "cliche-top", items: seq.map(([t, b]) => [role.id, t, b]) };
  }
  if (majorDeg.includes(role.id) && level >= 2) {
    const items = [[role.id, "M7"], [role.id, "augM7"], [role.id, "6"]];
    const seventh = key.minor ? null : role.id === "I" ? "V/IV" : level >= 4 ? "IV7" : null;
    if (seventh && rnd() >= 0.5) items.push([seventh, "dom7"]);
    if (rnd() < CLICHE_SECOND) items.shift();   // 두 번째 코드부터 (C+M7 – C6 …)
    return { name: "cliche-major", items };
  }
  return null;
}
const CLICHE_SECOND = 0.3;   // 두 번째 코드(mM7·augM7)부터 시작 (2026-11-13)
export const PATTERN_ODDS = { 1: 0.7, 2: 0.4, 3: 0.15 };   // 개연성별로 패턴을 통째로 쓸 확률 (docs §5)
export const MONEY_ODDS = { 1: 1, 2: 0.6, 3: 0.3 };   // 난이도 0·1은 머니코드 중심 (2026-11-15)
export const TEMPERATURE = { 1: 0.6, 2: 0.9, 3: 1.3 };

// ---------- 박 위치 ----------
/** 마디 안 자리의 강약: 2+2 강약 · 2+1+1 강강약 · 1+1+2 강약강 · 1+1+1+1 강약강약 · 3+1·1+3 강약. 한 마디 하나면 짝수 마디가 약 */
export function strong(lens, i, bar) {
  if (lens.length === 1) return bar % 2 === 0;
  const k = lens.join("+");
  if (k === "2+1+1") return i < 2;
  if (k === "1+1+2") return i !== 1;
  return i % 2 === 0;
}
