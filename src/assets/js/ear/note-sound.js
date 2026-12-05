// ===== 청음 연습 — 단음 소리 (스케일·기준음·문제 소리 예약, 필수 재생 중 잠금, 큰 ▶ 다시 듣기) =====
// 2026-12-03 pages/ear.js에서 나눔 (코드는 옮기기만 함). 잠금 문구는 note-state.js V.refText
import { t } from "../i18n/index.js";
import { $ } from "../common/dom.js";
import * as Ins from "./instruments.js";
import { refKey } from "./keys.js";
import { scaleMidis } from "./theory.js";
import { N, S, SHOWN, V, ctx, dictation, key, keyLabel, melodic } from "./note-state.js";
import { drawScore } from "./note-dictation.js";
import { drawStaff, renderNoteButtons } from "./note.js";
// ---------- 소리 예약과 필수 재생 중 잠금 ----------
// 필수 재생 = 새 문제를 낼 때 문제 음 앞에 저절로 들려주는 스케일(시작·조를 바꿨을 때)·기준음(문제마다 — 옵션).
// 필수 재생 동안에는 건반·오선지를 회색으로 잠그고 [기준음 듣기]·[스케일 들어보기]도 끄며, 안내 문구를
// "D Major 스케일의 첫 음을 재생 중이에요. 생략하기"처럼 바꿈 — [생략하기]는 남은 기준을 건너뛰고 바로 문제 음으로.
// 문제 음이 시작되면 풀림. 사용자가 버튼으로 다시 듣는 기준음·스케일은 잠그지 않음 (2026-11-24).
// 소리는 악기 녹음이 준비된 뒤에 실제로 시작하므로(Ins.play가 돌려주는 Promise), 그때부터 시간을 잼
export let listenTok = 0;          // 새로 듣기를 시작하거나 멈추면 +1 → 앞의 예약(문구 바꾸기·잠금 풀기)은 무시
export let timers = [];
// 필수 재생 중인 묶음들과 지금 울리는 묶음 번호 — [생략하기]는 지금 묶음만 건너뜀 (스케일 중이면 기준음부터, 2026-11-29)
export let curParts = [], curRequired = false, refPart = -1;

export const SCALE_STEP = 0.42;   // 스케일 음 사이 간격(초)
export const Q_DUR = 1.4;         // 문제 음 길이(초)
export const TONIC_DUR = 1.0;     // 기준음 길이(초)
export const GAP = 0.5;           // 스케일·기준음과 다음 소리 사이 쉼(초)
// 단음 ② 멜로디 음 사이 간격(초) — 모든 음 같은 길이. 출제 설정 "재생 속도": 느리게·보통(처음 값, 처음 만든 속도)·빠르게·매우 빠르게
// (2026-11-24, 매우 빠르게는 같은 날 추가)
export const MEL_STEPS = [0.85, 0.6, 0.4, 0.2];   // 매우 빠르게: 0.28 → 0.2초 (2026-11-24 — 더 빠르게)
export const melStep = () => MEL_STEPS[S.speed] ?? 0.6;
/** 스케일 음 목록(at초부터). { notes, end: 끝나는 시각 } */
export function scaleNotes(at) {
  const ms = scaleMidis(key());
  const notes = ms.map((m, i) => ({ m, at: at + i * SCALE_STEP, dur: i === ms.length - 1 ? 0.9 : SCALE_STEP + 0.05, vel: 0.45 }));
  return { notes, end: at + (ms.length - 1) * SCALE_STEP + 0.9 };
}
/** 기준음(으뜸음 — 스케일의 첫 음) */
export const tonicNotes = at => ({ notes: [{ m: scaleMidis(key())[0], at, dur: TONIC_DUR, vel: 0.5 }], end: at + TONIC_DUR });
/**
 * 문제 소리. 단음 ①은 문제 음 하나, ②는 멜로디(같은 길이 — 마지막 음만 조금 길게 울림).
 * qAt = 잠금을 풀 시각 = 마지막 음이 시작될 때(①은 문제 음, ②는 멜로디의 마지막 음 — 2026-11-24), shown = 건반을 칠하고 악보에 보여 줄 앞 음들(② 앞 3음, 순서 번호 idx),
 * marks = "?"가 나타날 시각들(② 숨은 음마다 — 그 음이 울리기 시작할 때)
 * from = 단음 ②·③에서 악보의 그 자리(②는 음 순서, ③은 토큰 순서)부터 들려줄 때 (2026-12-04 — 악보를 눌러 그 자리부터 재생)
 * only = from 자리 하나만 (2026-12-05 — 악보를 누르면 그 뒤로 쭉이 아니라 누른 음만)
 */
export function questionNotes(at, from = null, only = false) {
  if (dictation()) return dictationNotes(at, from, only);
  if (!melodic()) return { notes: [{ m: N.q.midi, at, dur: Q_DUR, vel: 0.55 }], end: at + Q_DUR, qAt: at, shown: [], marks: [], slots: [] };
  const step = melStep(), last = N.melody.length - 1, f = from ?? 0;
  const notes = N.melody.slice(f, only ? f + 1 : undefined).map((n, k) => ({ m: n.midi, at: at + k * step, dur: only || f + k === last ? Q_DUR : step + 0.05, vel: 0.55, i: f + k }));
  const end = notes[notes.length - 1].at;
  return {
    notes, end: end + Q_DUR, qAt: end,   // 잠금은 마지막 음이 울리기 시작할 때 풀림 (맞힐 음이 2개여도 끝까지 듣게)
    shown: notes.filter(n => n.i < SHOWN).map(n => ({ ...n, idx: n.i })),
    marks: notes.filter(n => n.i >= SHOWN).map(n => ({ at: n.at, upto: n.i + 1 })),
    slots: notes.map((n, k) => ({ at: n.at, off: k < notes.length - 1 ? notes[k + 1].at : n.at + n.dur, slot: n.i })),   // 악보 칠하기
  };
}

/**
 * 단음 ③ 소리: 카운트인 두 박("Ready" "Start" — 2026-11-24) → 멜로디 + 메트로놈(박마다, 마디 첫 박은 높게 — 늘 들림).
 * 음은 표기된 길이만큼만 울리고(조금 짧게 — 다음 음과 이어 붙지 않게) 쉼표에서는 소리가 없음.
 * count = 카운트인 글자를 바꿀 시각들, plays = 악보에서 파랗게 칠할 토큰과 시각, qAt = 마지막 음이 시작될 때(잠금을 풂)
 */
export function dictationNotes(at, from = null, only = false) {
  const beat = 60 / S.bpm, u = beat / 4;   // 박 길이·16분 길이(초)
  // 악보를 눌러 그 자리부터 들을 때(from)는 카운트인 없이 바로 — m0은 문제 처음(0박)이 있었을 시각 (2026-12-04)
  const p0 = from === null ? 0 : N.dict[from].pos;
  const m0 = from === null ? at + 2 * beat : at - p0 * u;
  const notes = from === null ? [{ click: true, accent: false, at }, { click: true, accent: false, at: at + beat }] : [];
  // 마디 수는 지금 문제의 것 (출제 설정을 바꿔도 지금 문제는 그대로 — 2026-11-24 버그: 2마디 문제에서 1마디로 바꾸면 메트로놈이 1마디만)
  const bars = N.dictBars;
  // 음 하나만 들을 때(only)는 메트로놈 없이 그 음만
  if (!only) for (let b = Math.ceil(p0 / 4); b < bars * 4; b++) notes.push({ click: true, accent: b % 4 === 0, at: m0 + b * beat });
  const plays = [];
  let lastAt = at;
  N.dict.forEach((x, i) => {
    if (i < (from ?? 0) || (only && i !== from)) return;
    const t0 = m0 + x.pos * u, len = x.dur * u;
    plays.push({ at: t0, off: t0 + len, idx: i });
    if (x.rest) return;
    notes.push({ m: x.note.midi, at: t0, dur: Math.max(0.08, len * 0.92), vel: 0.55 });
    lastAt = t0;
  });
  return {
    notes, end: only ? plays[0].off : m0 + bars * 4 * beat, qAt: lastAt, shown: [], marks: [], slots: [],
    count: from === null ? [{ at, text: "Ready" }, { at: at + beat, text: "Start" }, { at: m0, text: "" }] : [], plays,
  };
}

/** 카운트인 글자 ("Ready" → "Start" → 지움) */
export function setCount(text) {
  const el = $("earCount");
  el.textContent = text;
  el.classList.toggle("go", text === "Start");
}

/** 소리를 모두 멈추고 예약한 문구·잠금도 취소 */
export function stopListening() {
  listenTok++;
  setReplaying(false);
  setSounding(false);
  timers.forEach(clearTimeout); timers = [];
  Ins.stopAll();
  refKey(null);
  if (N.playing !== -1) { N.playing = -1; drawStaff(); }
  if (N.playTok !== -1) { N.playTok = -1; drawScore(); }
  setCount("");
  setRef("");
}

/**
 * 순서대로 들려주기.
 * @param parts     [{ kind: "scale" | "tonic" | "question", from?, only? }] — 사이에 GAP초 쉼 (from · only: questionNotes 참고)
 * @param required  필수 재생인지 — 그러면 스케일·기준음 동안 잠금 + 그 문구, 문제 음이 시작되면 풀림
 */
export function listen(parts, required = false) {
  stopListening();
  curParts = parts; curRequired = required;
  const tok = listenTok;
  const notes = [];
  const spans = [];   // 잠그는 동안 바뀌는 안내 [{ start, text, skip: [생략하기]를 보일지 }]
  const dots = [];    // 건반을 칠할 음 — 스케일·기준음, 단음 ②의 앞 3음 (문제 음은 칠하지 않음 — 답이 되므로)
  let at = 0, unlockAt = 0;
  const marks = [];   // 단음 ②: 악보의 "?"가 나타날 때 [{ at, upto: 그때까지 보여 줄 자리 수 }]
  const slotPlays = [];   // 단음 ②: 악보에서 파랗게 칠할 자리와 시각 [{ at, off, slot }]
  const counts = [], tokPlays = [];   // 단음 ③: 카운트인 글자, 악보에서 칠할 토큰
  for (const [pi, p] of parts.entries()) {
    const seg = p.kind === "scale" ? scaleNotes(at) : p.kind === "tonic" ? tonicNotes(at) : questionNotes(at, p.from ?? null, !!p.only);
    notes.push(...seg.notes);
    if (p.kind === "question") {
      dots.push(...seg.shown);
      if (seg.shown.length || dictation()) spans.push({ start: at, text: t("earPlayingMelody"), skip: false });
      if (seg.plays) { counts.push(...seg.count); tokPlays.push(...seg.plays); }
      unlockAt = seg.qAt;   // 문제 음이 시작될 때 풀림
      // 단음 ②: 악보의 "?"는 그 숨은 음이 울리기 시작할 때 나타남 (처음부터 보이지 않게 — 2026-11-24)
      marks.push(...seg.marks);
      slotPlays.push(...seg.slots);
    } else {
      dots.push(...seg.notes);
      spans.push({ start: at, text: t(p.kind === "scale" ? "earPlayingScale" : "earPlayingTonic", { key: keyLabel() }), skip: true, part: pi });
    }
    at = seg.end + GAP;
  }
  const endAt = at - GAP;   // 마지막 소리가 끝나는 시각 (큰 ▶ → ■ 되돌리기, 악기 고르기 다시 켜기에 씀)
  setSounding(true);
  const locking = required && spans.length > 0;
  if (locking) setRef(spans[0].text, spans[0].skip, spans[0].part);   // 소리가 준비되기 전부터 잠금
  Ins.play(ctx.inst, notes).then(() => {
    if (tok !== listenTok) return;
    if (N.replaying) timers.push(setTimeout(() => { if (tok === listenTok) setReplaying(false); }, endAt * 1000));
    timers.push(setTimeout(() => { if (tok === listenTok) setSounding(false); }, endAt * 1000 + 300));
    // 울리는 동안 그 건반을 파란색으로 (2026-11-24 — 필수 재생이든 버튼으로 다시 듣든)
    // 스케일 음은 소리가 살짝 겹치므로(다음 음 시작 뒤 0.05초) 색은 다음 음이 시작될 때 넘겨줌 — 두 건반이 함께 칠해지지 않게.
    // 단음 ②의 앞 3음은 울리기 시작할 때 악보에도 나타남(처음 들려줄 때)
    dots.forEach((n, i) => {
      const next = dots[i + 1];
      const off = next && next.at < n.at + n.dur ? next.at : n.at + n.dur;
      timers.push(setTimeout(() => {
        if (tok !== listenTok) return;
        refKey(n.m, true);
        if (n.idx !== undefined && N.revealed < n.idx + 1) { N.revealed = n.idx + 1; drawStaff(); }
      }, n.at * 1000));
      timers.push(setTimeout(() => tok === listenTok && refKey(n.m, false), off * 1000 - 5));
    });
    for (const mk of marks) timers.push(setTimeout(() => {
      if (tok === listenTok && N.revealed < mk.upto) { N.revealed = mk.upto; drawStaff(); }
    }, mk.at * 1000));
    // 악보의 음표(숨은 음은 "?")도 울리는 동안 파랗게 — 건반과 같은 색
    for (const c of counts) timers.push(setTimeout(() => tok === listenTok && setCount(c.text), c.at * 1000));
    tokPlays.forEach((tp, i) => {
      timers.push(setTimeout(() => { if (tok === listenTok) { N.playTok = tp.idx; drawScore(); } }, tp.at * 1000 + 1));
      // 다음 토큰이 바로 이어지면 그쪽이 칠하므로, 마지막 토큰만 끝날 때 지움
      if (i === tokPlays.length - 1) timers.push(setTimeout(() => { if (tok === listenTok && N.playTok === tp.idx) { N.playTok = -1; drawScore(); } }, tp.off * 1000));
    });
    for (const sp of slotPlays) {
      timers.push(setTimeout(() => { if (tok === listenTok) { N.playing = sp.slot; drawStaff(); } }, sp.at * 1000 + 1));
      timers.push(setTimeout(() => { if (tok === listenTok && N.playing === sp.slot) { N.playing = -1; drawStaff(); } }, sp.off * 1000 - 5));
    }
    if (!locking) return;
    spans.forEach((sp, i) => {
      if (i) timers.push(setTimeout(() => tok === listenTok && setRef(sp.text, sp.skip, sp.part), sp.start * 1000));
    });
    timers.push(setTimeout(() => tok === listenTok && setRef(""), unlockAt * 1000));
  });
}

/** 잠금과 안내 문구 바꾸기 (text가 ""이면 풀림). skip = [생략하기]를 보일지, part = 지금 울리는 묶음 번호(curParts) */
export function setRef(text, skip = false, part = -1) {
  V.refText = text;
  V.refSkip = !!text && skip;
  refPart = part;
  const locked = !!text;
  for (const id of ["keyboard", "earStaff"]) $(id).classList.toggle("locked", locked);
  document.querySelector(".ear-accs").classList.toggle("locked", locked);
  $("earDurs").classList.toggle("locked", locked);
  drawStaff();   // 잠금이 바뀌면 악보의 흐린 음표(마우스를 올린 자리)도 다시 — 잠긴 동안은 안 그림
  renderNoteButtons();
}

/** [생략하기]: 지금 울리는 묶음(스케일 또는 기준음)만 건너뛰고 다음 묶음부터 (2026-11-29 — 전에는 남은 것을 모두 건너뜀).
 *  문제 음까지 오면 단음 ②·③은 멜로디 처음부터 — 멜로디 동안은 다시 잠금 */
$("btnSkip").onclick = () => { if (V.refSkip && refPart >= 0) listen(curParts.slice(refPart + 1), curRequired); };

// 큰 ▶: 누르면 다시 듣기 + ■(중지)로 바뀜, ■를 누르면 멈춤. 다 들으면 ▶로 돌아옴 (2026-11-24)
// Space도 같은 동작 — ▶이면 다시 듣기 + ■, ■이면 멈춤 (2026-11-28: Space로 들으면 ■로 안 바뀌었음)
export function toggleReplay() {
  if (N.replaying) { stopListening(); return; }
  listen([{ kind: "question" }]);
  setReplaying(true);
}
/** 악보에서 누른 자리의 음 하나만 듣기 (단음 ②: 음 순서, ③: 토큰 순서) — 큰 ▶는 ■로
 *  (2026-12-04 그 자리부터 끝까지 → 2026-12-05 누른 음만, 쉼표 칸이면 소리 없이 그 길이만큼 파랗게) */
export function listenFrom(from) {
  listen([{ kind: "question", from, only: true }]);
  setReplaying(true);
}
/** 들려주는 동안(스케일·기준음·문제 모두) 악기 고르기를 끔 — 도중에 바꾸면 소리가 섞여서 (2026-11-24) */
export function setSounding(on) { $("earInst").disabled = on; }

/** 큰 ▶ ↔ ■ 바꾸기 */
export function setReplaying(on) {
  N.replaying = on;
  $("btnReplay").classList.toggle("stop", on);
  $("btnReplay").setAttribute("aria-label", t(on ? "earStop" : "earReplay"));
  $("btnReplay").title = t(on ? "earStop" : "earReplay");
}
