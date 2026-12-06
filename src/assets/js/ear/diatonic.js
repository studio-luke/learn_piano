// ===== 청음 연습 — 코드 ② 조 안의 코드: 출제·답 읽기·채점 (순수 함수, 화면 없음 → tests/ear-diatonic.test.js) =====
// 규칙 (2026-11-28, chordoven-spec.md "청음 연습" 코드 ②):
//   - 조(장조·단조)의 다이아토닉 코드 하나를 듣고 도수(로마 숫자) 또는 코드 이름으로 답함. 정답 표시는 "Dm7 (IIm7)"
//   - 코드 모양 [3화음 · 6화음 · 7화음 · add9] (처음은 6·7화음 — 2026-11-28, 여럿 고르면 같은 도수라도 모양까지 맞아야 정답)
//   - 단조는 자연·화성·가락단음계를 모두 다이아토닉으로 치되, 고른 것만: 자연단음계 + IV7·V7·VIm7(♭5)·VII°7 (3화음·6화음도 같은 자리)
//   - 도수 칩은 1~7(♯·♭ 없이). 단조의 6 → ♭VI·VI, 7 → ♭VII·VII, 3 → ♭III. 바로 앞 문제와 같은 도수 칩은 연달아 내지 않음
//   - 로마 숫자 앞의 변화표는 장음계 기준(단조의 ♭III ♭VI ♭VII), 글자가 맞는 철자만 정답(♭IIIM7 O, ♯IIM7 X) — dim7은 어느 철자든(♯II°7 = ♭III°7)
//     코드 이름도 같은 규칙: 조에 맞는 철자만(C단조 E♭M7 O, D♯M7 X — "소리는 맞지만 이 조에서는 E♭M7로 써요."), dim7만 예외.
//     읽기 어려운 근음(F♭ C♭ E♯ B♯ · 겹변화표)만 쉬운 이름으로 보여 주고 두 철자 모두 정답 (2026-11-29)
import { Engine as E } from "../core/engine.js";
import { parse } from "../core/naming.js";
import { parseName, pcOf } from "./theory.js";

const MAJOR = [0, 2, 4, 5, 7, 9, 11];   // 로마 숫자의 기준(장음계) — 도수별 반음 수
export const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
const mod12 = n => ((n % 12) + 12) % 12;

// 다이아토닉 코드 표: [도수 칩(1~7), 로마 숫자의 변화표(-1 = ♭), 모양 "3"|"6"|"7", 코드 종류 id, 칩 안의 비율]
//   칩 안의 비율: 같은 칩에서 둘 이상이 나올 때만 씀(화면에는 쓰지 않음 — 2026-11-28 결정) — 단조 IV는 IVm 2 : IV 1, V는 V 2 : Vm 1,
//   6은 ♭VI 2 : VI 1, 7은 ♭VII 1 : VII 1
const TABLE = {
  major: [
    [1, 0, "3", "maj"], [2, 0, "3", "min"], [3, 0, "3", "min"], [4, 0, "3", "maj"], [5, 0, "3", "maj"], [6, 0, "3", "min"], [7, 0, "3", "dim"],
    [1, 0, "6", "6"], [2, 0, "6", "m6"], [4, 0, "6", "6"],   // 6화음: I6 · IIm6 · IV6 (V6은 빼기로 — 2026-11-28)
    [1, 0, "7", "M7"], [2, 0, "7", "m7"], [3, 0, "7", "m7"], [4, 0, "7", "M7"], [5, 0, "7", "dom7"], [6, 0, "7", "m7"], [7, 0, "7", "m7b5"],
    [5, 0, "7", "7sus4", 1 / 3],   // V7sus4 — V 칩 안에서 V7 : V7sus4 = 3 : 1 (2026-11-29, 코드 초견 다이아토닉에도 있음)
    // add9: I(add9) · IIm(add9) · IV(add9) · V(add9) · VIm(add9) (2026-11-28)
    [1, 0, "add9", "add9"], [2, 0, "add9", "madd9"], [4, 0, "add9", "add9"], [5, 0, "add9", "add9"], [6, 0, "add9", "madd9"],
  ],
  minor: [
    [1, 0, "3", "min"], [2, 0, "3", "dim"], [3, -1, "3", "maj"], [4, 0, "3", "min", 2], [4, 0, "3", "maj", 1], [5, 0, "3", "maj", 2], [5, 0, "3", "min", 1],
    [6, -1, "3", "maj", 2], [6, 0, "3", "dim", 1], [7, -1, "3", "maj", 1], [7, 0, "3", "dim", 1],
    // 6화음: Im6 · ♭III6 · IVm6 · IV6 · ♭VI6 (♭VII6은 잘 안 써서 뺌 — 2026-11-28)
    [1, 0, "6", "m6"], [3, -1, "6", "6"], [4, 0, "6", "m6", 2], [4, 0, "6", "6", 1], [6, -1, "6", "6"],
    [1, 0, "7", "m7"], [2, 0, "7", "m7b5"], [3, -1, "7", "M7"], [4, 0, "7", "m7", 2], [4, 0, "7", "dom7", 1], [5, 0, "7", "dom7", 2], [5, 0, "7", "m7", 1],
    [6, -1, "7", "M7", 2], [6, 0, "7", "m7b5", 1], [7, -1, "7", "dom7", 1], [7, 0, "7", "dim7", 1],
    [5, 0, "7", "7sus4", 2 / 3],   // V7sus4 — V7 : V7sus4 = 3 : 1 (2026-11-29)
    // add9: Im(add9) · ♭III(add9) · IVm(add9) · ♭VI(add9) (2026-11-28)
    [1, 0, "add9", "madd9"], [3, -1, "add9", "add9"], [4, 0, "add9", "madd9"], [6, -1, "add9", "add9"],
  ],
};
export const CATS = ["3", "6", "7", "add9"];
export const DEFAULT_CATS = ["6", "7"];

/** 읽기 어려운 근음 철자: F♭ · C♭ · E♯ · B♯ · 겹변화표 */
export const hardRoot = r => Math.abs(r.a) >= 2 || (r.a === -1 && (r.l === 3 || r.l === 0)) || (r.a === 1 && (r.l === 2 || r.l === 6));
/** 읽기 어려운 근음이면 쉬운 이름의 철자 (F♭ → E, B𝄫 → A), 아니면 null */
export const easyRoot = r => (hardRoot(r) ? parseName(E.simpleName(pcOf(r), r.a)) : null);

/**
 * 조 { root: "E♭", minor } 의 표 — 항목마다 { deg, acc, cat, type, w, semi(으뜸음에서 반음), root {l,a}, altRoot, rootPc, roman("♭III"), name("E♭M7"), romanName("♭IIIM7") }
 * 읽기 어려운 근음(F♯장조 VII = E♯, E♭단조 ♭VI = C♭)은 쉬운 이름(F, B)으로 보여 주고, 도수대로 쓴 철자(altRoot)도 정답 (2026-11-29 — 청음에 집중하게)
 */
export function chordsOf(key) {
  const tonic = parseName(key.root);
  return TABLE[key.minor ? "minor" : "major"].map(([deg, acc, cat, type, w = 1]) => {
    const strict = degreeRoot(tonic, deg, acc), easy = easyRoot(strict), root = easy || strict;
    const roman = accText(acc) + ROMAN[deg - 1];
    return { deg, acc, cat, type, w, semi: mod12(MAJOR[deg - 1] + acc), root, altRoot: easy ? strict : null, rootPc: pcOf(root), roman,
      name: letterText(root) + typeText(type), romanName: roman + typeText(type) };
  });
}

/** 도수(1~7) + 변화표 → 근음 철자 (글자는 으뜸음 글자에서 도수만큼, 높이는 장음계 + 변화표) */
export function degreeRoot(tonic, deg, acc) {
  const l = (tonic.l + deg - 1) % 7;
  const want = mod12(pcOf(tonic) + MAJOR[deg - 1] + acc);
  let a = want - pcOf({ l, a: 0 });
  if (a > 6) a -= 12;
  if (a < -6) a += 12;
  return { l, a };
}
export const accText = a => (a > 0 ? "♯" : "♭").repeat(Math.abs(a));
const letterText = r => E.LET[r.l] + accText(r.a);
/** 코드 종류 글자 (메이저 3화음은 빈칸 — "C", "I") */
export const typeText = id => E.BY_ID[id].std[0];

/** 그 조에서 고른 모양·칩으로 낼 수 있는 항목들 */
export function poolOf(key, s) {
  return chordsOf(key).filter(x => s.cats.includes(x.cat) && s.degs.includes(x.deg));
}
/** 고른 모양으로 낼 수 있는 도수 칩들 (경고 — 둘보다 적으면 문제를 낼 수 없음) */
export function degsFor(key, cats) {
  return [...new Set(chordsOf(key).filter(x => cats.includes(x.cat)).map(x => x.deg))].sort((a, b) => a - b);
}

/**
 * 문제 고르기: 칩(도수)을 고르게 뽑고(바로 앞 칩은 빼고), 그 칩 안에서 모양·비율대로 하나
 * @param s     { cats: ["3","6","7","add9"] 중, degs: [1~7] }
 * @param prev  바로 앞 문제의 항목 (없으면 null)
 * @returns 표의 항목 하나 (없으면 null)
 */
export function pickDiatonic(key, s, prev = null, rnd = Math.random) {
  return pickFrom(poolOf(key, s), prev, rnd);
}
/** 항목들 중 하나: 칩(도수)을 고르게(바로 앞 칩은 빼고), 그 칩 안에서 비율대로 — 화성 범위의 칸 안에서도 씀(nondiatonic.js) */
export function pickFrom(pool, prev = null, rnd = Math.random) {
  if (!pool.length) return null;
  let degs = [...new Set(pool.map(x => x.deg))];
  if (prev && degs.length > 1) degs = degs.filter(d => d !== prev.deg);
  const deg = degs[Math.floor(rnd() * degs.length)];
  const items = pool.filter(x => x.deg === deg);
  const total = items.reduce((a, x) => a + x.w, 0);
  let r = rnd() * total;
  for (const x of items) { r -= x.w; if (r < 0) return x; }
  return items.at(-1);
}

/**
 * 답 읽기 — 코드 이름(Dm7) 또는 도수(IIm7, ♭VIIM7 — 변화표는 로마 숫자 앞).
 * 화성 범위의 이름도 (2026-11-29): "V7/V"(/ 뒤 도수의 장음계에서 앞 도수 — VIIdim7/V도), "SubV7/I"(/ 뒤 도수의 반음 위 7 — /가 없으면 I).
 * 같은 코드를 부르는 다른 이름(V7/IV = I7, SubV7/I = ♭II7)은 근음 철자가 같으면 모두 같은 답
 * 분수코드 (2026-12-02): 코드 이름 + "/" + 음이름(C/E, D7/F♯). 도수 표기에서는 자리바꿈을 적지 않음(버클리식 — 기능만) —
 *   도수 + "/" + 음이름·숫자·도수(I/E, I/3, I/III, V7/V/F♯)는 "romanSlash" 안내. 단 V·VII·Sub로 시작하는 도수 + "/" + 도수는 세컨더리 표기
 * 7alt(키보드로만 — 키패드에는 없음, 2026-12-02)도 읽음: { type: "dom7", tens: [], alt: true }
 * 도수 바로 뒤의 임시표(VIb · IV♯ · V♭9)는 "romanAcc" — 코드 종류 글자는 임시표로 시작하는 것이 없어서 올바른 답과 겹치지 않음
 *   (전에는 VIb가 VI으로, V♭9가 V7(9)로 잘못 읽혔음, 2026-12-02)
 * @returns { chord: { type, tens, root, alt?, bass? }, roman: 도수로 썼는지 } | { error: "noParen" | "unknown" | "lowerRoot" | "romanSlash" | "romanAcc" }
 */
const ROMAN_RE = /^([♯♭#b]?)(VII|VI|V|IV|III|II|I)(.*)$/;
const ROMAN_ONLY = /^([♯♭#b]?)(VII|VI|V|IV|III|II|I)$/;
const ROMAN_ACC_AFTER = /^[♯♭#b]?(VII|VI|V|IV|III|II|I)[♯♭#b]/;   // 도수 뒤에 임시표 (VIb, V/IIb)
const NOTE_RE = /^([A-G])((?:[♯#]{1,2})|(?:[♭b]{1,2}))?$/;
const accOf = c => (c === "♯" || c === "#" ? 1 : c ? -1 : 0);
const romanStart = h => /^(sub)?[♯♭#b]?[IV]/i.test(h) && !/^[A-G]/.test(h);
export function readAnswer(text, key) {
  const s = String(text || "").replace(/\s+/g, "");
  if (!s) return { error: "unknown" };
  const cut = s.lastIndexOf("/");
  if (cut > 0) {
    const head = s.slice(0, cut), tail = s.slice(cut + 1);
    const rTail = tail.match(ROMAN_ONLY), nTail = tail.match(NOTE_RE), numTail = /^\d+$/.test(tail);
    if (ROMAN_ACC_AFTER.test(tail)) return { error: "romanAcc" };
    if (romanStart(head)) {
      // V·VII·Sub + "/ 도수"는 세컨더리 (V7/V · VIIdim7/V · SubV7/I), 그 밖의 "/"는 자리바꿈을 적은 것
      const h = head.replace(/^sub/i, ""), m = h.match(ROMAN_RE);
      const secondary = rTail && m && !head.includes("/") && (/^sub/i.test(head) || (!m[1] && (m[2] === "V" || m[2] === "VII")));
      if (secondary) return readRoman(head, degreeRoot(parseName(key.root), ROMAN.indexOf(rTail[2]) + 1, accOf(rTail[1])), true);
      if (rTail || nTail || numTail) { const e = readAnswer(head, key).error; return e ? { error: e === "romanAcc" ? e : "unknown" } : { error: "romanSlash" }; }
      return { error: "unknown" };
    }
    if (!nTail) return { error: "unknown" };
    const r = readLetter(head);
    if (r.error) return r;
    const bass = { l: "CDEFGAB".indexOf(nTail[1]), a: [...(nTail[2] || "")].reduce((a, ch) => a + (ch === "♯" || ch === "#" ? 1 : -1), 0) };
    return { chord: { ...r.chord, bass }, roman: false };
  }
  return romanStart(s) ? readRoman(s, parseName(key.root)) : readLetter(s);
}
/**
 * 도수 한 개 (기준 base — 으뜸음 또는 세컨더리의 목표). "Sub"로 시작하면 기준의 반음 위 7.
 * 세컨더리 표기(V7/V · SubV7/I · "SubV7"만 써도 I)면 chord.via = 해결되는 코드의 근음 — 오답 안내에 씀 (2026-12-03)
 */
function readRoman(text, base, secondary = false) {
  const sub = /^sub/i.test(text);
  const m = (sub ? text.slice(3) : text).match(ROMAN_RE);
  if (m && /^[♯♭#b]/.test(m[3])) return { error: "romanAcc" };
  if (!m || (sub && (m[1] || m[2] !== "V"))) return { error: "unknown" };
  const root = sub ? degreeRoot(base, 2, -1) : degreeRoot(base, ROMAN.indexOf(m[2]) + 1, accOf(m[1]));
  const p = parse(letterText(root) + m[3]);
  if (p.error) return { error: p.error === "noParen" ? "noParen" : "unknown" };
  return { chord: { type: p.type, tens: p.tens, root, ...(p.alt ? { alt: true } : {}), ...(secondary || sub ? { via: base } : {}) }, roman: true };
}
/** 코드 이름 한 개 (Dm7, C7alt) */
function readLetter(text) {
  const p = parse(text);
  if (p.error) return { error: p.error === "noParen" ? "noParen" : p.error === "lowerRoot" ? "lowerRoot" : "unknown" };
  return { chord: { type: p.type, tens: p.tens, root: p.root, ...(p.alt ? { alt: true } : {}) }, roman: false };
}

// ---------- 텐션 생략 · 7alt (코드 ①·② 같이 씀 — 2026-12-02) ----------
/** 텐션 목록의 부분집합 전부 (텐션을 입력하지 않아도 정답 — 쓴 텐션이 모두 맞으면 빠진 것은 괜찮음) */
export const subsetsOf = tens => tens.reduce((acc, t) => acc.concat(acc.map(x => [...x, t])), [[]]);
/** 7alt로 답해도 되는 문제인지: 텐션에 ♭9 · ♯9 · ♭13 중 하나 이상(♯11은 같이 있어도 됨)이고 9 · 13이 없음 — C7(♯11)만은 리디안 도미넌트라 아님 */
export const altOk = tens => tens.some(t => ["b9", "#9", "b13"].includes(t)) && !tens.some(t => ["9", "13"].includes(t));
/**
 * 7alt로 답했을 때 내 답 듣기에 넣을 텐션 — 문제의 텐션에서: 없으면 ♭9 · ♭13, ♭9나 9 → ♭9, ♯9 → ♯9, ♯11 → ♯11, 13이나 ♭13 → ♭13
 */
export function altPlayTens(tens) {
  if (!tens.length) return ["b9", "b13"];
  const out = new Set();
  if (tens.includes("b9") || tens.includes("9")) out.add("b9");
  if (tens.includes("#9")) out.add("#9");
  if (tens.includes("#11")) out.add("#11");
  if (tens.includes("13") || tens.includes("b13")) out.add("b13");
  return E.TEN_ORDER.filter(t => out.has(t));
}

/** 텐션 생략 옵션에서 9를 빼고 답해도 되는 코드 종류 → 빼고 쓴 이름 (2026-12-06 — 6(9)·m6(9), 코드 ① chords.js judgeChord · 코드 ②~④ judgeUpper가 같이 씀) */
export const OMIT_NINE = { "69": "6", m69: "m6" };

/** 코드의 소리(피치클래스)가 문제 코드(텐션 포함)와 같은지 — 코드 ①의 judgeChord와 같은 기준(필수음 모두 + 그 밖의 음 없음) */
function sameSound(chord, q) {
  const parts = E.tonesFor(chord.type, chord.root, chord.tens || []);
  const qs = new Set(E.tonesFor(q.type, q.root, q.tens || []).tones.map(t => t.pc));
  return [...parts.required].every(pc => qs.has(pc)) && [...qs].every(pc => parts.required.has(pc) || parts.optional.has(pc));
}

// ---------- 오답 메시지 (코드 ①·② 같이 씀 — 2026-11-28) ----------
/** 코드 모양: 7음이 있으면 "7", 6음이면 "6", 아니면 "3" */
export function catOf(type) {
  const degs = E.BY_ID[type].tones.map(([, d]) => d);
  return degs.includes(7) ? "7" : degs.includes(6) ? "6" : "3";
}
/** 3화음 부분(1·3·5도 자리 — sus는 2·4) 반음 집합 */
const triadOf = type => E.BY_ID[type].tones.filter(([, d]) => d <= 5).map(([s]) => s).sort((a, b) => a - b).join(",");
/** 텐션을 뺀 바탕(6(9) → 6 + 9) */
const BASE = { "69": ["6", ["9"]], m69: ["m6", ["9"]] };
/** (add9)·m(add9)에서 9를 뺀 3화음 — 그 3화음으로 답하면 "비화성음이 달라요" (9는 엄밀히 텐션이 아니라서 — 2026-11-28) */
const ADD_BASE = { add9: "maj", madd9: "min" };
const baseOf = c => (BASE[c.type] ? { type: BASE[c.type][0], tens: [...BASE[c.type][1], ...(c.tens || [])] } : { type: c.type, tens: c.tens || [] });

/**
 * 근음은 같은데 소리가 다른 답 — 무엇이 다른지: "Add"((add9) 문제에 9 없는 3화음) | "tension"(텐션만 다름) | "3"|"6"|"7"(3화음 부분은 같고 모양만 다름 — 문제의 모양) | null(그 밖)
 * @param ans  { type, tens }   @param q  { type, tens }
 */
export function shapeDiff(ans, q) {
  if (ans.alt) return q.type === "dom7" ? "tension" : null;   // 7alt로 답했는데 alt가 아님 → 텐션이 다름
  if (ADD_BASE[q.type] === ans.type && !(ans.tens || []).length) return "Add";
  const a = baseOf(ans), b = baseOf(q);
  if (a.type === b.type) return [...a.tens].sort().join() !== [...b.tens].sort().join() ? "tension" : null;
  if (catOf(a.type) !== catOf(b.type) && triadOf(a.type) === triadOf(b.type)) return catOf(b.type);
  return null;
}

/**
 * 코드 ② 채점.
 * @param input  입력칸 글자    @param q  문제(chordsOf·nonDiatonic 항목 — type, tens, root, rootPc, optTens, slash?)    @param key  조
 * @param extra  화성 범위의 다이아토닉 밖 코드들(nondiatonic.js rangeItems) — "범위에 없는 코드" 안내에 씀
 * @param opt    { slashRoot: 분수코드를 기본형으로 답해도 정답, tenOmit: 텐션을 입력하지 않아도 정답,
 *                 fullRange: 화성 범위가 모달(가장 넓음) — 어떤 코드든 빌려 올 수 있어서 "범위에 없는 코드" 안내를 하지 않음 (2026-12-03),
 *                 anySpell: 근음 철자가 달라도 같은 음이면 정답 — "이 조성에서는 ~로 써요" 안내 없음 (코드 ④ 조성 없이, 2026-12-04) }
 * @returns { correct, chord?, error?, spelling?: 소리는 맞고 철자만 다름,
 *            msgs?: 오답 안내 키들 [{ key, vars? }] — 순서대로 이어 붙임 }
 * 분수코드 문제 (2026-12-02, q.slash = { bassPc, hybrid, func }):
 *   베이스까지 쓴 답은 베이스 + 구성음이 같으면 정답(Fm6/A♭ = Dm7(♭5)/A♭), 위 코드만 맞으면 "이 코드는 분수코드예요. 베이스가 달라요."
 *   기본형 답: 도수는 늘 기능만 봄(전위 없이), 코드 이름은 slashRoot일 때만 — 하이브리드는 위 코드가 아니라 기능(func)으로
 *   (FM7/G = G7sus4(9,13), D/C = D7). 기능 이름이 없는 하이브리드(G/C · B°7/C)는 코드 이름 + 베이스로만, 도수로 답하면 "nameOnly"
 *   기본형으로 답해 인정되지 않으면 "이 코드는 분수코드예요. 베이스를 표현해주세요." · 기본형 문제에 분수코드로 답하면 "이 코드는 분수코드가 아니에요."
 */
export function judgeDiatonic(input, q, key, extra = [], opt = {}) {
  const r = readAnswer(input, key);
  if (r.error) return { correct: false, error: r.error };
  const c = r.chord, sl = q.slash;
  const bass = c.bass && pcOf(c.bass) !== pcOf(c.root) ? c.bass : null;   // C/C는 C와 같음
  const upper = { ...c }; delete upper.bass;
  if (!sl) {
    if (!bass) return judgeUpper(upper, q, key, extra, opt);
    // dim7 · aug처럼 자리를 바꿔도 같은 소리인 코드는 맞는 자리바꿈을 맞게 쓰면 정답 — 분수코드 옵션과 상관없이 (2026-12-02):
    // 베이스가 실제 베이스(근음)이고 구성음이 같으면 (B°7 문제에 D°7/B, C+ 문제에 E+/C)
    // 구성음이 같으면(D°7/F의 D°7 = B°7) 위 코드는 맞은 것으로 보고 베이스 안내만
    if (SYMMETRIC.has(q.type) && sameWithBass(upper, q.rootPc, q)) return pcOf(bass) === q.rootPc ? { correct: true, chord: c } : { correct: false, chord: c, msgs: [{ key: "earC2NotSlash" }] };
    return withBassMsg(judgeUpper(upper, q, key, extra, opt), c, "earC2NotSlash");
  }
  if (sl.hybrid && !sl.func && r.roman) return { correct: false, error: "nameOnly" };
  if (bass) {
    if (pcOf(bass) === sl.bassPc && sameWithBass(upper, sl.bassPc, q)) {
      const sameRoot = pcOf(upper.root) === q.rootPc;
      if (!sameRoot || spellOk(upper.root, q, opt)) return { correct: true, chord: c };
      return { correct: false, chord: c, spelling: true, msgs: [{ key: "earC2Spell", vars: { name: q.name, roman: q.romanName || q.name } }] };
    }
    const up = judgeUpper(upper, q, key, extra, opt);
    return pcOf(bass) === sl.bassPc ? { ...up, correct: false, chord: c } : withBassMsg(up, c, "earC2SlashBass");
  }
  const target = sl.hybrid ? sl.func : q;
  if (target && (r.roman || opt.slashRoot)) return judgeUpper(upper, target, key, extra, opt);
  return withBassMsg(judgeUpper(upper, target || q, key, extra, opt), c, "earC2SlashMissing");
}
/**
 * 베이스가 문제와 다를 때의 안내: 위 코드가 맞으면 베이스 안내만, 위 코드도 틀리면 위 코드 안내 뒤에 베이스 안내도 붙임
 * (2026-12-03 — F6/A 문제에 Dm7/F로 답하면 "근음이 더 높아요."만 나왔음)
 */
function withBassMsg(up, c, key) {
  return { correct: false, chord: c, msgs: [...(up.correct || up.spelling ? [] : up.msgs), { key }] };
}
const SYMMETRIC = new Set(["dim7", "aug"]);   // 어느 음을 근음으로 써도 같은 소리인 코드
const spelled = (root, q) => [q.root, q.altRoot].some(x => x && root.l === x.l && root.a === x.a);
/** 근음 철자를 받아 주는지: 철자가 맞거나, dim7(어느 철자든), 조성 없이(opt.anySpell — 조가 없어 정해진 철자가 없음) */
const spellOk = (root, q, opt) => opt.anySpell || q.type === "dim7" || spelled(root, q);
/** 베이스까지 쓴 답의 소리: 답의 필수음 + 베이스가 문제 음(위 코드 + 베이스) 안에 모두 있고, 문제 음이 모두 답에 들어 있음 */
function sameWithBass(chord, bassPc, q) {
  const parts = E.tonesFor(chord.type, chord.root, chord.tens || []);
  const qs = new Set([...E.tonesFor(q.type, q.root, q.tens || []).tones.map(t => t.pc), bassPc]);
  return [...parts.required].every(pc => qs.has(pc)) && [...qs].every(pc => pc === bassPc || parts.required.has(pc) || parts.optional.has(pc));
}
/** 위 코드(기본형) 채점 — 소리(텐션 생략·7alt 포함)·철자·오답 안내 */
function judgeUpper(c, q, key, extra, opt) {
  const cPc = pcOf(c.root);
  const tens = q.tens || [];
  // optTens: 붙여 들려준 텐션을 빼고 답해도 정답 (SubV7의 ♯11 — 텐션 옵션이 꺼져 있을 때)
  // tenOmit: 쓴 텐션이 모두 맞으면 빠진 텐션은 괜찮음 (2026-12-02) · 7alt: 문제가 alt 조건을 만족하면 정답
  // 6(9)·m6(9) 문제에 "6"·"m6"도 텐션 생략으로 정답 (2026-12-06, OMIT_NINE) — 그 답을 6(9)로 보고 같은 규칙으로
  const soundAs = x => sameSound(x, q) || (q.optTens && sameSound(x, { ...q, tens: [] })) || (opt.tenOmit && subsetsOf(tens).some(sub => sameSound(x, { ...q, tens: sub })));
  const sound = cPc === q.rootPc && (c.alt ? q.type === "dom7" && altOk(tens)
    : soundAs(c) || (opt.tenOmit && OMIT_NINE[q.type] === c.type && soundAs({ ...c, type: q.type })));
  if (sound) {
    if (spellOk(c.root, q, opt)) return { correct: true, chord: c };
    return { correct: false, chord: c, spelling: true, msgs: [{ key: "earC2Spell", vars: { name: q.name, roman: q.romanName } }] };
  }
  const msgs = [];
  if (cPc === q.rootPc) {
    const d = shapeDiff(c, q);
    msgs.push({ key: d === "tension" ? "earCRootOkTen" : d ? "earCRootOk" + d : "earCRootOkType" });
  } else {
    // 근음 방향: 가까운 쪽(반음 5개까지). 증4도면 "근음이 달라요".
    // 세컨더리 표기로 답했고(V7/III) 문제에도 해결되는 코드가 있는데 그 근음이 다르면, 해결되는 코드의 근음 방향으로 (2026-12-03 —
    // V7/II 문제에 V7/III → "해결되는 코드의 근음이 더 낮아요." 코드 이름(E7)으로 답하면 지금처럼 근음 방향)
    const via = c.via && q.target && pcOf(c.via) !== q.target.rootPc;
    const up = via ? mod12(q.target.rootPc - pcOf(c.via)) : mod12(q.rootPc - cPc);
    const pre = via ? "earC2Target" : "earCRoot";
    msgs.push({ key: pre + (up === 6 ? "Diff" : up < 6 ? "Higher" : "Lower") });
  }
  if (!opt.fullRange && !isDiatonic(c.alt ? { ...c, alt: false } : c, key, extra)) msgs.push({ key: "earCNotDia" });
  return { correct: false, chord: c, msgs };
}

/**
 * 답한 코드가 고른 화성 범위의 코드(다이아토닉 표 전체 + extra, 모양 상관없이)인지 — 소리로 (텐션을 붙여 들려준 코드는 텐션 없이도).
 * 답의 텐션은 보지 않고 바탕 코드로 따짐 (2026-12-03 — C장조 모달 범위에서 C7(13)·C7(♭9)를 "범위에 없는 코드"라고 했음:
 * 범위의 C7(V7/IV)에 텐션 음이 없어서 소리가 달랐음). 6(9)·m6(9)는 6·m6으로
 */
export function isDiatonic(chord, key, extra = []) {
  chord = { ...baseOf(chord), root: chord.root, tens: [] };
  const pc = pcOf(chord.root);
  // dim7은 네 음이 모두 근음이 될 수 있어서 근음 없이 소리만 (B°7 = D°7 = F°7 = A♭°7)
  return [...chordsOf(key), ...extra].some(x => (x.rootPc === pc || (x.type === "dim7" && chord.type === "dim7"))
    && (sameSound(chord, x) || (x.tens?.length && sameSound(chord, { ...x, tens: [] }))));
}

/** 정답 글자 "Dm7 (IIm7)" */
export const answerLabel = q => `${q.name} (${q.romanName})`;

// ---------- 기준 소리 (시작·조 바꿈: 스케일 → 다이아토닉 세븐코드 상행 → 1-6-2-5-1) ----------
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11, 12], minor: [0, 2, 3, 5, 7, 8, 10, 12] };
/** 다이아토닉 세븐코드 상행(I~VII~I): 장조 그대로, 단조는 자연단음계 (스케일과 같은 음) */
const ASC = { major: ["M7", "m7", "m7", "M7", "dom7", "m7", "m7b5"], minor: ["m7", "m7b5", "M7", "m7", "m7", "M7", "dom7"] };
const ASC_SEMI = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
/** 1-6-2-5-1: [으뜸음에서 반음, 코드 종류] — 단조 Im7 ♭VIM7 IIm7(♭5) V7 Im7 (2026-11-28) */
const CADENCE = {
  major: [[0, "M7"], [9, "m7"], [2, "m7"], [7, "dom7"], [0, "M7"]],
  minor: [[0, "m7"], [8, "M7"], [2, "m7b5"], [7, "dom7"], [0, "m7"]],
};
const semisOf = type => E.BY_ID[type].tones.map(([s]) => s);

/**
 * 스케일 옥타브 유니즌: 두 옥타브 떨어진 두 음을 함께 — 아래 A1~G♯3, 위 A3~G♯5 (2026-11-28).
 * 아래 으뜸음은 A1~G♯2(스케일 8음이 G♯3 안에). 악기가 그 음을 못 내면(합창·기타 — E2부터) 아래 줄만 한 옥타브 올림
 * @returns [[아래, 위] × 8] (MIDI)
 */
export function scalePairs(key, lowest = 33) {
  const pc = pcOf(parseName(key.root));
  let t = 33 + mod12(pc - 9);   // A1(33)부터 G♯2(44)
  const low = t < lowest ? t + 12 : t;
  return SCALE[key.minor ? "minor" : "major"].map(s => [low + s, t + 24 + s]);
}

/** 상행 위 화음의 으뜸음 자리: C3~B3 — VII 코드와 마지막 I 코드까지 올라가도 D6 아래 */
const tonicUpper = key => 48 + pcOf(parseName(key.root));
/** 베이스: 근음을 C2~B2(36~47)에 — 위 화음 맨 아래와 단3도 이상 떨어지게 */
const bassOf = pc => 36 + mod12(pc);

/** 다이아토닉 세븐코드 상행: [{ bass, upper: [MIDI ×4] }] × 8 — 위 화음은 모두 기본 자리 밀집 배치로 평행하게 (2026-11-28) */
export function ascendingChords(key) {
  const k = key.minor ? "minor" : "major", t = tonicUpper(key), pc = pcOf(parseName(key.root));
  const out = ASC[k].map((type, i) => {
    const r = t + ASC_SEMI[k][i];
    return { bass: bassOf(pc + ASC_SEMI[k][i]), upper: semisOf(type).map(s => r + s) };
  });
  out.push({ bass: out[0].bass, upper: out[0].upper.map(m => m + 12) });
  return out;
}

/**
 * 1-6-2-5-1 (그리고 문제마다의 I 코드): 자리바꿈·보이스리딩으로 위 화음 맨 위 음의 움직임을 가장 작게 — 실제 반주처럼 (2026-11-28).
 * 코드마다 밀집 배치 4가지(어느 음이 맨 아래인지) 중, 앞 코드에서 음이 덜 움직이는 것(맨 위 음은 2배로 셈)을 고름.
 * 첫 코드는 맨 위 음이 C5(72)에 가장 가까운 자리, 위 화음 맨 아래는 베이스보다 단3도 이상 위·F3(53) 이상
 * @returns [{ bass, upper }] × 5
 */
export function cadenceChords(key) {
  const k = key.minor ? "minor" : "major", pc = pcOf(parseName(key.root));
  const closeShapes = (rootPc, type, bass) => {
    const out = [];
    for (let lo = Math.max(53, bass + 3); lo <= 70; lo++) {
      const pcs = semisOf(type).map(s => mod12(rootPc + s));
      if (!pcs.includes(mod12(lo))) continue;
      // lo부터 위로 한 옥타브 안에 구성음 4개
      const v = []; for (let m = lo; m < lo + 12; m++) if (pcs.includes(mod12(m))) v.push(m);
      if (v.length === 4) out.push(v);
    }
    return out;
  };
  const cost = (a, b) => a.reduce((s, m, i) => s + Math.abs(m - b[i]), 0) + Math.abs(a.at(-1) - b.at(-1));
  let prev = null;
  return CADENCE[k].map(([semi, type]) => {
    const rpc = mod12(pc + semi), bass = bassOf(rpc);
    const shapes = closeShapes(rpc, type, bass);
    const best = prev ? shapes.reduce((x, y) => (cost(y, prev) < cost(x, prev) ? y : x))
      : shapes.reduce((x, y) => (Math.abs(y.at(-1) - 72) < Math.abs(x.at(-1) - 72) ? y : x));
    prev = best;
    return { bass, upper: best };
  });
}
