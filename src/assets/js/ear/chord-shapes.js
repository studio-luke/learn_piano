// ===== 청음 연습 — 코드 ① 유명한 보이싱 (순수 함수 → tests/ear-chords.test.js) =====
// 2026-12-03 ear/chords.js에서 나눔 (코드는 옮기기만 했고 출제 결과는 그대로). 쓰는 곳: chords.js voiceOne
// 음역·간격 상수와 stack(쌓기)은 chords.js 것을 씀 — 함수 안에서만 불러서 두 파일이 서로 import해도 괜찮음.
// 이 파일 맨 위(함수 밖)에서 chords.js의 값을 쓰는 코드는 넣지 말 것(불러오는 순서 오류)
import { Engine as E } from "../core/engine.js";
import { UPPER_LOW, MIN_GAP, STACK_HIGH, stack } from "./chords.js";

const mod12 = n => ((n % 12) + 12) % 12;
const pick = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];

// ---------- 유명한 보이싱 (2026-11-26) ----------
// 텐션 허용 + 자리바꿈 허용일 때 그 코드 종류에 모양이 있으면 TEMPLATE_P 비율로 아래 모양 중 하나로 냄(텐션은 모양이 정함 — 답도 그 텐션까지).
// 텐션 없는 모양(m7(♭5) 밀집형)은 자리바꿈 허용만 켜져 있어도. 6(9)·m6(9)는 늘 이 모양으로만(자리바꿈 꺼짐은 3·5·6·9만).
// 이미 검증된 모양이라 배치 규칙(핵심음·간격·단9도)은 따지지 않고 음역(F3~A5)·베이스 간격만 봄.
// 모양 고르기: 묶음(g)을 가중치(GROUP_W)대로 → 그 안에서 똑같이. 도수 글자는 근음에서 위로(아래 음부터 쌓을 순서)
//   v       아래부터 순서대로 앞 음 바로 위에 쌓음
//   ust     어퍼스트럭처: 가이드톤 둘(guides) 중 하나가 맨 아래, 다른 하나는 그 바로 위 자리, 3화음(triad — 근음·3음·5음 순)은
//           자리바꿈 자유로 맨 아래 가이드톤보다 위에서 시작(두 가이드톤 사이에서 시작해도 됨: C7의 E–A–B♭–D–F♯). 가이드톤 중복 허용
export const TEMPLATE_P = 0.4;
const GUIDE_DOM = ["3", "b7"], GUIDE_MAJ = ["3", "7"], GUIDE_MIN = ["b3", "b7"];
export const SHAPES = {
  dom7: [
    { g: "251", v: ["b7", "9", "3", "13"] }, { g: "251", v: ["3", "13", "b7", "9"] },
    { g: "251", v: ["b7", "b9", "3", "13"] }, { g: "251", v: ["3", "b13", "b7", "9"] },
    { g: "251", v: ["b7", "b9", "3", "b13"] }, { g: "251", v: ["3", "b13", "b7", "b9"] },
    { g: "#9", v: ["3", "b13", "b7", "#9"] }, { g: "#9", v: ["b7", "#9", "3", "b13"] },
    { g: "4th", v: ["b7", "3", "13", "9"] }, { g: "4th", v: ["b7", "3", "b13", "b9"] }, { g: "4th", v: ["b7", "3", "13", "9", "5"] },
    { g: "dim", v: ["3", "5", "b7", "b9"] },                                   // 7(♭9) 디미니시형 — 근음 위 dim7 모양
    { g: "ust", guides: GUIDE_DOM, triad: ["9", "#11", "13"] },              // C7 + D   → C7(9,♯11,13)
    { g: "ust", guides: GUIDE_DOM, triad: ["#9", "5", "b7"] },               // C7 + E♭  → C7(♯9)
    { g: "ust", guides: GUIDE_DOM, triad: ["#11", "b7", "b9"] },             // C7 + G♭  → C7(♭9,♯11)
    { g: "ust", guides: GUIDE_DOM, triad: ["b13", "1", "#9"] },              // C7 + A♭  → C7(♯9,♭13)
    { g: "ust", guides: GUIDE_DOM, triad: ["13", "b9", "3"] },               // C7 + A   → C7(♭9,13)
  ],
  M7: [
    { g: "251", v: ["3", "5", "7", "9"] }, { g: "251", v: ["7", "9", "3", "5"] },
    { g: "251", v: ["3", "13", "7", "9"] }, { g: "251", v: ["7", "9", "3", "13"] },
    { g: "4th", v: ["7", "3", "13", "9"] }, { g: "4th", v: ["7", "3", "13", "9", "5"] },
    { g: "ust", guides: GUIDE_MAJ, triad: ["9", "#11", "13"] },              // CM7 + D  → CM7(9,♯11,13) (리디안)
    { g: "sowhat", v: ["3", "13", "9", "5", "7"] },                          // So What 모양 (가이드톤 한 옥타브 규칙 예외)
  ],
  m7: [
    { g: "251", v: ["b3", "5", "b7", "9"] }, { g: "251", v: ["b7", "9", "b3", "5"] },
    { g: "ust", guides: GUIDE_MIN, triad: ["b7", "9", "11"] },               // Cm7 + B♭ → Cm7(9,11)
    { g: "sowhat", v: ["11", "b7", "b3", "5"] }, { g: "sowhat", v: ["1", "11", "b7", "b3", "5"] },
  ],
  m7b5: [
    { g: "close", v: ["b7", "1", "b3", "b5"] }, { g: "close", v: ["b3", "b5", "b7", "1"] },
    { g: "ust", v: ["b3", "b5", "b7", "9", "11"] },                          // Cm7(♭5,9,11) — 엔진은 텐션 1개까지지만 이 모양만 예외
  ],
  "7sus4": [
    { g: "hybrid", v: ["b7", "9", "4", "13"] }, { g: "hybrid", v: ["5", "b7", "9", "4"] },
    { g: "hybrid", v: ["b7", "9", "4", "13", "1"] }, { g: "hybrid", v: ["5", "b7", "b9", "4"] },
  ],
  mM7: [{ g: "251", v: ["b3", "5", "7", "9"] }, { g: "251", v: ["7", "9", "b3", "5"] }],
  "69": [{ g: "a", v: ["3", "6", "9", "5"] }, { g: "a", v: ["3", "5", "6", "9"], root: true }, { g: "a", v: ["6", "9", "3", "5"] }],
  m69: [{ g: "a", v: ["b3", "6", "9", "5"] }, { g: "a", v: ["b3", "5", "6", "9"], root: true }, { g: "a", v: ["6", "9", "b3", "5"] }],
};
// 묶음 가중치 (없으면 1) — M7의 어퍼스트럭처 II·So What, m7의 So What은 낮게
const GROUP_W = { M7: { ust: 0.4, sowhat: 0.4 }, m7: { sowhat: 0.4 } };
// 도수 글자 → 근음에서 반음
const SEMI = { "1": 0, b3: 3, "3": 4, "4": 5, b5: 6, "5": 7, "#5": 8, "6": 9, b7: 10, "7": 11, b9: 1, "9": 2, "#9": 3, "11": 5, "#11": 6, b13: 8, "13": 9 };
const TEN_TOKENS = new Set(["b9", "9", "#9", "11", "#11", "b13", "13"]);

/** 모양에 쓰인 텐션 (그 코드 종류의 구성음이 아닌 텐션 글자 — 6(9)의 9처럼 구성음이면 텐션 아님) */
export function shapeTens(typeId, shape) {
  const toks = shape.v || [...shape.guides, ...shape.triad];
  const base = new Set(E.BY_ID[typeId].tones.map(([semi]) => semi));
  const out = [...new Set(toks.filter(t => TEN_TOKENS.has(t) && !base.has(SEMI[t])))];
  return out.sort((a, b) => E.TEN_ORDER.indexOf(a) - E.TEN_ORDER.indexOf(b));
}

/**
 * 모양 하나를 실제 음으로 — 놓을 수 있는 자리 전부 [[{ midi, tone }]]
 * @param tones  그 코드(텐션 포함)의 구성음 (engine tonesFor) — 도수 글자를 철자 있는 음으로 찾을 때
 */
export function placeShape(shape, rootPc, tones, bass) {
  const toneOf = tok => tones.find(t => mod12(t.pc - rootPc) === SEMI[tok]);
  const lo = Math.max(UPPER_LOW, bass + MIN_GAP), hi = STACK_HIGH;
  const out = [];
  if (shape.v) {
    const ts = shape.v.map(toneOf);
    if (ts.some(t => !t)) return out;
    for (let m = lo; m <= hi; m++) {
      if (mod12(m) !== ts[0].pc) continue;
      const v = stack(ts, m);
      if (v.at(-1).midi <= hi) out.push(v);
    }
    return out;
  }
  // 어퍼스트럭처
  const tri = shape.triad.map(toneOf);
  for (const [a, b] of [shape.guides, shape.guides.slice().reverse()]) {
    const g = [toneOf(a), toneOf(b)];
    for (let m = lo; m <= hi; m++) {
      if (mod12(m) !== g[0].pc) continue;
      const [g1, g2] = stack(g, m);
      for (let inv = 0; inv < 3; inv++) {
        const order = tri.slice(inv).concat(tri.slice(0, inv));
        // 3화음 맨 아래 음: 맨 아래 가이드톤보다 위, 위 가이드톤에서 단6도 미만 위까지 (가운데가 비지 않게)
        for (let t = g1.midi + 1; t < g2.midi + 8; t++) {
          if (mod12(t) !== order[0].pc) continue;
          const trv = stack(order, t);
          const all = [g1, g2, ...trv].sort((x, y) => x.midi - y.midi).filter((n, i, arr) => !i || n.midi !== arr[i - 1].midi);
          if (all.at(-1).midi <= hi) out.push(all);
        }
      }
    }
  }
  return out;
}

/**
 * 이 문제에서 쓸 수 있는 유명한 모양들 { shape, tens } (설정에 맞는 것만)
 * @param s  출제 설정 — inv·tens·tenMax
 */
export function shapesFor(typeId, s) {
  const list = SHAPES[typeId];
  if (!list) return [];
  const sixNine = typeId === "69" || typeId === "m69";
  return list.map(shape => ({ shape, tens: shapeTens(typeId, shape) })).filter(({ shape, tens }) => {
    if (sixNine) return s.inv || shape.root;                 // 자리바꿈 꺼짐: 기본형(3·5·6·9)만
    if (!s.inv) return false;
    // 청음 코드 ②: 모양의 텐션이 그 코드에 붙을 수 있는 텐션 안에 모두 들고, 꼭 붙일 텐션(SubV7의 ♯11)이 있을 때만 (2026-11-29)
    if (s.allowTens && !tens.every(t => s.allowTens.includes(t))) return false;
    if (s.mustTens && !s.mustTens.every(t => tens.includes(t))) return false;
    if (!tens.length) return true;                           // 텐션 없는 모양(m7(♭5) 밀집형)
    return s.tens && (s.tenMax !== 1 || tens.length <= 1);   // [최대 1개]면 텐션 1개짜리만, [제한 없음]이면 다 (3개짜리도)
  });
}

/** 묶음 가중치대로 모양 하나 고르기 */
export function pickShape(typeId, cands, rnd) {
  const groups = [...new Set(cands.map(c => c.shape.g))];
  const w = g => GROUP_W[typeId]?.[g] ?? 1;
  let x = rnd() * groups.reduce((a, g) => a + w(g), 0), gi = 0;
  while (gi < groups.length - 1 && (x -= w(groups[gi])) >= 0) gi++;
  return pick(cands.filter(c => c.shape.g === groups[gi]), rnd);
}
