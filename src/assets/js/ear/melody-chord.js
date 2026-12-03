// ===== 청음 연습 — 단음 ② 멜로디 밑의 코드 하나 (순수 함수 → tests/ear.test.js) =====
// 2026-12-04. 규칙은 chordoven-spec.md "청음 연습" ② "마지막 음". 요약:
//   - 문제마다 그 조에서 나올 수 있는 코드 하나를 먼저 고르고, 멜로디(4·5음)를 그 코드 위에서 만듦 — 말이 되는 멜로디를 만들기 위한 장치라
//     코드는 보여 주지도 들려주지도 않음
//   - "조 밖의 음 포함" 꺼짐: 다이아토닉 7화음 중에서(코드 ②의 표 — 단조는 자연·화성·가락단음계의 코드).
//     켜짐: 다이아토닉 밖 코드 중에서만 — 코드 ②의 화성 범위 '모달'까지 전부(세컨더리 · SubV7 · SDM · 디미니시드 · 모달,
//     nondiatonic.js). 칸(세컨더리 …)을 고르게 뽑고 그 안에서 도수 칩·비율대로
//   - 멜로디는 단음 ③과 같은 규칙(harmony.js melodyOverChords): 화성음 위주, 비화성음은 그 코드의 음계에서,
//     어보이드 노트는 다음 음에서 해결, 순차 우선, 앞 음에서 옥타브 이내. 음은 8분음표로 놓고 셈(1·3·5번째 음이 강박)
//   - 조 밖 코드면 조 밖의 음이 멜로디에 하나 이상 (그래야 조 밖이라는 게 들림)
// 단음 ③의 코드 하나짜리 문제(1마디 · 개연성 높음 + 조 밖의 음 포함)도 oneChord로 조 밖 코드를 고름 (harmony-chords.js)
import { Engine as E } from "../core/engine.js";
import { chordsOf, pickFrom } from "./diatonic.js";
import { nonDiatonic, STAGES } from "./nondiatonic.js";
import { keyNotes, parseName, pcOf } from "./theory.js";
import { melodyOverChords, pickContour } from "./harmony.js";

const mod12 = n => ((n % 12) + 12) % 12;
// 으뜸음에서의 반음 — 다이아토닉 코드의 음계 (단조 V7 · VII°7은 화성단음계, IV7 · VIm7(♭5)는 도리안)
const KEY_SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };
// 근음에서의 반음 — 도미넌트 7의 음계 (코드 ② 텐션 규칙과 같은 갈래)
const DOM_SCALES = { lyd: [0, 2, 4, 6, 7, 9, 10], minorTarget: [0, 1, 4, 5, 7, 8, 10], majorTarget: [0, 2, 4, 5, 7, 9, 10] };

/** 다이아토닉 코드의 음계 이름 (코드 ② nondiatonic.js diaScale과 같은 규칙) */
function diaScale(item, key) {
  if (!key.minor) return "major";
  if ((item.deg === 5 && (item.type === "dom7" || item.type === "7sus4")) || item.type === "dim7") return "harmonic";
  if ((item.deg === 4 && item.type === "dom7") || (item.deg === 6 && item.acc === 0 && item.type === "m7b5")) return "dorian";
  return "minor";
}

/** 글자 l에서 높이 pc가 되는 철자 */
function spell(l, pc) {
  let a = mod12(pc - pcOf({ l, a: 0 }));
  if (a > 6) a -= 12;
  return { l, a };
}

/**
 * 코드 ②의 표 항목(다이아토닉 · 다이아토닉 밖) → 멜로디가 쓰는 코드 모양 (harmony.js와 같음: root, tones, pcs, avoid, src, name).
 * 음계(src): 도미넌트 7은 갈래대로(리디안 도미넌트 · 단조 목적 코드 쪽 · 믹솔리디안), 빌려 온 코드는 그 선법, 다이아토닉은 조의 음계.
 * 음계에 코드 음이 다 있으면 근음 글자부터 차례로 철자를 붙이고, 아니면(디미니시드 · mM7 · augM7) 조의 음계 글자에 코드 철자를 덮음.
 * 어보이드 노트 = 음계 음 중 코드 음의 반음 위 (atonal.js earChordOf와 같음), 7sus4는 장3도도, °7은 없음
 */
export function chordShape(key, item) {
  const root = item.altRoot || item.root;   // 도수대로 쓴 철자 (E♭장조 ♭IIM7 = F♭M7 — 음계가 조의 글자를 따르게, 읽기 어려운 음은 easyNotes가 바꿈)
  const rootPc = pcOf(root), T = E.BY_ID[item.type];
  const tones = T.tones.map(([semi, deg]) => spell((root.l + deg - 1) % 7, mod12(rootPc + semi)));
  const pcs = new Set(tones.map(pcOf));
  const tonicPc = pcOf(parseName(key.root));
  let scalePcs;
  if (DOM_SCALES[item.tenRule]) scalePcs = DOM_SCALES[item.tenRule].map(s => mod12(rootPc + s));
  else if (item.scale) scalePcs = [...item.scale];
  else if (!item.stage) scalePcs = KEY_SCALES[diaScale(item, key)].map(s => mod12(tonicPc + s));
  let src;
  if (scalePcs && scalePcs.length === 7 && [...pcs].every(pc => scalePcs.includes(pc))) {
    src = scalePcs.map(pc => mod12(pc - rootPc)).sort((a, b) => a - b).map((s, i) => spell((root.l + i) % 7, mod12(rootPc + s)));
  } else {
    src = keyNotes(key).scale.map(n => tones.find(t => t.l === n.l) || n);
    src = src.filter((n, i) => pcs.has(pcOf(n)) || !src.some((m, j) => j !== i && pcOf(m) === pcOf(n)));   // 같은 높이가 둘이면 코드 음만
  }
  const avoid = new Set();
  if (item.type !== "dim7") for (const n of src) {
    const pc = pcOf(n);
    if (!pcs.has(pc) && pcs.has(mod12(pc - 1))) avoid.add(pc);
  }
  if (item.type === "7sus4") avoid.add(mod12(rootPc + 4));
  return { root, type: item.type, tones, pcs, avoid, src, name: item.name, chromatic: !!item.stage, item };
}

/**
 * 코드 하나 고르기 (7화음만).
 * @param chromatic  false = 다이아토닉 중에서, true = 다이아토닉 밖(화성 범위 '모달'까지) 중에서만
 * @returns chordShape
 */
export function oneChord(key, chromatic, rnd = Math.random) {
  if (!chromatic) return chordShape(key, pickFrom(chordsOf(key).filter(x => x.cat === "7"), null, rnd));
  const all = nonDiatonic(key).filter(x => x.cat === "7");
  const stages = STAGES.slice(1).map((_, i) => all.filter(x => x.stage === i + 1)).filter(a => a.length);
  const items = stages[Math.floor(rnd() * stages.length)];
  return chordShape(key, pickFrom(items, null, rnd));
}

const CHROMA = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
/** 조의 음이 아닌데 읽기 어려운 철자(겹변화표, E♯ B♯ C♭ F♭)인 음을 흔한 이름으로 — 높이는 그대로 (F♯장조의 E♯처럼 조의 음은 그대로) */
function easyNotes(key, notes) {
  const own = keyNotes(key).diatonic;
  return notes.map(n => {
    const hard = Math.abs(n.a) >= 2 || (n.a === 1 && (n.l === 2 || n.l === 6)) || (n.a === -1 && (n.l === 0 || n.l === 3));
    if (!hard || own.some(m => m.l === n.l && m.a === n.a)) return n;
    const [l, a] = CHROMA[mod12(n.midi)];
    return { ...n, l, a, oct: Math.floor(n.midi / 12) - 1 };
  });
}

// 음 n개를 8분음표로 (강박·약박을 번갈아 — 어보이드 노트는 약박에만 오게)
const rhythmOf = n => Array.from({ length: n }, (_, i) => ({ pos: i * 2, dur: 2 }));

/**
 * 단음 ② 멜로디: 코드 하나를 고르고 그 위에 len음. 조 밖 코드면 조 밖의 음이 하나 이상 든 멜로디만 (안 되면 코드부터 다시)
 * @returns { notes: [{ l, a, oct, midi } × len], chord }
 */
export function melodyOverOne(key, chromatic, rnd = Math.random, len = 4) {
  const inKey = new Set(keyNotes(key).diatonic.map(pcOf));
  let last = null;
  for (let tries = 0; tries < 60; tries++) {
    const chord = oneChord(key, chromatic, rnd);
    const contour = pickContour(key, 1, "mid", rnd);
    const tokens = melodyOverChords(key, rhythmOf(len), [chord], 2 * len, rnd, contour, { min: 4, chance: "mid", chromatic: false });
    if (!tokens) continue;
    const notes = easyNotes(key, tokens.map(x => x.note));
    last = { notes, chord };
    if (!chromatic || notes.some(n => !inKey.has(mod12(n.midi)))) return last;
  }
  return last;
}
