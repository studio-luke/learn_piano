// ===== 청음 연습 — 코드 단계(①~④)의 소리 =====
// 2026-12-06 ear/chord1.js에서 나눔 (코드는 옮기기만 함 — 문제 상태 C를 보는 부분은 chord1.js에 남김).
// 하는 일: 소리 내기·멈추기(seq 번호로 앞 소리의 예약을 취소), 큰 ▶ ↔ ■ 표시, 코드 한 번 "짠"·펼쳐 듣기·해결 듣기의 음 목록,
// 코드 ②의 기준 소리 묶음(스케일·다이아토닉 상행·1-6-2-5-1·으뜸화음), 내 답 듣기의 베이스·배치 옮기기
import { $ } from "../common/dom.js";
import { t } from "../i18n/index.js";
import { Engine as E } from "../core/engine.js";
import * as Ins from "./instruments.js";
import { scalePairs, ascendingChords, cadenceChords } from "./diatonic.js";
import { resolveVoicing } from "./nondiatonic.js";
import { key2 } from "./chord-settings.js";

export const DUR = 2.2, VEL = 0.42, BASS_VEL = 0.5;   // 코드 한 번 "짠"의 길이(초)·세기
const ARP_STEP = 0.32;                                // 펼쳐 듣기: 음 사이 간격(초)
// 코드 ② 기준 소리의 박자(초): 스케일 음 간격(단음과 같음) · 다이아토닉 상행 코드 간격(2026-11-28 0.5초) ·
// 1-6-2-5-1 코드 간격 · 묶음 사이 쉼 · 문제마다 으뜸화음 길이
const SCALE_STEP = 0.42, ASC_STEP = 0.5, CAD_STEP = 0.9, TONIC_DUR = 1.2;
export const PART_GAP = 0.45;
const RES_STEP = 1.1, RES_LAST = 1.8;   // 해결 듣기: 문제 코드 길이 · 목적 코드 길이(초)

let inst = () => "piano";   // 고른 악기 id (pages/ear.js → chord1.js initChord1이 넘겨줌)
/** 처음 한 번: 고른 악기를 알려 주는 함수 */
export function initChordSound(getInst) { inst = getInst; }

// ---------- 소리 내기 ----------
// 이어서 울리는 소리(코드 ②의 기준 소리)는 끝나는 시각에 할 일을 setTimeout으로 — 새 소리를 내면 앞의 것을 취소(seq 번호)
let seq = 0, timers = [];
/** 지금 소리 번호 — 그사이 새 소리를 냈는지 비교할 때 (chord3.js) */
export const seqNow = () => seq;
export function stopSound() { seq++; timers.forEach(clearTimeout); timers = []; Ins.stopAll(); setReplaying(false); }
/** sec초 뒤에 할 일 — 그사이 새 소리를 내거나 멈추면 취소 */
export function after(sec, fn) {
  const my = seq;
  timers.push(setTimeout(() => { if (my === seq) fn(); }, sec * 1000));
}
/** 큰 ▶ ↔ ■: 문제 소리(코드 · ③④ 진행)가 울리는 동안 ■ — 누르면 멈춤, 다 울리면 ▶로 (2026-12-04, 단음 단계와 같은 모양) */
let replaying = false;
export const isReplaying = () => replaying;
function setReplaying(on) {
  replaying = on;
  $("btnCReplay").classList.toggle("stop", on);
  $("btnCReplay").setAttribute("aria-label", t(on ? "earStop" : "earReplay"));
  $("btnCReplay").title = t(on ? "earStop" : "earReplay");
}
/** 문제 소리 내기 — 끝날 때(len초 뒤) ▶로 돌아옴. 다른 소리를 내거나 멈추면(stopSound) 바로 ▶ */
export function playQ(notes, len) {
  play(notes, len, () => setReplaying(false));
  setReplaying(true);
}
export function play(notes, len = 0, onEnd = null) {
  stopSound();
  Ins.play(inst(), notes);
  if (onEnd) after(len, onEnd);
}
export const chordAt = (bass, upper, at, dur) => [{ m: bass, at, dur, vel: BASS_VEL }, ...upper.map(m => ({ m, at, dur, vel: VEL }))];
export const notesOf = (q, at = 0) => chordAt(q.bass.midi, q.upper.map(n => n.midi), at, DUR);
export function playChord(bass, upper) { play(chordAt(bass, upper, 0, DUR)); }
/** 펼쳐 듣기: 베이스부터 위로 한 음씩, 마지막 음까지 이어서 울림 */
export function arpNotes(q) {
  const ms = [q.bass.midi, ...q.upper.map(n => n.midi)];
  const total = ARP_STEP * (ms.length - 1) + DUR;
  return ms.map((m, i) => ({ m, at: i * ARP_STEP, dur: total - i * ARP_STEP, vel: i ? VEL : BASS_VEL }));
}
/** 해결 듣기: 문제 코드 → 목적 코드 (위 화음은 가까운 자리로 — nondiatonic.js resolveVoicing) → { notes, len } */
export function resolveNotes(q, target) {
  const to = resolveVoicing(q, target);
  return { notes: [...chordAt(q.bass.midi, q.upper.map(n => n.midi), 0, RES_STEP + 0.05), ...chordAt(to.bass, to.upper, RES_STEP, RES_LAST)], len: RES_STEP + RES_LAST };
}

// ---------- 코드 ②의 기준 소리 — 묶음마다 { notes, len(초) }, at부터 ----------
/** 스케일: 두 옥타브 떨어진 두 음을 함께 (악기가 낮은 음을 못 내면 아래 줄만 한 옥타브 위 — diatonic.js scalePairs) */
export function scalePart(at) {
  const low = Ins.lowest(inst()) > 36 ? Ins.lowest(inst()) : 33;
  const pairs = scalePairs(key2(), low);
  const notes = pairs.flatMap(([a, b], i) => [{ m: a, at: at + i * SCALE_STEP, dur: 0.55, vel: 0.45 }, { m: b, at: at + i * SCALE_STEP, dur: 0.55, vel: 0.45 }]);
  return { notes, len: (pairs.length - 1) * SCALE_STEP + 0.55 };
}
/** 코드 여러 개를 step 간격으로 (마지막 코드는 last초) */
function chordsPart(list, at, step, last) {
  const notes = list.flatMap((c, i) => chordAt(c.bass, c.upper, at + i * step, i === list.length - 1 ? last : step + 0.05));
  return { notes, len: (list.length - 1) * step + last };
}
export const ascPart = at => chordsPart(ascendingChords(key2()), at, ASC_STEP, 0.9);
export const cadPart = at => chordsPart(cadenceChords(key2()), at, CAD_STEP, 1.6);
/** 으뜸화음 (1-6-2-5-1의 마지막 코드와 같은 자리) */
export const tonicPart = at => { const c = cadenceChords(key2()).at(-1); return { notes: chordAt(c.bass, c.upper, at, TONIC_DUR), len: TONIC_DUR }; };

// ---------- 내 답 듣기의 배치 ----------
/** 문제 베이스에서 가장 가까운(반음 6개까지) 그 음 — 고른 악기가 못 내면 한 옥타브 위 */
export function bassNear(from, note) {
  let d = (((E.pcOf(note.l, note.a) - from) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  return from + d < Ins.lowest(inst()) ? from + d + 12 : from + d;
}
/**
 * 코드 ②의 내 답 듣기: 근음도 직접 쓰므로, 문제 배치를 통째로 내 답의 근음까지 옮긴 뒤(가까운 쪽 — 반음 6개까지) 그 위에서 바꿔 끼움.
 * 베이스가 내 답의 근음이 되고 위 화음 모양은 그대로 (2026-11-29 — 전에는 문제의 베이스를 그대로 울렸음).
 * 고른 악기가 못 내는 낮은 베이스면 한 옥타브 위로
 */
export function movedTo(q, root) {
  let d = (((E.pcOf(root.l, root.a) - q.rootPc) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  const bass = q.bass.midi + d < Ins.lowest(inst()) ? 12 : 0;
  return { ...q, bass: { ...q.bass, midi: q.bass.midi + d + bass }, upper: q.upper.map(n => ({ ...n, midi: n.midi + d })) };
}
