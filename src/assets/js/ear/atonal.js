// ===== 청음 연습 — 조성 없이 만든 멜로디 (단음 ③ "조성 없이 연습하기", 순수 함수 → tests/ear.test.js) =====
// 2026-12-03. 규칙은 chordoven-spec.md "청음 연습" ③ "조성 없이 연습하기". 요약:
//   - 코드 진행: 코드 초견의 코드진행 문법 난이도 6(조성 없이) · 코드 개연성 1(높음)로 8마디를 만들고(improv/grammar.js),
//     그중 마디 수만큼 이어진 자리를 잘라 씀. 마디당 코드 수는 멜로디 개연성(harmony.js PER_BAR)을 따름. 텐션·분수코드 없음
//   - 멜로디: 조성 있는 문제와 같은 규칙(harmony.js melodyOverChords). 비화성음은 코드마다 그 코드를 읽은 조의 음계에서 고르고,
//     철자도 그 조를 따름(E7 위의 G♯). 반음 경과음(조 밖의 음 포함)은 쓰지 않음
//   - 멜로디 개연성 "랜덤": 코드 없이 반음계 12음 중 아무 음 (randomChromatic)
//   - 악보는 조표 없이(NO_KEY = C장조 자리) 음마다 임시표. 겹변화표·E♯ B♯ C♭ F♭은 쉬운 이름으로 (easySpell — B𝄫 → A)
import { generateGrammar, strong } from "../improv/grammar.js";
import { keyNotes, pcOf, LOW, HIGH } from "./theory.js";
import { PER_BAR, melodyOverChords, pickContour } from "./harmony.js";

/** 조표·음역 가운데를 정할 때 쓰는 자리 (조표 없음) */
export const NO_KEY = { root: "C", minor: false };

const GRAMMAR = { level: 6, chance: 1, tension: "off", slash: false };   // 코드 초견 난이도 6 · 개연성 높음
const BARS = 8;   // 코드 초견 문법은 8마디 단위로 만듦 (조건 검사가 8마디를 전제로 함)

/** 코드 초견 코드의 조 이름("G♯m") → { root, minor } (theory.js 모양) */
function keyOfName(name) {
  if (!name) return NO_KEY;
  const minor = name.endsWith("m");
  return { root: minor ? name.slice(0, -1) : name, minor };
}

/**
 * 코드 초견 코드 q → 청음 멜로디가 쓰는 코드 모양 (harmony.js chord와 같음 + src 음계).
 * 어보이드 노트 = 음계 음 중 코드 구성음의 반음 위인 음 (harmony.js DIATONIC 표와 같은 결과 — 미파솔의 파 등),
 * 7sus4는 장3도(3음 자리)도, °7은 없음
 */
export function earChordOf(q) {
  const key = keyOfName(q.keyName);
  const tones = q.tones.map(t => ({ l: t.l, a: t.a }));
  const pcs = new Set(tones.map(pcOf));
  const src = keyNotes(key).scale;
  const letters = src.map(n => tones.find(t => t.l === n.l) || n);
  const rootPc = pcOf(q.root);
  const avoid = new Set();
  if (q.type !== "dim7") for (const n of letters) {
    const pc = pcOf(n);
    if (!pcs.has(pc) && pcs.has((pc + 11) % 12)) avoid.add(pc);
  }
  if (q.type === "7sus4") avoid.add((rootPc + 4) % 12);
  return { root: { l: q.root.l, a: q.root.a }, type: q.type, tones, pcs, avoid, name: q.symbol, src, keyName: q.keyName };
}

/**
 * 조성 없는 코드 진행.
 * @param per   마디당 코드 수 (1·2·4)
 * @param bars  마디 수
 * @returns [earChord × per·bars]
 */
export function atonalProgression(per, bars, rnd = Math.random) {
  const lens = Array(per).fill(4 / per);
  const slots = Array.from({ length: BARS }, (_, b) => {
    let start = 0;
    return lens.map((len, i) => { const s = { len, start, strong: strong(lens, i, b) }; start += len; return s; });
  });
  const g = generateGrammar(GRAMMAR, slots, rnd);
  const from = Math.floor(rnd() * (BARS - bars + 1));   // 8마디 중 아무 자리에서 이어진 마디
  return g.chords.slice(from, from + bars).flat().map(earChordOf);
}

/**
 * 받아쓰기 문제 (개연성 높음·중간·낮음, 조성 없이): 진행을 만들고 리듬 위에 멜로디. 실패하면 진행부터 다시
 * @returns { tokens, chords, slot, contour } 또는 null
 */
export function dictationAtonal(rhythm, bars, chance, rnd = Math.random, min = 2) {
  const per = PER_BAR[chance] || 2, slot = 16 / per;
  const contour = pickContour(NO_KEY, bars, chance, rnd);
  for (let tries = 0; tries < 30; tries++) {
    const chords = atonalProgression(per, bars, rnd);
    const tokens = melodyOverChords(NO_KEY, rhythm, chords, slot, rnd, contour, { min, chance, chromatic: false });
    if (tokens) return { tokens: easySpell(tokens), chords, slot, contour: contour.name, motifs: tokens.motifs };
  }
  return null;
}

/** 읽기 어려운 철자(겹변화표, E♯ B♯ C♭ F♭)를 흔한 이름으로 — 높이(midi)는 그대로 */
function easySpell(tokens) {
  for (const x of tokens) {
    const n = x.note;
    if (!n) continue;
    const hard = Math.abs(n.a) >= 2 || (n.a === 1 && (n.l === 2 || n.l === 6)) || (n.a === -1 && (n.l === 0 || n.l === 3));
    if (!hard) continue;
    const [l, a] = CHROMA[((n.midi % 12) + 12) % 12];
    x.note = { ...n, l, a, oct: Math.floor(n.midi / 12) - 1 };
  }
  return tokens;
}

// 반음계 철자 — 검은 건반은 흔한 쪽(C♯ E♭ F♯ A♭ B♭)
const CHROMA = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
const NEAR = 7;          // 앞 음에서 완전5도 이내를 더 자주
const FAR_W = 0.4;       // 그보다 먼 음(옥타브까지)의 가중치

/** 멜로디 개연성 "랜덤"(조성 없이): F3~F5의 반음계에서 n음 — 같은 음 연달아 없음, 앞 음에서 옥타브 이내 */
export function randomChromatic(n, rnd = Math.random) {
  const out = [];
  let prev = null;
  for (let i = 0; i < n; i++) {
    const cands = [];
    for (let m = LOW; m <= HIGH; m++) if (prev === null || (m !== prev && Math.abs(m - prev) <= 12)) cands.push(m);
    const ws = cands.map(m => (prev === null || Math.abs(m - prev) <= NEAR ? 1 : FAR_W));
    let r = rnd() * ws.reduce((a, b) => a + b, 0), m = cands[cands.length - 1];
    for (let k = 0; k < cands.length; k++) { r -= ws[k]; if (r < 0) { m = cands[k]; break; } }
    const [l, a] = CHROMA[m % 12];
    out.push({ l, a, oct: Math.floor(m / 12) - 1, midi: m });
    prev = m;
  }
  return out;
}
