// ===== 청음 연습 — 단음 ③ 멜로디 받아쓰기의 악보·입력 (악보 그리기, 악보에서 고르기, 길이·쉼표 버튼, 한 칸씩 채점) =====
// 2026-12-03 pages/ear.js에서 나눔 (코드는 옮기기만 함). 문제 만들기·채점 규칙은 ear/rhythm.js
import { t } from "../i18n/index.js";
import { $ } from "../common/dom.js";
import { markKeys } from "./keys.js";
import { renderScore, stepAtY } from "./score.js";
import { judgeToken } from "./rhythm.js";
import { signature, spellMidi, midiOf, sigAcc, fullName } from "./theory.js";
import * as Rec from "./record.js";
import { IS_PC, revealNextButton } from "./shared.js";
import { N, V, dictation, key } from "./note-state.js";
import { listenFrom } from "./note-sound.js";
import { octHint, pick, playPicked, renderDebug, renderNoteButtons, setAcc, setFeedback } from "./note.js";
// 기록의 한 칸 글자 (2026-12-06, ear/record.js — symbol과 answer가 같이 씀): 음높이만 = 음이름 "E4"·쉼표 "r",
// 리듬도 받아쓰면 "~길이"를 붙임 — 음높이와 리듬 "E4~4"·"r~8", 리듬만 "~8."(음높이 없이)·"r~4".
// 길이 = 음표 이름 숫자(16분 단위 dur → 4 = 4분, 점이 붙으면 "."). 화면은 stats/view.js earText가 언어별 글자로
const DOTTED = [12, 6, 3, 1.5];
const durCode = d => (DOTTED.includes(d) ? `${16 / (d / 1.5)}.` : String(16 / d));
export function recTok(x, name) {
  if (N.write === "pitch") return x.rest ? "r" : name;
  return `${x.rest ? "r" : N.write === "both" ? name : ""}~${durCode(x.dur)}`;
}
/**
 * 단음 ③ 악보 그리기 — 지금까지 맞힌 것(초록)만 보여 주고, 다음 자리에 세로선과 방금 틀린 입력(빨강).
 *   음높이만 받아쓸 때는 리듬을 처음부터 보여 줌(아직 안 맞힌 음표는 음높이 없이 흐린 X 머리로 — 2026-12-05), 리듬만이면 음표는 음높이 없이(가운데 줄).
 *   문제가 끝나면(다 맞힘·정답 확인) 전부. 지금 울리는 토큰은 파랗게
 */
export function drawScore() {
  renderDebug();
  if (!dictation() || !N.dict) { $("earScore").innerHTML = ""; return; }
  const done = N.phase === "done";
  const toks = [];
  const tryHere = N.dTry && !done && N.write === "pitch";   // 음높이만: 틀린 입력이 그 자리의 흐린 음표를 대신함
  N.dict.forEach((x, i) => {
    const answered = i < N.dAns, ref = i === N.playTok ? "ref" : "";
    // 맞힌 칸은 들려준 음 그대로(리듬만 받아쓸 때도 — 2026-11-24, 처음엔 가운데 줄에 그렸음)
    if (done || answered) toks.push({ ...x, cls: ref || (answered && !N.gave.has(i) ? "good" : "") });   // [정답(1개)]로 본 칸은 보통 색
    // 음높이만: 아직 안 맞힌 칸은 흐리게, 지금 칸에 틀린 입력이 있으면 그것으로 (2026-12-04 — 예전엔 흐린 음표와 함께 넣어서
    // 같은 자리 토큰이 둘이 되어 틀린 입력이 마디 끝에 그려졌음)
    // 지금 칸의 흐린 음표는 "?"로 가림 (2026-12-04 — ear.css .ear-score .cur)
    // 지금 칸을 울리는 동안에는 "?" 대신 음표(파랗게)를 보였다가 지나가면 다시 "?" (2026-12-05)
    else if (N.write === "pitch") toks.push(tryHere && i === N.dAns ? N.dTry : { ...x, note: undefined, xhead: true, cls: (ref || (x.rest ? "" : "rhy")) + (i === N.dAns && !ref ? " cur" : "") });
  });
  if (N.dTry && !done && !tryHere) toks.push(N.dTry);
  const perLine = scorePerLine();
  const cursor = !done && N.phase === "ask" && N.dAns < N.dict.length ? N.dict[N.dAns].pos : null;
  // 흐린 음표: 마우스를 올린 높이에, 다음 자리에 지금 고른 길이로 (음높이만 받아쓰면 정답 길이) — 잠겨 있으면 안 보임
  const ghost = cursor !== null && V.scoreGhost !== null && !V.refText && N.write !== "rhythm"
    ? { pos: cursor, dur: ghostDur(), step: V.scoreGhost, a: V.acc === "key" ? null : V.acc } : null;
  const solved = done && N.dAns >= N.dict.length && !N.gave.size;   // 정답 확인 · [정답(1개)] 없이 끝까지 맞힘
  // "?": 지금 맞힐 칸 — 틀린 입력이 그 자리에 있으면 안 그림, 울리는 중이면 파랗게
  //   음높이만 받아쓸 때는 울리는 동안 "?"를 숨기고 그 칸의 음표를 보임 (위 toks — 2026-12-05)
  const playingCur = N.playTok === N.dAns;
  const qmark = cursor !== null && !N.dTry && !(playingCur && N.write === "pitch") && (playingCur ? "ref" : true);
  renderScore($("earScore"), toks, { bars: N.dictBars, sig: signature(key()), perLine, cursor, ghost, solved, compact: !IS_PC, qmark });
}
export const scorePerLine = () => (window.innerWidth < 600 ? 1 : 2);   // 폰은 한 줄에 1마디
// 화면을 돌리면(세로 ↔ 가로) 한 줄의 마디 수가 바뀔 수 있음 → 그때 바로 다시 그림
// (예전에는 다음 입력 때 그려져서, 세로에서 만든 두 줄 악보가 가로로 돌려도 한동안 두 줄로 남았음 — 2026-11-25)
export let lastPerLine = scorePerLine();
window.addEventListener("resize", () => {
  if (scorePerLine() === lastPerLine) return;
  lastPerLine = scorePerLine();
  drawScore();
});
/** 흐린 음표·입력에 쓸 길이: 음높이만이면 정답 길이, 아니면 고른 길이(+점 — 그릴 수 없는 점2분·점16분은 가까운 모양으로) */
export function ghostDur() {
  if (N.write === "pitch") return N.dict[N.dAns].dur;
  const d = V.dotOn ? V.curDur * 1.5 : V.curDur;
  return d === 12 ? 8 : d === 1.5 ? 1 : d;
}

// ---------- 단음 ③ 악보에서 고르기: 마우스를 올리면 다음 자리에 흐린 음표, 누르면 그 음으로 적음 (2026-11-24) ----------
// 높이는 F3~F5, 변화표는 조표대로 (①·②의 오선지와 같음). 터치는 손을 뗄 때(10px 넘게 움직이면 스크롤)
export function scoreStep(e) {
  const svg = $("earScore").querySelector("svg"), ctm = svg && svg.getScreenCTM();
  if (!ctm || !N.dict || N.dAns >= N.dict.length) return null;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  const line = Math.floor(Math.floor(N.dict[N.dAns].pos / 16) / scorePerLine());   // 다음 자리가 있는 줄
  const st = stepAtY(p.y, line);
  return st >= 23 && st <= 39 ? Math.max(24, Math.min(38, st)) : null;
}
export function scorePick(st) {
  if (!IS_PC) return;   // 폰·태블릿: 악보를 눌러 적기 없음 (건반으로만 — 2026-11-25)
  if (!dictation() || N.phase !== "ask" || V.refText || N.write === "rhythm") return;
  // 변화표는 ①·②의 오선지처럼 [♯ ♮ ♭ 해제] 중 고른 것 (한 번 쓰고 해제로) — 2026-11-24
  const l = st % 7, a = V.acc === "key" ? sigAcc(signature(key()), l) : V.acc;
  setAcc("key");
  pick(midiOf({ l, a, oct: Math.floor(st / 7) }), { l, a, oct: Math.floor(st / 7) });
}
// ---------- 단음 ③ 악보를 눌러 그 칸만 듣기 (2026-12-04 — 2026-12-05부터 그 뒤로 쭉이 아니라 그 칸만) ----------
// 문제를 푸는 중에는 지금 맞힐 칸까지만 — 컴퓨터는 이미 맞힌 칸(지금 칸·빈자리를 누르면 지금처럼 입력), 폰은 지금 칸("?")까지.
// 끝난 문제는 모든 칸. 카운트인 · 메트로놈 없이 바로 그 칸의 음 하나(쉼표 칸이면 소리 없이 그 길이만큼 파랗게)
/** 누른 자리의 토큰 순서(N.dict) — 같은 줄에서 머리 x가 가장 가까운 것(14 안), 없으면 -1 */
export function tokenAt(e) {
  const box = $("earScore"), svg = box.querySelector("svg"), ctm = svg && svg.getScreenCTM();
  if (!ctm || !box.heads || !N.dict) return -1;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  const line = Math.floor(p.y / box.lineStep);
  let best = null;
  for (const h of box.heads) if (h.line === line && (!best || Math.abs(h.x - p.x) < Math.abs(best.x - p.x))) best = h;
  if (!best || Math.abs(best.x - p.x) > 14) return -1;
  return N.dict.findIndex(x => x.pos === best.tok.pos);
}
function playableTok(e, mouse) {
  if (!dictation() || !N.dict || N.phase === "idle" || V.refText) return -1;
  const i = tokenAt(e);
  if (i < 0) return -1;
  if (N.phase === "done") return i;
  return (mouse ? i < N.dAns : i <= N.dAns) ? i : -1;
}
{
  const box = $("earScore");
  box.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const play = playableTok(e, true) >= 0;
    box.classList.toggle("can-play", play);
    if (!dictation() || N.phase !== "ask" || N.write === "rhythm") return;   // 리듬만이면 악보에서 음을 고르지 않음
    const st = play ? null : scoreStep(e);
    if (st !== V.scoreGhost) { V.scoreGhost = st; drawScore(); }
  });
  box.addEventListener("pointerleave", () => { box.classList.remove("can-play"); if (V.scoreGhost !== null) { V.scoreGhost = null; drawScore(); } });
  let touch = null;
  box.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse") {
      if (e.button !== 0) return;
      const i = playableTok(e, true);
      if (i >= 0) { e.preventDefault(); listenFrom(i); return; }
      const st = scoreStep(e);
      if (st !== null) { e.preventDefault(); scorePick(st); }
    } else touch = { x: e.clientX, y: e.clientY };
  });
  box.addEventListener("pointermove", e => { if (touch && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 10) touch = null; });
  box.addEventListener("pointerup", e => {
    if (!touch || e.pointerType === "mouse") return;
    touch = null;
    const i = playableTok(e, false);
    if (i >= 0) { listenFrom(i); return; }
    const st = scoreStep(e);
    if (st !== null) scorePick(st);
  });
  box.addEventListener("pointercancel", () => { touch = null; });
}

// ---------- 단음 ③ 답 입력: 길이 버튼(+점) 고른 뒤 건반, 쉼표 버튼은 바로 (2026-11-24) ----------
export function renderDurs() {
  // 리듬만이면 고른 길이를 남겨 두지 않음 (누르면 바로 적히므로 — 선택 표시 없음)
  const keep = !(dictation() && N.write === "rhythm");
  for (const b of document.querySelectorAll(".ear-dur")) b.setAttribute("aria-pressed", String(keep && +b.dataset.dur === V.curDur));
  $("earDot").setAttribute("aria-pressed", String(V.dotOn));
  if (V.scoreGhost !== null) drawScore();   // 흐린 음표의 길이도 바뀜
}
// 리듬만 받아쓸 때는 음표 버튼을 누르는 것이 곧 제출 (건반·임시표는 꺼짐 — 2026-11-24), 그 밖에는 길이 고르기
for (const b of document.querySelectorAll(".ear-dur")) b.onclick = () => {
  if (dictation() && N.write === "rhythm") {
    if (N.phase !== "ask" || V.refText) return;
    const d = +b.dataset.dur;
    submitToken({ rest: false, dur: V.dotOn ? d * 1.5 : d });
    V.dotOn = false; renderDurs();
    return;
  }
  V.curDur = +b.dataset.dur; renderDurs();
};
$("earDot").onclick = () => { V.dotOn = !V.dotOn; renderDurs(); };
// 쉼표: 점 없이 그 길이 그대로 (점이 켜져 있어도 쉼표에는 쓰지 않고 다음 음표를 위해 남겨 둠)
for (const b of document.querySelectorAll(".ear-rest")) b.onclick = () => {
  if (!dictation() || N.phase !== "ask" || V.refText || N.write === "pitch") return;
  submitToken({ rest: true, dur: +b.dataset.rest });
};

/** 음높이만 받아쓸 때: 쉼표는 악보에 있으니 건너뜀 */
export function skipRests() {
  if (N.write !== "pitch") return;
  while (N.dAns < N.dict.length && N.dict[N.dAns].rest) N.dAns++;
}

/**
 * 단음 ③ 입력 하나를 다음 자리와 비교 (rhythm.js judgeToken). 맞으면 다음 자리로(끝까지 맞히면 문제 끝),
 * 틀리면 빨갛게 보여 주고 그 자리를 다시 — 기준음을 끈 문제의 첫 오답은 기회(①·②와 같음)
 * @param input { rest, dur, midi? }
 */
export function submitToken(input) {
  const target = N.dict[N.dAns];
  const r = judgeToken(target, input, N.write);
  if (r === "ok") {
    N.dAns++; N.dTry = null;
    skipRests();
    if (input.midi !== undefined) markKeys(new Map([[input.midi, "good"]]));
    // 리듬만: 맞힌 음표의 실제 음을 들려줌 (건반을 누르지 않으니 — 2026-11-24)
    if (N.write === "rhythm" && !target.rest) playPicked(target.note.midi);
    if (N.dAns >= N.dict.length) { N.phase = "done"; Rec.finish(); setFeedback("ok", t("earN3Done")); revealNextButton(); }
    else { Rec.item(); setFeedback("ok", t("earN3Next")); }
  } else {
    // 틀린 입력을 그 자리에 빨갛게 (그릴 수 없는 길이 — 점2분·점16분 — 는 가까운 모양으로)
    const shown = input.dur === 12 ? 8 : input.dur === 1.5 ? 1 : input.dur;
    N.dTry = { pos: target.pos, dur: shown, rest: !!input.rest, cls: "bad",
      // 리듬만: 음높이를 고르지 않으니 그 칸의 실제 음 높이에 그림(쉼표 칸이면 가운데 줄) — 2026-11-24
      note: input.rest ? undefined : N.write === "rhythm" ? target.note : input.note || spellMidi(key(), input.midi) };
    if (input.midi !== undefined) markKeys(new Map([[input.midi, "bad"]]));
    // 음높이가 틀렸으면 정답이 더 높은지·낮은지 힌트를 덧붙임 (옥타브 힌트가 아닐 때, 리듬만 받아쓸 때는 없음 — 2026-11-25)
    const pitchOff = !target.rest && input.midi !== undefined && N.write !== "rhythm" && (r === "pitch" || r === "no") && input.midi !== target.note.midi;
    const dir = pitchOff ? " " + t(target.note.midi > input.midi ? "earHigher" : "earLower") : "";
    const msg = (r === "len" ? t("earN3LenOk") : r === "pitch" ? t("earN3PitchOk") : r === "octUp" || r === "octDown" ? octHint(r, input.midi, target.note.midi) : t("earWrong")) + dir;
    // 기록에 남길 입력·정답 (2026-12-06, ear/record.js) — recTok 참고
    const recAns = recTok(input, input.midi !== undefined ? fullName(input.note || spellMidi(key(), input.midi)) : "");
    const recExp = recTok(target, target.rest ? "" : fullName(target.note));
    // 쉼표 자리에 음표: 기회(첫 오답 봐주기)를 쓰지 않고 바로 오답 + "쉼표가 와야 할 자리예요." (2026-11-24)
    if (target.rest && !input.rest) { N.wrong = true; Rec.miss(recAns, recExp); setFeedback("no", t("earN3NeedRest")); }
    // 음표 자리에 쉼표도 마찬가지로 바로 오답 + "음표가 와야 할 자리예요." (2026-11-24)
    else if (!target.rest && input.rest) { N.wrong = true; Rec.miss(recAns, recExp); setFeedback("no", t("earN3NeedNote")); }
    // 쉼표 자리에 길이가 다른 쉼표: 기회를 쓰지 않고 바로 오답 + 더 짧은/긴 쉼표 안내 — 기회는 첫 음을 못 듣고 시작했을 때
    // 음을 잘못 짚는 경우를 봐주려는 것이라 쉼표에는 안 맞음 (2026-11-25)
    else if (target.rest) { N.wrong = true; Rec.miss(recAns, recExp); setFeedback("no", t(input.dur > target.dur ? "earN3RestShorter" : "earN3RestLonger")); }
    else if (N.life) { N.life = false; setFeedback("no", t("earLife") + (r === "no" ? dir : " " + msg)); }
    else { N.wrong = true; Rec.miss(recAns, recExp); setFeedback("no", msg); }
  }
  drawScore();
  renderNoteButtons();
}

/**
 * 단음 ③ 받아쓸 것에 따라 입력 도구 켜고 끄기:
 *   음높이만 — 길이 버튼 숨김 / 리듬만 — 건반·임시표를 회색으로 꺼 두고 음표 버튼을 누르면 바로 적힘 / 그 밖(①·②, 음높이와 리듬)은 모두 켬
 */
export function applyWriteMode() {
  const rhythmOnly = dictation() && N.write === "rhythm";
  $("earDurs").hidden = !dictation() || N.write === "pitch";
  $("earDurs").classList.toggle("rhythm", rhythmOnly);   // 리듬만: 음표·쉼표 버튼이 곧 입력이라 눈에 띄게 (ear.css .ear-durs.rhythm)
  $("keyboard").classList.toggle("disabled", rhythmOnly);
  document.querySelector(".ear-accs").classList.toggle("disabled", rhythmOnly);
  renderDurs();
}

