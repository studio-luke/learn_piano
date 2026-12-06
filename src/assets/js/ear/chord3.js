// ===== 청음 연습 — 코드 ③ 빈칸 맞히기 · ④ 코드 진행: 문제 만들기 · 진행 소리 · 칸 악보 (화면 흐름은 ear/chord1.js가 함께 씀) =====
// 2026-12-04. 규칙은 chordoven-spec.md "청음 연습" 코드 ③ · ④. 출제는 ③ ear/blanks.js · ④ ear/prog4.js.
//   - 코드 ②와 같은 패널 · 같은 설정 화면(값은 단계마다 따로 저장 — chord-settings.js)을 쓰고, ③ · ④에만 BPM · 메트로놈,
//     ③에만 맞힐 코드 개수, ④에만 마디 수 · 한 마디 코드 수 · 조성 없이. 도수 칩 · 문제마다 기준 코드 재생은 없음
//   - 지금 맞힐 빈칸 하나를 chord1.js의 문제(C.q · C.item)로 두어서 채점 · 내 답 듣기 · 펼쳐 듣기 · 큰보표는 코드 ②와 같은 길로.
//     빈칸이 여럿이면 앞 빈칸부터 — 맞히면 다음 빈칸으로(advance). ④는 모든 칸이 빈칸, [이 칸 정답]도 다음 칸으로
//   - 소리: 카운트인 두 박 → 진행을 BPM대로 (메트로놈을 켜면 박마다 클릭). 시작 · 조 바꿈 때만 앞에 스케일(조성 없이는 없음)
//   - ③④ 칸을 누르면 그 코드부터 바로(카운트인 없이) 재생, 재생 중에는 소리 나는 칸을 표시 (2026-12-04 — ④는 재생 막대 대신, ③도 같게)
//   - 빈칸 뒤 코드가 그 V7이면 "Related IIm7"도 정답 (item.related — blanks.js isRelated · readRelated, 2026-12-04)
//   - ③: 빈칸에만 텐션(코드 ②와 같은 규칙) · 분수코드(전위형만 — 하이브리드는 진행의 화성이 바뀌어서 쓰지 않음).
//     ④: 텐션 · 분수코드는 생성기가 정한 그대로
import { $, esc, toast } from "../common/dom.js";
import { t } from "../i18n/index.js";
import { makeBlanks, isRelated, markRelated, shownRoman } from "./blanks.js";
import { makeProg4 } from "./prog4.js";
import { makeChordOf, makeSlashOf, SLASH_RATE } from "./chords.js";
import { allowedTens, withTens, inversionOf } from "./nondiatonic.js";

export const BPM_MIN = 40, BPM_MAX = 160, BPM_DEFAULT = 80;
const COUNT_IN = 2;        // 카운트인 박 수
const LAST_RING = 0.8;     // 마지막 코드는 박보다 조금 더 울림(초)
const VOICE_TRIES = 10;    // 코드마다 배치 후보 수 (앞 코드에서 덜 움직이는 것)

let h = null;              // chord1.js가 넘겨주는 것 (initChord3)
// 문제: chords [{ item?, plain?, beats, blank, q(배치), state: null | "good" | "shown" }], bars, blanks(자리), cur(지금 빈칸 순번)
// playAt: 재생 중인 박(0부터, 없으면 -1)
const P = { chords: [], bars: [], blanks: [], cur: 0, playAt: -1 };
const four = () => h.level() === "chord4";
const totalBeats = () => P.chords.reduce((a, c) => a + c.beats, 0);

/**
 * 처음 한 번.
 * @param helpers  { C, S2(), key2(), tonal(), level(), chordAt(bass, upper, at, dur), play(notes, len, onEnd), seq(), playIntro(parts), render(), lowest() }
 */
export function initChord3(helpers) {
  h = helpers;
  initCellPlay();
}

/** 시작 전으로 */
export function resetChord3() { Object.assign(P, { chords: [], bars: [], blanks: [], cur: 0, playAt: -1 }); }

/** 코드 모양에 3화음이나 7화음이 있는지 (없으면 진행을 만들 수 없음 — ③) */
export const canMake3 = cats => cats.includes("3") || cats.includes("7");

/** 위 화음 움직임 (맨 위 음은 2배) — 해결 듣기와 같은 방식 */
function moveCost(from, to) {
  if (!from) return 0;
  return from.reduce((a, m) => a + Math.min(...to.map(x => Math.abs(x - m))), 0) + Math.abs(to.at(-1) - from.at(-1));
}

/** ③ 빈칸 코드: 코드 ②처럼 분수코드(전위형) · 텐션을 붙여 배치 → { q, item } */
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

/** 정해진 코드 그대로 배치 (③의 보이는 코드 · ④의 모든 코드 — 분수코드면 그 베이스로) */
function voiceFixed(x, s, low) {
  if (x.slash) return makeSlashOf({ inv: s.inv, bassLow: low }, x.type, x.root, x.slash.bass, x.slash.deg, x.slash.hybrid)
    || makeChordOf({ inv: s.inv, bassLow: low, fixTens: [] }, x.type, x.root);
  return makeChordOf({ inv: s.inv, bassLow: low, fixTens: x.tens || [] }, x.type, x.root);
}

/**
 * 새 문제 (chord1.js newQuestion이 ③ · ④일 때 부름).
 * @param intro  시작 · 조 바꿈 — 스케일부터 (조성 없이는 스케일 없이 바로)
 * @returns 냈으면 true
 */
export function newQuestion3(intro, saved = null) {
  const s = h.S2(), C = h.C;
  // 틀린 문제 다시 풀기 (2026-12-06, ear/review.js): 저장해 둔 진행 그대로 — 배치 · Related II 표시까지 들어 있음
  if (saved) return start3(saved.chords.map(c => ({ ...c, state: null })), saved.bars, saved.blanks, intro);
  let r;
  if (four()) r = makeProg4(h.key2(), { range: s.range, split: s.c4split, tens: s.tens, tenMax: s.tenMax, slash: s.slash, atonal: s.atonal });
  else {
    if (!canMake3(s.cats)) { toast(t("earC3Need37")); return false; }
    r = makeBlanks(h.key2(), { range: s.range, cats: s.cats, count: s.c3count });
    if (!r) { toast(t("earC3Need37")); return false; }
  }
  const low = h.lowest();
  let prevUpper = null;
  const chords = r.chords.map(c => {
    let best = null;
    for (let k = 0; k < VOICE_TRIES; k++) {
      // 후보 몇 개 중 앞 코드에서 덜 움직이는 배치 (③의 빈칸은 텐션 · 분수코드도 후보마다 따로 뽑힘)
      const v = c.blank && !four() ? voiceBlank(c.item, s, low) : { q: voiceFixed(c.item || c.plain, s, low), item: c.item };
      if (!v.q) continue;
      const cost = moveCost(prevUpper, v.q.upper.map(n => n.midi));
      if (!best || cost < best.cost) best = { ...v, cost };
    }
    best.q.name = (best.item || c.plain).name;
    prevUpper = best.q.upper.map(n => n.midi);
    return { ...c, item: best.item, q: best.q, state: null };
  });
  // 다음 코드가 그 V7이면 Related II로도 답할 수 있음 (2026-12-04, blanks.js readRelated) — 조성 없이는 없음
  if (h.tonal()) for (const b of r.blanks) if (isRelated(chords, b, h.key2())) chords[b].item = markRelated(chords[b].item, h.key2());
  return start3(chords, r.bars, r.blanks, intro);
}
/** 만든(또는 되살린) 진행으로 문제 시작 */
function start3(chords, bars, blanks, intro) {
  const C = h.C;
  Object.assign(P, { chords, bars, blanks, cur: 0, playAt: -1 });
  Object.assign(C, { phase: "ask", wrong: null, tries: 0, solved: false, intro: false });
  focusBlank();
  // 문제 진행은 필수 재생 — 끝까지 듣는 동안 입력을 잠그고 울리는 칸에 밑줄 (2026-12-04, 전에는 진행이 시작되면 바로 풀렸음)
  h.playIntro(intro && h.tonal() ? [["scale", "earPlayingScale"], [progPart, "earPlayingProg"]] : [[progPart, "earPlayingProg"]]);
  return true;
}
/** 다시 풀기용 문제 전체 (chord1.js recBegin → record.js) — 푸는 중에 바뀌는 state는 빼고 */
export const snapshot3 = () => ({ chords: P.chords.map(c => ({ ...c, state: null })), bars: P.bars, blanks: P.blanks });

/** 필수 재생의 진행 묶음 (chord1.js playIntro) — isProg: 문제 소리를 따로 붙이지 않고, 울리는 칸을 따라감(follow) */
function progPart(at) {
  const p = progNotes(at);
  return { notes: p.notes, len: p.len, start: p.start, beat: p.beat };
}
progPart.isProg = true;

/** 지금 빈칸을 chord1.js의 문제로 */
function focusBlank() {
  const c = P.chords[P.blanks[P.cur]];
  h.C.q = c.q; h.C.item = c.item;
}

/**
 * 진행 소리 (at초부터): 카운트인(countIn이면) → fromBeat박부터 코드마다 박대로. 메트로놈을 켜면 그 동안 박마다 클릭(마디 첫 박은 강하게)
 * @returns { notes, len(초), start(진행이 시작되는 초), beat(한 박 초) }
 */
export function progNotes(at = 0, countIn = true, fromBeat = 0, toBeat = null) {
  const s = h.S2(), beat = 60 / s.c3bpm, total = toBeat ?? totalBeats();   // toBeat: 그 박에서 끝냄 (칸을 눌러 그 코드만 — 2026-12-05)
  const notes = [];
  if (countIn) for (let b = 0; b < COUNT_IN; b++) notes.push({ click: true, accent: b === 0, at: at + b * beat });
  const t0 = at + (countIn ? COUNT_IN * beat : 0);
  if (s.c3metro) for (let b = fromBeat; b < total; b++) notes.push({ click: true, accent: b % 4 === 0, at: t0 + (b - fromBeat) * beat });
  let pos = 0;
  P.chords.forEach((c, i) => {
    const end = pos + c.beats, last = end >= total;
    if (end > fromBeat && pos < total) {   // 그 박이 이 코드 중간이면 남은 박만
      const from = Math.max(pos, fromBeat);
      notes.push(...h.chordAt(c.q.bass.midi, c.q.upper.map(n => n.midi), t0 + (from - fromBeat) * beat, (end - from) * beat + (last ? LAST_RING : 0.05)));
    }
    pos = end;
  });
  return { notes, len: t0 - at + (total - fromBeat) * beat + LAST_RING, start: t0, beat };
}

/** 큰 ▶ · Space: 진행 전체 (카운트인부터) — countIn이 거짓이면 바로. fromBeat ~ toBeat: 누른 칸의 코드만 (③④) */
export function playAll(countIn = true, fromBeat = 0, toBeat = null) {
  if (!P.chords.length || h.C.intro) return;
  const p = progNotes(0, countIn, fromBeat, toBeat);
  h.playQ(p.notes, p.len);   // 울리는 동안 큰 ▶는 ■ (chord1.js)
  follow(p.start, p.beat, fromBeat, toBeat);
}

/** ③④ 재생 중 지금 박 따라가기 (소리가 바뀌면 — chord1.js seq — 멈춤). start = 지금부터 진행이 시작되는 초 */
export function follow(start, beat, fromBeat, toBeat = null) {
  const my = h.seq(), t0 = performance.now() + start * 1000, total = toBeat ?? totalBeats();
  const step = () => {
    if (h.seq() !== my) { P.playAt = -1; drawPlay(); return; }
    const b = fromBeat + Math.floor((performance.now() - t0) / (beat * 1000));
    if (b >= total) { P.playAt = -1; drawPlay(); return; }
    if (b !== P.playAt) { P.playAt = b; drawPlay(); }
    requestAnimationFrame(step);
  };
  P.playAt = performance.now() < t0 ? -1 : fromBeat;
  requestAnimationFrame(step);
}

/** 맞힌 빈칸(또는 [이 칸 정답]으로 보여 준 칸 — state "shown"): 다음 빈칸이 있으면 그리로 옮기고 true, 마지막이었으면 false */
export function advance3(state = "good") {
  P.chords[P.blanks[P.cur]].state = state;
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

/** 지금 문제의 빈칸 코드 이름들, 앞에서부터 (기록용 — ear/record.js, 2026-12-06) */
export const blankNames = () => P.blanks.map(i => P.chords[i].q.name);
/** 지금 문제의 빈칸 수 (시작 전이면 0) */
export const blankCount = () => P.blanks.length;
/** 빈칸이 여럿이고 아직 마지막 빈칸이 아닌지 (안내 문구) */
export const moreBlanks = () => P.blanks.length > 1 && P.cur < P.blanks.length - 1;

/**
 * 칸 악보: 마디마다 칸(박 수만큼 넓게) — 코드 이름 + 도수, 빈칸은 "?"(지금 빈칸은 테두리), 맞힌 빈칸은 초록.
 * ④는 한 줄에 4마디(폰 2마디 — ear-chord.css). 재생 중인 칸은 표시, 칸을 누르면 그 코드부터 재생(③④).
 * 폰에서는 악보가 두 줄 높이로 고정되고 칸 안에서 스크롤 — 지금 칸 · 재생 중인 칸이 있는 줄을 보여 줌 (2026-12-04, showRow)
 */
export function renderSheet3(on, done) {
  const el = $("earC3Sheet");
  el.hidden = !on || !P.chords.length;   // 시작 전에는 숨김 (폰 세로에서 [▶ 시작]과 겹쳐서)
  el.classList.toggle("c4", four());
  if (el.hidden) return;
  let i = 0;
  el.innerHTML = P.bars.map(bar => `<div class="ear-c3-bar">` + bar.map(() => {
    const c = P.chords[i++], x = c.item || c.plain;
    const open = c.blank && !c.state && !done;
    const cur = open && P.blanks[P.cur] === i - 1;
    const cls = ["ear-c3-cell", c.blank ? "blank" : "", cur ? "cur" : "", c.state === "good" ? "good" : c.state === "shown" ? "shown" : ""].filter(Boolean).join(" ");
    const body = open ? `<span class="nm">?</span>` : `<span class="nm">${esc(x.name)}</span>${x.romanName ? `<span class="rn">${esc(shownRoman(x))}</span>` : ""}`;
    return `<div class="${cls}" data-chord="${i - 1}" style="flex-grow:${c.beats}"${open ? ` aria-label="${esc(t("earC3Blank"))}"` : ""}>${body}</div>`;
  }).join("") + `</div>`).join("");
  drawPlay();
}

// ---------- ③④ 재생 위치 ----------
/** 재생 중인 칸 표시 다시 그리기 + 그 칸(없으면 지금 빈칸)이 있는 줄 보이기 */
function drawPlay() {
  if (!P.chords.length) return;
  const at = chordAtBeat(P.playAt), sheet = $("earC3Sheet");
  sheet.querySelectorAll("[data-chord]").forEach(el => el.classList.toggle("play", +el.dataset.chord === at));
  showRow(sheet.querySelector(`[data-chord="${at}"]`) || sheet.querySelector(".cur"));
}
/** 박 → 그 박에 울리는 코드 번호 (없으면 -1) */
function chordAtBeat(beat) {
  let start = 0;
  return P.chords.findIndex(c => { const hit = beat >= start && beat < start + c.beats; start += c.beats; return hit; });
}
/** 악보가 칸 안에서 스크롤될 때(폰): 그 칸의 마디 줄이 보이게 스크롤 (컴퓨터에서는 스크롤이 없어 아무 일도 안 함) */
function showRow(cell) {
  const sheet = $("earC3Sheet");
  if (!cell || sheet.scrollHeight <= sheet.clientHeight) return;
  const bar = cell.closest(".ear-c3-bar");
  const top = bar.offsetTop, bottom = top + bar.offsetHeight;   // .ear-c3-sheet.c4가 position: relative라 악보 안에서의 위치
  if (top < sheet.scrollTop) sheet.scrollTop = top;
  else if (bottom > sheet.scrollTop + sheet.clientHeight) sheet.scrollTop = bottom - sheet.clientHeight;
}
/** 코드 i가 시작하는 박 */
const beatOf = i => P.chords.slice(0, i).reduce((a, c) => a + c.beats, 0);
/** ③④ 칸을 누르면 그 코드만 바로(카운트인 없이) 재생 — 재생 중이어도 그 자리에서 다시
 *  (2026-12-04 그 코드부터 끝까지 → 2026-12-05 그 코드만) */
function initCellPlay() {
  $("earC3Sheet").addEventListener("click", e => {
    const cell = e.target.closest("[data-chord]");
    if (!cell || !P.chords.length || h.C.intro) return;
    const i = +cell.dataset.chord;
    playAll(false, beatOf(i), beatOf(i) + P.chords[i].beats);
  });
}
