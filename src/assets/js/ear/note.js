// ===== 청음 연습 — 단음 문제 흐름 (새 문제, 답 고르기·채점, 버튼, 오선지, 단축키, 디버그) =====
// 2026-12-03 pages/ear.js에서 나눔 (코드는 옮기기만 함). 단음 ①·②는 여기서 채점, ③은 note-dictation.js submitToken으로 넘김.
// 단음 조각끼리 서로 함수를 부름(예: note.js ↔ note-sound.js). 함수 안에서만 부르므로 괜찮지만, 파일 맨 위(함수 밖)에서
// 다른 조각의 값을 쓰는 코드를 새로 넣을 땐 그 값이 note-state.js·shared.js(아래층)에 있어야 함(불러오는 순서 오류 방지)
import { isOpen as authOpen } from "../account/auth-dialog.js";
import { t } from "../i18n/index.js";
import { $, toast } from "../common/dom.js";
import { store } from "../common/storage.js";
import * as Ins from "./instruments.js";
import { Account } from "../account/account.js";
import { guestGate } from "../account/guest-limit.js";   // 비회원 하루 문제 수 제한 (2026-12-06)
import { uxQuestion } from "../common/track.js";   // 이용 통계 (2026-12-11)
import { initKeys, markKeys } from "./keys.js";
import { initStaff, showNotes, setSlots, setAnswerSlot, setGhostEnabled } from "./staff.js";
import { makeDictation, BAR } from "./rhythm.js";
import { melodyOverOne } from "./melody-chord.js";
import { LOW, HIGH, signature, pickNote, judgeNote, spellMidi, midiOf, sigAcc, fullName, parseName, pcOf } from "./theory.js";
import * as Rec from "./record.js";
import { reviewing, nextSpec, useKey } from "./review.js";
import { IS_PC, cardTopIntoView, revealNextButton } from "./shared.js";
import { N, S, SHOWN, V, ctx, atonal, dictation, isNoteMode, key, keyLabel, melodic } from "./note-state.js";
import { listen, listenFrom, setCount, toggleReplay, setReplaying } from "./note-sound.js";
import { applyWriteMode, drawScore, recTok, renderDurs, skipRests, submitToken } from "./note-dictation.js";
// ---------- 디버그 모드 (관리자만, 기기에 저장 chordoven.earDebug) (2026-11-24) ----------
// 켜면: 정답을 글자로 바로 보여 줌(③은 코드 진행도), [다음 문제]·단축키는 문제를 안 끝내도 늘 됨
// 지금은 옵션을 숨기고 꺼 둠 (2026-11-25). 다시 쓰려면 SHOW_DEBUG = true
export const SHOW_DEBUG = false;
export let debugOn = store.get("earDebug") === "on";
export const debugMode = () => SHOW_DEBUG && debugOn && Account.isAdmin();
export const DBG_DUR = { 8: "2", 6: "4.", 4: "4", 3: "8.", 2: "8", 1: "16" };   // 길이 → 짧은 글자 (관리자용이라 번역 안 함)
export function renderDebug() {
  const el = $("earDebugOut");
  let lines = [];
  if (debugMode() && N.phase !== "idle") {
    if (dictation() && N.dict) {
      if (N.dict.chords) lines.push(N.dict.chords.map(c => c.name).join(" | ") + (N.dict.contour ? `   (contour: ${N.dict.contour})` : ""));
      if (N.dict.motifs && N.dict.motifs.length) lines.push("motif: " + N.dict.motifs.join(", "));
      let bar = 0, out = "";
      for (const x of N.dict) {
        const b = Math.floor(x.pos / BAR);
        if (b !== bar) { out += "| "; bar = b; }
        out += (x.rest ? "r" + DBG_DUR[x.dur] : fullName(x.note) + ":" + DBG_DUR[x.dur]) + " ";
      }
      lines.push(out.trim());
    } else if (melodic() && N.melody) lines.push(N.melody.slice(SHOWN).map(fullName).join(" · "));
    else if (N.q) lines.push(fullName(N.q));
  }
  el.hidden = !lines.length;
  el.textContent = lines.join("\n");
}
/** 다음 문제로 넘어갈 수 있는지 — 끝난 문제, 디버그 모드면 시작한 뒤 언제나 */
export const canNext = () => N.phase === "done" || (debugMode() && N.phase !== "idle");
{
  const showDebug = () => { $("earDebugLabel").hidden = !SHOW_DEBUG || !Account.isAdmin(); renderDebug(); renderNoteButtons(); };
  $("earDebugOpt").checked = debugOn;
  $("earDebugOpt").onchange = e => { debugOn = e.target.checked; store.set("earDebug", debugOn ? "on" : "off"); renderDebug(); renderNoteButtons(); };
  Account.on("change", showDebug); showDebug();
}
/** 옥타브 힌트 — 두 옥타브 차이면 "두 옥타브 위/아래" (2026-12-03, 조성 없이 연습하기에서 첫 음을 기준 없이 고를 때 생김) */
export const octHint = (r, mine, answer) => t((r === "octUp" ? "earOctUp" : "earOctDown") + (Math.abs(answer - mine) >= 24 ? "2" : ""));

// 건반·오선지·MIDI로 고른 음 소리 — 앞에 고른 음은 짧게 사라짐 (겹쳐 들리지 않게, 2026-11-25 — ear/instruments.js pick)
export const playPicked = m => Ins.pick(ctx.inst, m);

// ---------- 기록 (2026-12-06, ear/record.js) ----------
// symbol = 조 + 문제 음들("D:F♯4", 조성 없이는 "-:…", ③은 받아쓸 것에 따라 길이도 — note-dictation.js recTok), quality = ① 으뜸음에서 반음 몇 개(0~11 — 통계의 도수 표),
// ②③ 출제 범위(dia 조 안의 음만 · chro 조 밖의 음 포함 · atonal 조성 없이)
const recSym = notes => `${atonal() ? "-" : S.root + (S.minor ? "m" : "")}:${notes.join(" ")}`;
const recRange = () => (atonal() ? "atonal" : S.chromatic ? "chro" : "dia");
function recBegin() {
  uxQuestion("ear_" + ctx.mode, reviewing() ? null : S);   // 화면 사용 기록 (common/track.js, 2026-12-11) — 다시 풀기는 조를 문제마다 바꿔서 설정은 안 셈
  // 틀린 문제 다시 풀기용 문제 전체 (2026-12-06, ear/review.js) — 조 + ③ 받아쓰기 · ② 멜로디 · ① 음 (newQuestion이 그대로 되살림)
  const k = { root: S.root, minor: S.minor, atonal: atonal() };
  if (dictation()) {
    // 적을 자리: 음높이만 받아쓸 때는 쉼표를 건너뛰니 음표만 (note-dictation.js skipRests). ② 자리는 보여 준 첫 음들 다음부터
    const slots = N.dict.map((x, i) => (N.write !== "pitch" || !x.rest ? i : -1)).filter(i => i >= 0);
    Rec.begin("note3", recRange(), recSym(N.dict.map(x => recTok(x, x.rest ? "" : fullName(x.note)))), slots, { k, dict: N.dict, bars: N.dictBars, write: N.write });
  } else if (melodic()) Rec.begin("note2", recRange(), recSym(N.melody.map(fullName)), N.melody.slice(SHOWN).map((_, i) => SHOWN + i), { k, melody: N.melody });
  else Rec.begin("note1", String((((N.q.midi - pcOf(parseName(S.root))) % 12) + 12) % 12), recSym([fullName(N.q)]), [0], { k, q: N.q });
}

/** 새 문제. withScale = 스케일을 먼저 들려줌 (시작, 조를 바꿨을 때) */
export function newQuestion(withScale) {
  // 틀린 문제 다시 풀기 (2026-12-06, ear/review.js): 저장해 둔 문제를 그 조로 — 조가 바뀌면 스케일부터. 다 풀었으면 끝(시작 전으로)
  let rv = null;
  if (reviewing()) {
    if (!(rv = nextSpec())) return;
    if (useKey(S, rv.k)) withScale = true;
    $("earKeyName").textContent = keyLabel();
  }
  N.ans = 0; N.gave = new Set();
  if (dictation()) {
    // 단음 ③: 문제를 만들고 처음 자리부터 순서대로 받아씀
    N.dict = rv ? rv.dict : makeDictation(key(), { chromatic: S.chromatic, atonal: atonal() }, { bars: S.bars, min: S.min, chance: S.chance });
    N.dictBars = rv ? rv.bars : S.bars;   // 이 문제의 마디 수 (재생·악보는 이것을 씀)
    N.write = rv ? rv.write : S.write;     // 이 문제의 받아쓸 것
    N.melody = null; N.q = null;
    // 조성 없이: 기준 소리 없이 바로 멜로디 — 첫 오답은 기준음을 끈 문제처럼 봐줌 (2026-12-03)
    const ref = !atonal();
    N.phase = "ask"; N.wrong = false; N.life = !ref || !S.tonicEach; N.playTok = -1; N.dAns = 0; N.dTry = null;
    recBegin();
    skipRests(); V.dotOn = false; renderDurs();
    applyWriteMode();   // 받아쓸 것을 바꿨을 수 있어서
    markKeys(); setFeedback("", ""); drawScore();
    listen([...(withScale && ref ? [{ kind: "scale" }] : []), ...(S.tonicEach && ref ? [{ kind: "tonic" }] : []), { kind: "question" }], true);
    return;
  }
  if (melodic()) {
    // 코드 하나를 먼저 고르고 그 위의 멜로디 (2026-12-04, melody-chord.js) — 코드는 보여 주지 않음
    N.melody = rv ? rv.melody : melodyOverOne(key(), !!S.chromatic, Math.random, SHOWN + S.count).notes;
    N.q = N.melody[SHOWN];
    setSlots(N.melody.length, true);   // 맞힐 음 개수가 바뀌었을 수 있어서 자리 수를 다시
    setAnswerSlot(SHOWN);
  } else { N.melody = null; N.q = rv ? rv.q : pickNote(key(), { chromatic: S.chromatic }, N.q && N.q.midi); }
  N.phase = "ask"; N.wrong = false; N.life = !S.tonicEach; N.revealed = 0;
  recBegin();
  markKeys(); drawStaff(null);
  setFeedback("", "");
  // 문제마다 기준음을 먼저 (2026-11-24), 시작·조를 바꿨을 때는 그 앞에 스케일
  // (기준음은 "문제마다 기준음 재생" 옵션 — 꺼져 있으면 스케일 뒤에도 바로 문제 음)
  listen([...(withScale ? [{ kind: "scale" }] : []), ...(S.tonicEach ? [{ kind: "tonic" }] : []), { kind: "question" }], true);
}

export function renderNoteButtons() {
  const started = N.phase !== "idle";
  $("btnStart").hidden = started;
  $("btnReplay").hidden = !started;
  // [기준음]은 늘, [스케일]은 이 문제를 한 번이라도 틀린 뒤에 함께 (2026-11-24 — 예전엔 기준음 자리를 스케일이 대신했음)
  // 조성 없이 연습하기에서는 둘 다 없음 (2026-12-03)
  $("btnTonic").hidden = !started || atonal();
  $("btnScale").hidden = !started || !N.wrong || atonal();
  // 필수 재생 중에는 끔 (누르면 스케일이 끊겨서 — 2026-11-24). 대신 안내 문구 옆 [생략하기]
  $("btnTonic").disabled = $("btnScale").disabled = !!V.refText;
  $("btnReplay").disabled = !!V.refText;   // 문제 다시 듣기(큰 ▶)도 필수 재생 중에는 끔 — 생략은 [생략하기]로 (2026-11-24)
  $("btnReveal").disabled = N.phase !== "ask" || !!V.refText;   // 필수 재생 중에도 막음 (2026-11-24)
  // 맞힐 음이 여럿(단음 ② 2개 · ③): [정답(1개)] · [전체 정답] (2026-12-04)
  const many = splitReveal();
  $("panelNote").classList.toggle("split", many);
  $("btnRevealOne").hidden = !many;
  $("btnRevealOne").disabled = $("btnReveal").disabled;
  const revKey = many ? "revealAll" : "reveal";
  if ($("btnReveal").dataset.i18n !== revKey) { $("btnReveal").dataset.i18n = revKey; $("btnReveal").textContent = t(revKey); }
  $("btnNext").disabled = !canNext();   // 디버그 모드면 문제 도중에도
  renderDebug();
  setGhostEnabled(N.phase !== "done");   // 끝난 문제(맞힘·정답 확인)에서는 악보에 마우스를 올려도 흐린 음표를 안 보임
  const lv = dictation() ? "earN3" : melodic() ? "earN2" : "earN1";
  // 문제를 푸는 동안(재생 중이 아닐 때)은 입력을 이끄는 짧은 질문 (2026-12-04): ① "이 음은 무엇일까요?", ②③ "다음에 올 음을 건반으로 입력해주세요."
  // (③은 2026-11-25부터 비워 두었으나 — 폰 세로 공간 — 줄 높이는 남겨 두었으므로 한 줄 문구는 그대로 들어감)
  // ③ 리듬만이면 건반이 아니라 음표·쉼표 버튼으로 길이를 고르므로 "다음에 올 음(혹은 쉼표)의 박자를 입력해주세요." (2026-12-05)
  const ask = lv === "earN1" ? "earAskNote" : lv === "earN3" && N.write === "rhythm" ? "earAskRhythmNext" : "earAskNoteNext";
  $("earHintText").textContent = V.refText || (!started ? t(atonal() ? "earN3IntroAtonal" : lv + "Intro") : t(ask));
  $("btnSkip").hidden = !V.refSkip;
  setHintWidth(lv);
}

/**
 * 폰 가로: 안내 문구 칸의 최소 폭 = 이 단계에서 문제를 푸는 동안 나올 수 있는 문구 중 가장 긴 것 (CSS 변수 --hint-w, ear.css).
 * 문구가 바뀔 때마다 가운데 칸 폭이 달라져 재생 버튼이 좌우로 움직이던 것을 막음 (2026-11-25).
 * 후보: 단계의 질문 문구 · "멜로디를 재생 중이에요." · 스케일·첫 음 재생 문구 + [생략하기]. 글자 폭은 canvas로 잼
 */
// (상태는 함수 자체에 둠 — renderNoteButtons가 이 파일의 let 선언보다 먼저 불릴 수 있어서)
export function setHintWidth(lv) {
  const key = lv + "|" + keyLabel() + "|" + t("earPlayingMelody");
  if (key === setHintWidth.key) return;
  const hint = $("earHint"), skip = $("btnSkip"), cs = getComputedStyle(hint), ss = getComputedStyle(skip);
  if (!cs.fontSize) return;
  setHintWidth.key = key;
  const ctx = (setHintWidth.ctx ||= document.createElement("canvas").getContext("2d"));
  const w = (text, st) => { ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; return ctx.measureText(text).width; };
  const skipW = w(" ", cs) + w(t("earSkip"), ss) + 4;   // 띄어쓰기 + [생략하기](왼쪽 여백 4px)
  const asks = [lv === "earN1" ? "earAskNote" : "earAskNoteNext"];
  const plain = [...asks.map(k => t(k)), t("earPlayingMelody")].map(s => w(s, cs));
  const withSkip = ["earPlayingScale", "earPlayingTonic"].map(k => w(t(k, { key: keyLabel() }), cs) + skipW);
  $("panelNote").style.setProperty("--hint-w", Math.ceil(Math.max(...plain, ...withSkip)) + 2 + "px");
}

/**
 * 악보 그리기: 단음 ②면 보여 준 앞 음(revealed개)과 답 자리(고른 음 answer 또는 "?"), ①이면 답 자리만.
 * @param answer  답 자리에 그릴 { note, cls } — null이면 비움(②는 "?", ①은 빈 자리), 안 주면 앞에 그린 것을 그대로
 *                (소리에 맞춰 음표를 칠하거나 잠금이 바뀌어 다시 그릴 때 고른 음이 지워지지 않게)
 */
export let staffAnswer = null;
export function drawStaff(answer) {
  if (answer !== undefined) staffAnswer = answer;
  answer = staffAnswer;
  const list = [];
  if (melodic() && N.melody) {
    for (let i = 0; i < N.melody.length && i < N.revealed; i++) {
      const cur = SHOWN + N.ans;   // 지금 고르는 자리
      const ref = i === N.playing ? "ref" : "";   // 지금 울리는 자리
      if (i < SHOWN) list.push({ note: N.melody[i], cls: ref, slot: i });
      else if (i < cur) list.push({ note: N.melody[i], cls: ref || (N.gave.has(i) ? "" : "good"), slot: i });   // 이미 맞힌 숨은 음 ([정답(1개)]로 본 음은 보통 색)
      else if (!(i === cur && answer)) list.push({ placeholder: true, slot: i, cls: ref });
    }
  }
  if (answer) list.push(answer);
  showNotes(list);
}

/** 이미 맞힌 숨은 음들의 건반 표시 (단음 ②, 맞힐 음이 2개일 때 앞 음을 초록으로 남김) + more */
export function answeredMarks(more = []) {
  const marks = new Map();
  if (melodic() && N.melody) for (let i = SHOWN; i < SHOWN + N.ans; i++) marks.set(N.melody[i].midi, N.gave.has(i) ? "ans" : "good");
  for (const [m, k] of more) marks.set(m, k);
  return marks;
}

/** 시작 전으로 (단계를 바꿨을 때): 악보 자리 수도 그 단계에 맞게 — ① 온음표 하나, ② 4분음표 넷 */
export function resetNote() {
  staffAnswer = null;
  N.phase = "idle"; N.q = null; N.melody = null; N.wrong = false; N.revealed = 0; N.ans = 0; N.dict = null; N.playTok = -1; N.gave = new Set();
  // 단음 ③은 리듬 악보, ①·②는 눌러서 고르는 오선지 (③의 답 입력은 다음 단계에서 — 지금은 건반 소리만)
  $("earScore").hidden = !dictation();
  N.dAns = 0; N.dTry = null; N.write = S.write;
  $("earStaff").hidden = dictation();   // ③은 악보에서 고름 — 임시표 줄은 ③에서도 씀(오선지만 숨김)
  // 맞았다/틀렸다 안내는 악보 바로 밑 (2026-11-25): ③은 리듬 악보 밑, ①·②는 오선지(+임시표) 줄 밑
  (dictation() ? $("earScore") : document.querySelector(".ear-staff-wrap")).after($("earFeedback"));
  applyWriteMode();
  drawScore(); setCount("");
  setSlots(melodic() ? SHOWN + S.count : 1, melodic());
  markKeys(); setFeedback("", "");
  renderNoteButtons();
}

export function setFeedback(cls, html) {
  const el = $("earFeedback");
  el.className = "feedback" + (cls ? " " + cls : "");
  el.innerHTML = html;
}

/**
 * 답 고르기 (건반이든 오선지든). spelled = 오선지에서 고른 철자(없으면 조에 맞는 철자로)
 */
export function pick(m, spelled) {
  if (V.refText) return;   // 기준을 들려주는 중에는 입력 안 받음 (건반·오선지가 회색)
  if (dictation()) {
    // 단음 ③: 고른 길이(+점)로 다음 자리에 — 음높이만 받아쓸 때는 길이를 보지 않으니 정답 길이 그대로
    // 리듬만: 건반은 꺼져 있음 (키보드·MIDI도 받지 않음) — 누르면 출제 설정을 바꾸라는 안내 (2026-12-05)
    if (N.write === "rhythm") { toast(t("earN3RhythmOnly")); return; }
    if (m < LOW || m > HIGH) { playPicked(m); toast(t("earOutOfRange")); return; }
    playPicked(m);
    if (N.phase !== "ask") return;
    const target = N.dict[N.dAns];
    const dur = N.write === "pitch" ? target.dur : V.dotOn ? V.curDur * 1.5 : V.curDur;
    V.dotOn = false; renderDurs();   // 점은 음표 하나에만
    submitToken({ rest: false, dur, midi: m, note: spelled });
    return;
  }
  // MIDI 건반은 범위 밖 음도 올 수 있음 → 소리만 내고 안내 (화면 건반·컴퓨터 키보드는 늘 범위 안)
  if (m < LOW || m > HIGH) { playPicked(m); toast(t("earOutOfRange")); return; }
  playPicked(m);
  if (N.phase !== "ask") return;   // 시작 전·끝난 문제: 소리만
  const note = spelled || spellMidi(key(), m);
  const r = judgeNote(N.q.midi, m);
  if (r === "ok") {
    markKeys(answeredMarks([[m, "good"]]));
    if (melodic()) N.revealed = N.melody.length;
    // 단음 ②에서 맞힐 음이 더 남았으면 다음 자리로 (2026-11-24 — 순서대로 한 음씩 바로 채점)
    if (melodic() && SHOWN + N.ans + 1 < N.melody.length) {
      Rec.item();
      N.ans++;
      N.q = N.melody[SHOWN + N.ans];
      setAnswerSlot(SHOWN + N.ans);
      drawStaff(null);
      setFeedback("ok", t("earRightNext", { name: fullName(N.melody[SHOWN + N.ans - 1]) }));
    } else {
      N.phase = "done";
      Rec.finish();
      drawStaff({ note: N.q, cls: "good" });
      setFeedback("ok", t("earRight", { name: fullName(N.q) }));
      revealNextButton();
    }
  } else {
    markKeys(answeredMarks([[m, "bad"]]));
    drawStaff({ note, cls: "bad" });
    const oct = r === "octUp" || r === "octDown" ? octHint(r, m, N.q.midi) : "";
    // 옥타브 힌트가 아니면 정답이 더 높은지·낮은지 덧붙임 (③과 같음 — 2026-11-26)
    const dir = oct ? "" : " " + t(N.q.midi > m ? "earHigher" : "earLower");
    if (N.life) {
      // 기준음 없이 들은 문제의 첫 오답: 기회를 하나 쓰고 오답으로 치지 않음 ([스케일]도 아직 안 나옴)
      N.life = false;
      setFeedback("no", t("earLife") + (oct ? " " + oct : dir));
    } else {
      N.wrong = true;
      Rec.miss(fullName(note));
      setFeedback("no", oct || t("earWrong") + dir);
    }
  }
  renderNoteButtons();
}

initKeys(LOW, HIGH, m => pick(m));
// 단음 ③ 리듬만: 화면 건반은 회색으로 꺼져 클릭이 건반 상자로 옴 → 안내만 (2026-12-05 — ear.css .ear-kb.disabled)
$("keyboard").addEventListener("click", () => { if ($("keyboard").classList.contains("disabled")) toast(t("earN3RhythmOnly")); });
initStaff(({ l, oct }) => {
  if (!IS_PC) return;   // 폰·태블릿: 오선지를 눌러 고르기 없음 — 줄·칸을 정확히 누르기 어려워서, 건반으로만 (2026-11-25)
  // 끝난 문제(맞힘·정답 확인)에서는 오선지를 눌러도 아무것도 안 함 — 소리도 없음 (2026-11-24, 건반은 지금처럼 소리)
  if (N.phase === "done") return;
  const a = V.acc === "key" ? sigAcc(signature(key()), l) : V.acc;
  const note = { l, a, oct };
  setAcc("key");   // 변화표 버튼은 한 번 쓰고 조표대로로
  const m = midiOf(note);
  if (m < LOW - 1 || m > HIGH + 1) return;   // F3 아래 F♭3 등 건반 밖 (반음까지만 허용)
  pick(m, note);
}, {
  // 단음 ②: 음표 자리를 누르면 그 음만 들려줌 (2026-12-04 그 음부터 멜로디 → 2026-12-05 그 음만)
  // 문제를 푸는 중에는 지금 맞힐 자리까지만 — 컴퓨터는 이미 보이는 음(지금 자리는 고르기), 폰은 지금 자리("?")까지. 끝난 문제는 모든 자리
  can(slot, mouse) {
    if (!melodic() || !N.melody || N.phase === "idle" || V.refText || slot >= N.revealed) return false;
    if (N.phase === "done") return true;
    const cur = SHOWN + N.ans;
    return mouse ? slot < cur : slot <= cur;
  },
  play: listenFrom,
});

export function setAcc(v) {
  V.acc = v;
  if (dictation() && V.scoreGhost !== null) drawScore();   // ③ 악보의 흐린 음표에도 변화표 반영
  for (const b of document.querySelectorAll(".ear-acc")) {
    const bv = b.dataset.acc === "key" ? "key" : +b.dataset.acc;
    b.setAttribute("aria-pressed", String(bv === v));
  }
}
for (const b of document.querySelectorAll(".ear-acc")) b.onclick = () => setAcc(b.dataset.acc === "key" ? "key" : (V.acc === +b.dataset.acc ? "key" : +b.dataset.acc));

$("btnStart").onclick = () => {
  if (!guestGate()) return;
  newQuestion(true);
  // 폰: 시작하면 카드 위쪽이 화면 맨 위에 닿게 — 갈래·단계 막대는 위로 밀려나고 건반·버튼이 한 화면에 들어오게
  // (2026-11-24). 컴퓨터는 화면이 넉넉해서 그대로
  if (!IS_PC) cardTopIntoView();
};
$("btnReplay").onclick = toggleReplay;
// 기준음·스케일 듣기도 울리는 동안 큰 ▶는 ■ — 눌러서 멈춤 (2026-12-06)
$("btnTonic").onclick = () => { listen([{ kind: "tonic" }]); setReplaying(true); };
$("btnScale").onclick = () => { listen([{ kind: "scale" }]); setReplaying(true); };
$("btnReveal").onclick = () => {
  if (N.phase !== "ask" || V.refText) return;
  if (dictation()) {
    // 단음 ③: 정답 악보를 모두 보여 주고 다시 들려줌
    N.phase = "done"; N.dTry = null;
    Rec.finish(true);
    markKeys(); drawScore();
    setFeedback("info", t("earN3Reveal"));
    listen([{ kind: "question" }]);
    renderNoteButtons();
    return;
  }
  N.phase = "done";
  Rec.finish(true);
  // 남은 숨은 음을 모두 보여 줌 (단음 ②에서 맞힐 음이 2개면 아직 안 맞힌 것 전부)
  const rest = melodic() ? N.melody.slice(SHOWN + N.ans) : [N.q];
  markKeys(answeredMarks(rest.map(n => [n.midi, "ans"])));
  if (melodic()) { N.revealed = N.melody.length; N.ans = N.melody.length - SHOWN; }
  drawStaff(melodic() ? null : { note: N.q, cls: "good" });
  setFeedback("info", t("earReveal", { name: rest.map(fullName).join(" · ") }));
  listen([{ kind: "question" }]);
  renderNoteButtons();
};
/** 맞힐 음이 여럿인지 — 단음 ③은 늘, ②는 지금 문제의 숨은 음 수(시작 전이면 설정의 맞힐 음 개수) */
function splitReveal() {
  if (dictation()) return true;
  return melodic() && (N.melody ? N.melody.length - SHOWN : S.count) > 1;
}
/**
 * [정답(1개)] (2026-12-04): 지금 자리 하나만 보여 주고 다음 자리로 — 마지막 자리였으면 [전체 정답]과 같이 문제 끝.
 * ②는 그 음을 들려주고, ③은 음표면 그 음을(쉼표는 소리 없음)
 */
$("btnRevealOne").onclick = () => {
  if (N.phase !== "ask" || V.refText || !splitReveal()) return;
  if (dictation()) {
    const target = N.dict[N.dAns];
    N.gave.add(N.dAns); N.dAns++; N.dTry = null;
    Rec.item(true);
    skipRests();
    if (N.dAns >= N.dict.length) { $("btnReveal").onclick(); return; }
    markKeys(target.rest ? undefined : new Map([[target.note.midi, "ans"]]));
    if (!target.rest) playPicked(target.note.midi);
    setFeedback("info", t("earN3ShownNext"));
    drawScore(); renderNoteButtons();
    return;
  }
  if (SHOWN + N.ans + 1 >= N.melody.length) { $("btnReveal").onclick(); return; }
  const shown = N.q;
  N.gave.add(SHOWN + N.ans);
  Rec.item(true);
  N.revealed = N.melody.length;
  N.ans++;
  N.q = N.melody[SHOWN + N.ans];
  setAnswerSlot(SHOWN + N.ans);
  markKeys(answeredMarks());
  drawStaff(null);
  playPicked(shown.midi);
  setFeedback("info", t("earN2ShownNext", { name: fullName(shown) }));
  renderNoteButtons();
};
$("btnNext").onclick = () => { if (canNext() && guestGate()) { newQuestion(false); cardTopIntoView(); } };

// 단축키 (물리 키 기준): Enter·N·→ 다음 문제(끝난 문제), Space 문제 다시 듣기(큰 ▶와 같음 — 듣는 중이면 멈춤). 입력칸·드롭다운·로그인 창에서는 안 함
document.addEventListener("keydown", e => {
  if (!isNoteMode() || authOpen() || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
  if ((e.code === "Enter" || e.code === "KeyN" || e.code === "ArrowRight") && canNext()) { e.preventDefault(); if (guestGate()) { newQuestion(false); cardTopIntoView(); } }
  else if (e.code === "Space" && N.phase !== "idle") { e.preventDefault(); if (!V.refText) toggleReplay(); }
});

// 웹 글꼴을 다 받은 뒤 안내 문구 칸 폭을 다시 잼 (받기 전에는 대체 글꼴 폭이라서)
if (document.fonts) document.fonts.ready.then(() => { setHintWidth.key = ""; renderNoteButtons(); });
