// ===== 청음 연습 — 코드 ③ 빈칸 맞히기: 문제 만들기 · 진행 소리 · 두 마디 악보 (화면 흐름은 ear/chord1.js가 함께 씀) =====
// 2026-12-04. 규칙은 chordoven-spec.md "청음 연습" 코드 ③. 출제(진행·빈칸)는 ear/blanks.js.
//   - 코드 ②와 같은 패널·같은 설정 화면(값은 따로 저장 — chord-settings.js, 2026-12-04)(조성 · 화성 범위 · 코드 모양 · 자리바꿈 · 텐션 · 분수코드)을 쓰고, ③에만 맞힐 코드 개수 · BPM · 메트로놈.
//     도수 칩 · 문제마다 기준 코드 재생은 ③에 없음
//   - 지금 맞힐 빈칸 하나를 chord1.js의 문제(C.q · C.item)로 두어서 채점 · 내 답 듣기 · 펼쳐 듣기 · 큰보표는 코드 ②와 같은 길로.
//     빈칸이 둘이면 앞 빈칸부터 — 맞히면 다음 빈칸으로(advance)
//   - 소리: 카운트인 두 박 → 두 마디를 BPM대로 (메트로놈을 켜면 박마다 클릭). 시작 · 조 바꿈 때만 앞에 스케일
//   - 빈칸 뒤 코드가 그 V7이면 "Related IIm7"도 정답 (item.related — blanks.js isRelated · readRelated, 2026-12-04)
//   - 빈칸에만 텐션(코드 ②와 같은 규칙) · 분수코드(전위형만 — 하이브리드는 진행의 화성이 바뀌어서 쓰지 않음)
import { $, esc, toast } from "../common/dom.js";
import { t } from "../i18n/index.js";
import * as Ins from "./instruments.js";
import { makeBlanks, isRelated } from "./blanks.js";
import { makeChordOf, makeSlashOf, SLASH_RATE } from "./chords.js";
import { allowedTens, withTens, inversionOf } from "./nondiatonic.js";

export const BPM_MIN = 40, BPM_MAX = 160, BPM_DEFAULT = 80;
const COUNT_IN = 2;        // 카운트인 박 수
const LAST_RING = 0.8;     // 마지막 코드는 박보다 조금 더 울림(초)
const VOICE_TRIES = 10;    // 코드마다 배치 후보 수 (앞 코드에서 덜 움직이는 것)

let h = null;              // chord1.js가 넘겨주는 것 (initChord3)
// 문제: chords [{ item?, plain?, beats, blank, q(배치), state: null | "good" | "shown" }], bars, blanks(자리), cur(지금 빈칸 순번)
const P = { chords: [], bars: [], blanks: [], cur: 0 };

/**
 * 처음 한 번.
 * @param helpers  { C, S2(), key2(), chordAt(bass, upper, at, dur), play(notes, len, onEnd), playIntro(parts), render(), lowest() }
 */
export function initChord3(helpers) { h = helpers; }

/** 시작 전으로 */
export function resetChord3() { Object.assign(P, { chords: [], bars: [], blanks: [], cur: 0 }); }

/** 코드 모양에 3화음이나 7화음이 있는지 (없으면 진행을 만들 수 없음) */
export const canMake3 = cats => cats.includes("3") || cats.includes("7");

/** 위 화음 움직임 (맨 위 음은 2배) — 해결 듣기와 같은 방식 */
function moveCost(from, to) {
  if (!from) return 0;
  return from.reduce((a, m) => a + Math.min(...to.map(x => Math.abs(x - m))), 0) + Math.abs(to.at(-1) - from.at(-1));
}

/** 빈칸 코드: 코드 ②처럼 분수코드(전위형) · 텐션을 붙여 배치 → { q, item } */
function voiceBlank(item, s, low) {
  const key = h.key2();
  if (s.slash && Math.random() < SLASH_RATE) {
    const sl = inversionOf(item, key);
    const q = sl && makeSlashOf({ inv: s.inv, bassLow: low }, sl.type, sl.root, sl.slash.bass, sl.slash.deg, sl.slash.hybrid);
    if (q) return { q, item: sl };
  }
  const tens = s.tens ? { tens: true, tenMax: s.tenMax, allowTens: allowedTens(item, key), mustTens: item.tens } : { fixTens: item.tens };
  const q = makeChordOf({ inv: s.inv, bassLow: low, ...tens }, item.type, item.root)
    || makeChordOf({ inv: s.inv, bassLow: low, fixTens: item.tens }, item.type, item.root);
  return { q, item: s.tens ? withTens(item, q.tens) : item };
}

/**
 * 새 문제 (chord1.js newQuestion이 ③일 때 부름).
 * @param intro  시작 · 조 바꿈 — 스케일부터
 * @returns 냈으면 true
 */
export function newQuestion3(intro) {
  const s = h.S2(), C = h.C;
  if (!canMake3(s.cats)) { toast(t("earC3Need37")); return false; }
  const r = makeBlanks(h.key2(), { range: s.range, cats: s.cats, count: s.c3count });
  if (!r) { toast(t("earC3Need37")); return false; }
  const low = h.lowest();
  let prevUpper = null;
  const chords = r.chords.map(c => {
    let best = null;
    if (c.blank) {
      // 빈칸: 후보 몇 개 중 앞 코드에서 덜 움직이는 배치 (텐션 · 분수코드는 후보마다 따로 뽑힘)
      for (let k = 0; k < VOICE_TRIES; k++) {
        const v = voiceBlank(c.item, s, low);
        if (v.q && (!best || moveCost(prevUpper, v.q.upper.map(n => n.midi)) < best.cost)) best = { ...v, cost: moveCost(prevUpper, v.q.upper.map(n => n.midi)) };
      }
    } else {
      const x = c.item || c.plain;
      for (let k = 0; k < VOICE_TRIES; k++) {
        const q = makeChordOf({ inv: s.inv, bassLow: low, fixTens: x.tens || [] }, x.type, x.root);
        if (q && (!best || moveCost(prevUpper, q.upper.map(n => n.midi)) < best.cost)) best = { q, item: c.item, cost: moveCost(prevUpper, q.upper.map(n => n.midi)) };
      }
    }
    best.q.name = (best.item || c.plain).name;
    prevUpper = best.q.upper.map(n => n.midi);
    return { ...c, item: best.item, q: best.q, state: null };
  });
  // 다음 코드가 그 V7이면 Related II로도 답할 수 있음 (2026-12-04, blanks.js readRelated)
  for (const b of r.blanks) if (isRelated(chords, b, h.key2())) chords[b].item = { ...chords[b].item, related: true };
  Object.assign(P, { chords, bars: r.bars, blanks: r.blanks, cur: 0 });
  Object.assign(C, { phase: "ask", wrong: null, tries: 0, solved: false, intro: false });
  focusBlank();
  if (intro) { h.playIntro([["scale", "earPlayingScale"]]); return true; }
  h.render();
  playAll();
  return true;
}

/** 지금 빈칸을 chord1.js의 문제로 */
function focusBlank() {
  const c = P.chords[P.blanks[P.cur]];
  h.C.q = c.q; h.C.item = c.item;
}

/**
 * 진행 소리 (at초부터): 카운트인(countIn이면) → 코드마다 박대로. 메트로놈을 켜면 두 마디 동안 박마다 클릭(마디 첫 박은 강하게)
 * @returns { notes, len(초) }
 */
export function progNotes(at = 0, countIn = true) {
  const s = h.S2(), beat = 60 / s.c3bpm;
  const notes = [];
  if (countIn) for (let b = 0; b < COUNT_IN; b++) notes.push({ click: true, accent: b === 0, at: at + b * beat });
  const t0 = at + (countIn ? COUNT_IN * beat : 0);
  if (s.c3metro) for (let b = 0; b < 8; b++) notes.push({ click: true, accent: b % 4 === 0, at: t0 + b * beat });
  let pos = 0;
  P.chords.forEach((c, i) => {
    const last = i === P.chords.length - 1;
    notes.push(...h.chordAt(c.q.bass.midi, c.q.upper.map(n => n.midi), t0 + pos * beat, c.beats * beat + (last ? LAST_RING : 0.05)));
    pos += c.beats;
  });
  return { notes, len: t0 - at + pos * beat + LAST_RING };
}

/** 큰 ▶ · Space: 진행 전체 (카운트인부터) — countIn이 거짓이면 바로 */
export function playAll(countIn = true) {
  if (!P.chords.length || h.C.intro) return;
  const p = progNotes(0, countIn);
  h.play(p.notes, p.len);
}

/** 맞힌 빈칸: 다음 빈칸이 있으면 그리로 옮기고 true, 마지막이었으면 false */
export function advance3() {
  P.chords[P.blanks[P.cur]].state = "good";
  if (P.cur + 1 >= P.blanks.length) return false;
  P.cur++;
  focusBlank();
  return true;
}

/** 정답 확인: 남은 빈칸을 모두 보여 줌 → 보여 준 코드들의 정답 글자 목록 */
export function revealAll3() {
  const out = [];
  for (let k = P.cur; k < P.blanks.length; k++) {
    const c = P.chords[P.blanks[k]];
    if (c.state !== "good") { c.state = "shown"; out.push(c.item); }
  }
  P.cur = P.blanks.length - 1;
  focusBlank();
  return out;
}

/** 빈칸이 여럿이고 아직 마지막 빈칸이 아닌지 (안내 문구) */
export const moreBlanks = () => P.blanks.length > 1 && P.cur < P.blanks.length - 1;

/** 두 마디 악보: 마디마다 칸(박 수만큼 넓게) — 코드 이름 + 도수, 빈칸은 "?"(지금 빈칸은 테두리), 맞힌 빈칸은 초록 */
export function renderSheet3(on, done) {
  const el = $("earC3Sheet");
  el.hidden = !on || !P.chords.length;   // 시작 전에는 숨김 (폰 세로에서 [▶ 시작]과 겹쳐서)
  if (el.hidden) return;
  let i = 0;
  el.innerHTML = P.bars.map(bar => `<div class="ear-c3-bar">` + bar.map(() => {
    const c = P.chords[i++], x = c.item || c.plain;
    const open = c.blank && !c.state && !done;
    const cur = open && P.blanks[P.cur] === i - 1;
    const cls = ["ear-c3-cell", c.blank ? "blank" : "", cur ? "cur" : "", c.state === "good" ? "good" : c.state === "shown" ? "shown" : ""].filter(Boolean).join(" ");
    const body = open ? `<span class="nm">?</span>` : `<span class="nm">${esc(x.name)}</span>${x.romanName ? `<span class="rn">${esc(x.romanName)}</span>` : ""}`;
    return `<div class="${cls}" style="flex-grow:${c.beats}"${open ? ` aria-label="${esc(t("earC3Blank"))}"` : ""}>${body}</div>`;
  }).join("") + `</div>`).join("");
}
