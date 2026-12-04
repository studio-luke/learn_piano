// ===== 청음 연습 — 코드 ③ 빈칸 맞히기: 두 마디 진행과 빈칸 정하기 (순수 함수 → tests/ear-diatonic.test.js) =====
// 2026-12-04. 규칙은 chordoven-spec.md "청음 연습" 코드 ③. 요약:
//   - 두 마디 고정. 맞힐 코드 1개: 마디마다 2박 + 2박(코드 4개), 2~4번째 중 하나가 빈칸 — 4번째 45 · 3번째 35 · 2번째 20 (%)
//     맞힐 코드 2개: 한 마디(둘 중 아무 쪽)가 1+1+2박 또는 2+1+1박이라 코드 5개, 2~5번째 중 두 자리 — 가중치 10 · 20 · 30 · 40을 겹치지 않게 뽑음
//   - 진행: 코드 초견 무작위 코드의 [화성] 모드(improv/grammar.js harmonyPhrase — 개연성 높음, 조 고정)로 8개를 만들고 이어진 자리를 잘라 씀.
//     화성 범위는 코드 ②의 화성 범위 슬라이더와 같은 칸(다이아토닉 · 세컨더리 · SubV7 · SDM · Dim · 모달)
//   - 코드 모양(3·6·7화음 · add9 — 3화음이나 7화음이 꼭 있어야 함)은 진행 전체에: 같은 자리(코드 ②의 표에서 같은 도수 · 같은 갈래)의
//     같은 성질(장·단·감·증·sus) 코드 중 고른 모양으로 바꿈. 도수 칩은 없음
//   - 빈칸은 코드 ②의 표에 있는 코드 + Related II(코드 ②는 코드 하나만 들어서 뺐지만 진행 안에서는 들림 — 2026-12-04).
//     Related II도 도수는 그대로(C장조 Gm7 → Vm7). 그 밖의 표에 없는 코드(mM7 자리 등)는 보이는 코드로만. 안 되면 진행부터 다시
//   - "Related IIm7" 답(2026-12-04): 빈칸이 m7 · m7(♭5)이고 다음 코드가 그 완전4도 위 도미넌트 7(7sus4 포함)일 때만 정답
//     (다이아토닉 IIIm7 – VI7 등도 — 단 그 조의 IIm7 – V7(C장조 Dm7 – G7)은 뺌). isRelated가 가리고 readRelated가 답을 코드 이름으로 바꿈
import { Engine as E } from "../core/engine.js";
import { harmonyPhrase, keyNamed } from "../improv/grammar.js";
import { chordName } from "./chords.js";
import { chordsOf } from "./diatonic.js";
import { weighted as pickW } from "./harmony-chords.js";
import { nonDiatonic, romanOf } from "./nondiatonic.js";
import { easyRoot, typeText, readAnswer } from "./diatonic.js";
import { rootText } from "./chords.js";
import { keyNotes, parseName, pcOf } from "./theory.js";

/** 맞힐 코드 개수 → 빈칸 자리(0부터)별 가중치 — 코드 4개라 둘 다 같은 표 (2026-12-04, 2개면 셋 중 둘) */
export const BLANK_W = { 1: [0, 20, 35, 45], 2: [0, 20, 35, 45] };

/** 코드 종류의 성질: 장 · 단 · 감 · 증 · sus (3음·5음으로) */
export function familyOf(type) {
  const T = E.BY_ID[type].tones;
  const third = T.find(([, d]) => d === 3)?.[0], fifth = T.find(([, d]) => d === 5)?.[0];
  if (third == null) return "sus";
  if (third === 3) return fifth === 6 ? "dim" : "min";
  return fifth === 8 ? "aug" : "maj";
}

/**
 * 마디 나누기: 맞힐 코드 개수와 상관없이 늘 [[2,2],[2,2]] — 코드 4개
 * (2026-12-04 — 전에는 2개일 때 한 마디가 [1,1,2] · [2,1,1]이라 코드 5개였는데, 칸이 좁아 긴 이름이 겹쳐서)
 */
export function barsFor() {
  return [[2, 2], [2, 2]];
}

/** 빈칸 자리 고르기 — 가중치대로 겹치지 않게 count개 (ok(i)가 거짓인 자리는 빼고). 모자라면 null */
export function pickBlanks(count, ok, rnd = Math.random) {
  const ws = BLANK_W[count].map((w, i) => (ok(i) ? w : 0));
  const out = [];
  for (let k = 0; k < count; k++) {
    const idx = ws.map((_, i) => i);
    const i = pickW(idx, ws, rnd);
    if (i == null) return null;
    out.push(i); ws[i] = 0;
  }
  return out.sort((a, b) => a - b);
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
/**
 * Related II 항목 (코드 ②의 표 항목과 같은 모양). 근음 root의 m7 · m7(♭5) — 그 II가 속한 조 = 근음에서 장2도 아래
 * (m7(♭5)면 단조). 텐션은 그 조의 음계로(코드 ②의 SDM · 모달과 같은 규칙 — item.scale). 화성 범위 칸은 세컨더리(1), SubV7의 것은 SubV7(2).
 * 도수 이름은 조에서의 도수 그대로 (C장조 Gm7 → Vm7, A♭m7 → ♭VIm7 — "IIm7/IV" 같은 표기는 잘 쓰이지 않아서, 2026-12-04)
 */
export function relatedII(key, root, type, stage) {
  const home = { l: (root.l + 6) % 7, a: 0 };
  home.a = (((pcOf(root) - 2 - pcOf({ l: home.l, a: 0 })) % 12) + 18) % 12 - 6;
  const minor = type === "m7b5";
  const scale = new Set((minor ? MINOR : MAJOR).map(x => (pcOf(home) + x) % 12));
  const { deg, acc, roman } = romanOf(key, root);
  const easy = easyRoot(root), shown = easy || root;
  return { stage, kind: "ii", deg, acc, cat: "7", type, tens: [], optTens: false, w: 1, root: shown, altRoot: easy ? root : null, rootPc: pcOf(root),
    tenRule: null, scale, roman, name: chordName({ type, tens: [], root: shown }), romanName: roman + typeText(type), target: null };
}

/** 그 조 · 화성 범위의 Related II 전부 (오답 안내 "범위에 없는 코드"를 따질 때 — 코드 ③) */
export function relatedIIs(key, range) {
  if (!range) return [];
  const { scale } = keyNotes(key);
  const out = [];
  for (let d = 0; d < 7; d++) for (let a = -1; a <= 1; a++) {
    const r = { l: scale[d].l, a: scale[d].a + a };
    for (const type of ["m7", "m7b5"]) for (const st of [1, 2]) if (st <= range) out.push(relatedII(key, r, type, st));
  }
  return out;
}

/** 코드 초견 코드 q → 코드 ②의 표 항목 (근음 높이·코드 종류가 같은 것, 화성 범위 안 — Related II는 relatedII). 없으면 null */
function itemOf(key, q, range) {
  if (q.kind === "ii" && (q.type === "m7" || q.type === "m7b5")) return relatedII(key, { l: q.root.l, a: q.root.a }, q.type, /subv/.test(String(q.role)) ? 2 : 1);
  const pool = [...chordsOf(key), ...nonDiatonic(key).filter(x => x.stage <= range)];
  return pool.find(x => x.rootPc === q.rootPc && x.type === q.type) || null;
}

/**
 * 같은 자리 · 같은 성질의 코드 중 고른 모양(cats)인 것으로 (원래 모양도 후보 — 표의 비율대로).
 * 도미넌트 7 · 7sus4가 고른 모양에 없으면 장3화음 쪽으로. 못 바꾸면 null
 */
function reshape(key, item, cats, rnd) {
  if (item.kind === "ii") return cats.includes("7") ? item : null;   // Related II는 7화음일 때만 (아니면 보이는 3화음으로 — plainOf)
  const same = item.stage ? nonDiatonic(key).filter(x => x.stage === item.stage && x.rootPc === item.rootPc)
    : chordsOf(key).filter(x => x.deg === item.deg && x.acc === item.acc);
  const fam = familyOf(item.type);
  for (const f of fam === "sus" || item.type === "dom7" ? [fam, "maj"] : [fam]) {
    const pool = same.filter(x => cats.includes(x.cat) && familyOf(x.type) === f &&
      (f === fam || x.cat !== "7"));   // 장3화음 쪽으로 바꿀 때는 M7이 아니라 3·6화음 · add9 (G7 → G)
    if (pool.length) return pickW(pool, pool.map(x => x.w), rnd);
  }
  return null;
}

/** 표에 없는 코드(Related II · mM7 자리 등): 7화음이면 그대로, 아니면 같은 성질의 3화음 — 못 바꾸면 null */
function plainOf(q, cats) {
  const root = { l: q.root.l, a: q.root.a };
  const catOfQ = E.BY_ID[q.type].tones.some(([, d]) => d === 7) ? "7" : "other";
  let type = q.type;
  if (catOfQ !== "7" || !cats.includes("7")) {
    const tri = { maj: "maj", min: "min", dim: "dim", aug: "aug", sus: "sus4" }[familyOf(q.type)];
    if (!cats.includes("3") || !E.BY_ID[tri]) return null;
    type = tri;
  }
  return { root, rootPc: q.rootPc, type, tens: [], name: chordName({ type, tens: [], root }), romanName: null };
}

/**
 * 문제 하나 (배치 전).
 * @param key  { root, minor }
 * @param s    { range: 화성 범위 0~5, cats: 코드 모양, count: 맞힐 코드 1 | 2 }
 * @returns { bars: [[박, …], [박, …]], chords: [{ item?(코드 ②의 표 항목) | plain, beats, blank }], blanks: [자리] } 또는 null
 */
export function makeBlanks(key, s, rnd = Math.random) {
  const cats = s.range ? s.cats.filter(c => c !== "add9") : s.cats;   // add9은 다이아토닉 범위에서만 (코드 ②와 같음)
  if (!cats.includes("3") && !cats.includes("7")) return null;
  const ik = keyNamed(key.root, key.minor);
  for (let tries = 0; tries < 60; tries++) {
    const bars = barsFor();
    const beats = bars.flat(), n = beats.length;
    const qs = harmonyPhrase({ stage: s.range, chance: 1, tension: "off", slash: false, key: ik }, {}, rnd);
    // 코드 4개 — 반 묶음(1~4번째 · 5~8번째, 4·8번째가 반종지·종지)을 그대로
    const from = rnd() < 0.5 ? 0 : 4;
    const chords = [];
    let ok = true;
    for (const [i, q] of qs.slice(from, from + n).entries()) {
      const it = itemOf(key, q, s.range);
      const item = it && reshape(key, it, cats, rnd);
      const plain = !item && plainOf(q, cats);
      if (!item && !plain) { ok = false; break; }
      chords.push({ item: item || null, plain: plain || null, beats: beats[i], blank: false });
    }
    if (!ok) continue;
    const blanks = pickBlanks(s.count, i => i > 0 && !!chords[i].item, rnd);
    if (!blanks) continue;
    for (const b of blanks) chords[b].blank = true;
    return { bars, chords, blanks };
  }
  return null;
}

// ---------- "Related IIm7" 답 (2026-12-04) ----------
const DOMINANT = new Set(["dom7", "7sus4"]);
/**
 * 빈칸 chords[i]가 Related II로 읽히는지: m7 · m7(♭5)이고 다음 코드가 근음 완전4도 위의 도미넌트 7(7sus4 포함).
 * 다이아토닉 여부와 상관없음 (C장조 Em7 – A7, Gm7 – C7) — 단 그 조의 II – V7(C장조 Dm7 – G7, C단조 Dm7(♭5) – G7)은 그냥 IIm7이라 뺌 (2026-12-04)
 * @param key  { root, minor }
 */
export function isRelated(chords, i, key) {
  const c = chords[i], n = chords[i + 1];
  const x = c?.item, y = n && (n.item || n.plain);
  if (!x || !y || (x.type !== "m7" && x.type !== "m7b5")) return false;
  if (((x.rootPc - pcOf(parseName(key.root))) % 12 + 12) % 12 === 2) return false;   // 조의 II (다음이 V7)
  return DOMINANT.has(y.type) && ((y.rootPc - x.rootPc) % 12 + 12) % 12 === 5;
}
/** Related 이름: 도수 이름의 도수 자리를 "Related II"로 (Vm7(9) → Related IIm7(9)) — 분수코드는 / 앞까지 */
export function relatedName(item) {
  return "Related II" + item.romanName.split("/")[0].replace(/^[♭♯]?[IV]+/, "");
}
/**
 * 화면에 보일 도수 이름 (정답 안내 · 악보 칸): Related II 자리(item.related)는
 * 조의 다이아토닉 코드면(C장조 Em7 – A7의 Em7) 그 도수 이름(IIIm7) 그대로, 다이아토닉이 아니면(Gm7 – C7) "Related IIm7"만 (2026-12-04)
 * — 전에는 "Vm7 · Related IIm7"처럼 둘 다 적어 안내가 길었음. 답은 둘 다 받음(readRelated)
 */
export function shownRoman(item) {
  return item.related && !item.diatonic ? relatedName(item) : item.romanName;
}
/** Related II 자리 표시: related + 그 조의 다이아토닉 코드인지(diatonic — shownRoman이 씀) */
export function markRelated(item, key) {
  return { ...item, related: true, diatonic: chordsOf(key).some(x => x.rootPc === item.rootPc && x.type === item.type) };
}
/**
 * "Related"가 든 답 읽기 (코드 ③).
 * @param item     지금 빈칸 (related: Related II로 읽히는 자리인지)
 * @returns null(Related가 없음 — 보통 채점으로) · { error: "relatedType" }("Related" · "Related II"까지만 — 시도로 치지 않음) ·
 *          { error: "unknown" }(엉뚱한 표현: A Related · Related Dm7 · Related III · Related IIM7 …) ·
 *          { notRelated: true }(형식은 맞지만 Related II 자리가 아님 — 오답) · { text }(근음 이름으로 바꾼 답 — 보통 채점으로)
 */
export function readRelated(text, item, key) {
  const s = String(text || "").replace(/\s+/g, "");
  if (!/related/i.test(s)) return null;
  const m = s.match(/^related(.*)$/i);
  if (!m) return { error: "unknown" };
  if (/^I{0,2}$/i.test(m[1])) return { error: "relatedType" };
  if (!/^II/i.test(m[1])) return { error: "unknown" };
  const tail = m[1].slice(2);
  const root = item ? item.root : { l: 0, a: 0 };
  const r = readAnswer(rootText(root) + tail, key);
  if (r.error || r.roman || (r.chord.type !== "m7" && r.chord.type !== "m7b5")) return { error: "unknown" };
  if (!item?.related) return { notRelated: true };
  return { text: rootText(root) + tail };
}
