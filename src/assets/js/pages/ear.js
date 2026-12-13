// ===== 청음 연습 (trainer/ear/index.html) — 시작점 =====
// 들려주는 음·멜로디·코드를 듣고 맞히는 연습. 갈래 [단음 | 코드] × 단계(레벨), 고른 단계는 주소 ?mode=note1 … chord4.
// 단계: 단음 ①②③, 코드 ①②③④ (만들지 않은 단계는 "준비 중"으로 보이기만 함 — LEVELS ready). 규칙은 chordoven-spec.md "청음 연습".
// 각 부분:
//   ear/theory.js       조성·스케일·출제·채점 (순수 함수)      ear/instruments.js  연주 악기(피아노·목소리·EP·기타·현악기)
//   ear/keys.js         답 고르는 건반 (F3~F5)                 ear/staff.js        눌러서 음을 고르는 오선지(조표 포함)
//   단음 화면 (2026-12-03 이 파일에서 나눔 — 이 파일에는 단계 막대·악기·컴퓨터 키보드·MIDI·폰 안내만 남김):
//     ear/note-state.js     지금 단계·악기(ctx), 출제 설정(S), 문제(N), 화면 상태(V)
//     ear/note-settings.js  출제 설정 화면          ear/note-sound.js   소리 예약·필수 재생 잠금·다시 듣기
//     ear/note.js           새 문제·답 고르기·버튼  ear/note-dictation.js  단음 ③ 악보·입력·채점
//     ear/shared.js         컴퓨터 판별·화면 스크롤 (코드 ① 화면 ear/chord1.js도 이 페이지를 거쳐 씀)
//
// 단음 ① 흐름 (2026-11-24):
//   [▶ 시작] → 스케일 → 기준음(으뜸음) → 문제 음. 그다음 문제부터는 기준음 → 문제 음 (문제마다 기준음을 먼저)
//   조를 바꾸면(출제 설정, [다른 조로 바꾸기]) 스케일을 다시 들려주고 새 문제
//   [기준음 듣기]는 언제든. 건반·오선지에서 고르는 즉시 채점. 오답이면 다시 고를 수 있고, 그때부터 그 문제는 ▶ 오른쪽에 [스케일]도 나옴
//   문제 다시 듣기는 안내 문구와 오선지 사이의 큰 ▶ 버튼(·Space)
//   [정답 확인]은 정답을 보여 주고 끝냄. 끝난 문제에서 건반·오선지를 누르면 소리만
// 단음 ② 마지막 음: 같은 화면·설정·채점. 문제 음 자리에 4음 멜로디 — 앞의 3음은 울릴 때 건반을 칠하고 악보에 하나씩 나타나고,
//   4번째 음이 문제(악보에 "?"). 처음 들려줄 때는 4번째 음이 시작될 때까지 잠금 (2026-11-24)
import { startPage } from "../common/layout.js";
import { isOpen as authOpen } from "../account/auth-dialog.js";
import { t, onLangChange } from "../i18n/index.js";
import { $, toast, firstVisitScroll } from "../common/dom.js";
import { tipTracker } from "../common/track.js";
import { store } from "../common/storage.js";
import * as Ins from "../ear/instruments.js";
import { Midi } from "../input/midi.js";
import { setKeyLabels } from "../ear/keys.js";
import { initChord1, setChordLevel, chord1Midi, chord1Lang } from "../ear/chord1.js";
import { LOW } from "../ear/theory.js";
import { IS_PC, cardTopIntoView, revealNextButton } from "../ear/shared.js";
import { ctx, isNoteMode, reloadS } from "../ear/note-state.js";
import { renderSettings } from "../ear/note-settings.js";
import { setSounding, stopListening } from "../ear/note-sound.js";
import { renderDurs } from "../ear/note-dictation.js";
import { pick, renderNoteButtons, resetNote } from "../ear/note.js";
import { Account } from "../account/account.js";
import { reviewing, startReview, stopReview, renderReview, initReview } from "../ear/review.js";
import { reloadKeyed } from "../ear/chord-settings.js";
import { initEarShare } from "../ear/share.js";
startPage({ title: "navEar" });   // 머리글 종류는 HTML data-header="guest"

// ---------- 갈래·단계 ----------
// mode = 주소 ?mode 값(한 번 정하면 바꾸지 않음 — 화면 번호(num)와 따로라 0단계·2.5단계를 끼워 넣어도 됨).
// key = 이름 문구 키(설명은 key + "Desc"), hard = 기준 없이 듣는 단계, ready = 만든 단계
const LEVELS = [
  { mode: "note1", track: "note", num: "1", key: "earN1", ready: true },
  { mode: "note2", track: "note", num: "2", key: "earN2", ready: true },
  { mode: "note3", track: "note", num: "3", key: "earN3", ready: true },   // 만드는 중 (2단계: 악보 미리보기)
  { mode: "chord1", track: "chord", num: "1", key: "earC1", ready: true },   // 코드 종류 (2026-11-25 — ear/chord1.js)
  { mode: "chord2", track: "chord", num: "2", key: "earC2", ready: true },   // 조 안의 코드 (2026-11-28 — ear/diatonic.js, 화면은 ear/chord1.js)
  { mode: "chord3", track: "chord", num: "3", key: "earC3", ready: true },   // 빈칸 맞히기 (2026-12-04 — ear/blanks.js, 화면은 ear/chord3.js · chord1.js)
  { mode: "chord4", track: "chord", num: "4", key: "earC4", ready: true },   // 코드 진행 (예전 "8마디 받아쓰기" — 2026-12-04 4 · 8마디). 예전 ⑤ 기준 없이는 2026-12-04에 뺌
];
const levelOf = m => LEVELS.find(x => x.mode === m);
// 처음 보여 줄 단계: 주소 ?mode가 있으면 그것, 없으면 이 기기에서 마지막으로 고른 단계(chordoven.ear.lastMode), 그것도 없으면 단음 ①
// (2026-11-26 — 링크로 들어온 단계가 기억보다 먼저)
const modeFromUrl = () => {
  const m = new URLSearchParams(location.search).get("mode");
  if (levelOf(m)) return m;
  const saved = store.get("ear.lastMode");
  return levelOf(saved) ? saved : "note1";
};
ctx.mode = modeFromUrl();
reloadS();   // 이 단계의 출제 설정
// 갈래마다 마지막으로 본 단계 (갈래를 오갈 때 그 단계로) — 이 기기에 기억 (chordoven.ear.lastOfTrack, 2026-11-26)
const lastOfTrack = { note: "note1", chord: "chord1" };
{
  const saved = store.getJSON("ear.lastOfTrack") || {};
  for (const tr of ["note", "chord"]) if (levelOf(saved[tr])?.track === tr) lastOfTrack[tr] = saved[tr];
}
/** 코드 패널(#panelChord)을 쓰는 단계인지 — 코드 ①·②·③ */
const isChordPanel = () => /^chord[1-4]$/.test(ctx.mode);

/** 고른 단계를 주소에 남김 — 방문 기록을 쌓지 않고 지금 주소만 바꿈 (코드 초견 setModeInUrl과 같은 방식) */
function setModeInUrl(m) {
  const u = new URL(location.href);
  if (u.searchParams.get("mode") === m) return;
  u.searchParams.set("mode", m);
  history.replaceState(history.state, "", u.pathname + u.search + u.hash);
}

/** 갈래 전환·단계 막대·설명·패널을 지금 mode에 맞게 */
function renderLevels() {
  const lv = levelOf(ctx.mode);
  lastOfTrack[lv.track] = ctx.mode;
  store.set("ear.lastMode", ctx.mode);
  store.setJSON("ear.lastOfTrack", lastOfTrack);
  for (const tr of ["note", "chord"]) {
    const b = $(tr === "note" ? "trackNote" : "trackChord");
    b.setAttribute("aria-selected", String(tr === lv.track));
  }
  $("earLevels").innerHTML = LEVELS.filter(x => x.track === lv.track).map(x => {
    const tag = !x.ready ? `<span class="tag">${t("navSoon")}</span>` : x.hard ? `<span class="tag hard">${t("earHard")}</span>` : "";
    return `<button type="button" class="ear-level${x.ready ? "" : " soon"}" data-mode="${x.mode}"${x.mode === ctx.mode ? ' aria-current="step"' : ""}>`
      + `<span class="num">${x.num}</span><span>${t(x.key)}</span>${tag}</button>`;
  }).join("");
  $("earLevelDesc").textContent = t(lv.key + "Desc");
  const cur = $("earLevels").querySelector('[aria-current="step"]');
  if (cur) cur.scrollIntoView({ block: "nearest", inline: "nearest" });
  levelArrows();
  // 패널: 만든 단계만 내용, 나머지는 "준비 중"
  $("panelNote").hidden = !isNoteMode();
  $("earKeyRow").hidden = lv.track !== "note" && !/^chord[234]$/.test(ctx.mode);   // 맨 윗줄의 조 표시는 단음 단계·코드 ②·③·④만
  $("earSoon").hidden = lv.ready;
  $("panelChord").hidden = !isChordPanel();
  $("sheetNote").hidden = lv.track !== "note" || !lv.ready;
  $("sheetChord").hidden = ctx.mode !== "chord1";
  $("sheetChord2").hidden = !/^chord[234]$/.test(ctx.mode);   // ③·④는 ②와 같은 설정 화면 (값은 따로)
  document.querySelector(".ear-layout").classList.toggle("no-sheet", $("sheetNote").hidden && $("sheetChord").hidden && $("sheetChord2").hidden);
  setChordLevel(isChordPanel() ? ctx.mode : null);
  // 폰 세로 안내(알약·가로 권유)는 보이는 패널의 건반 바로 위로 옮김 — 요소는 하나라 기억(닫음·봄)도 하나
  const kb = isChordPanel() ? $("earCKeyboard") : $("keyboard");
  kb.before($("earScrollTip"), $("earRotateTip"));
}

function goMode(m) {
  if (m === ctx.mode) return;
  if (reviewing()) stopReview(false);   // 다시 풀기는 그 단계 것 — 단계를 바꾸면 끝냄
  stopListening();
  ctx.mode = m;
  setModeInUrl(m);
  renderLevels();
  reloadS(); renderSettings();   // 출제 설정은 레벨마다 따로
  resetNote();   // 단계를 바꾸면 시작 전으로 ([▶ 시작]부터)
}
$("earLevels").addEventListener("click", e => {
  if (dragged) { dragged = false; return; }   // 마우스로 끌어서 움직였으면 단계를 고르지 않음
  const b = e.target.closest(".ear-level");
  if (b) goMode(b.dataset.mode);
});

// ---------- 단계 막대 가로 스크롤 (2026-11-24) ----------
// 폰은 손가락으로 밀면 되고, 컴퓨터는 마우스로 누른 채 좌우로 끌어도 움직임(5px 넘게 끌면 단계 고르기는 안 함).
// 잘린 쪽에만 ‹ › 버튼: 누르면 막대 폭의 70%만큼 부드럽게
let dragged = false;
{
  const bar = $("earLevels");
  let drag = null;   // { x: 누른 곳, left: 그때의 scrollLeft }
  bar.addEventListener("pointerdown", e => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag = { x: e.clientX, left: bar.scrollLeft };
    dragged = false;
  });
  window.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) { dragged = true; bar.classList.add("dragging"); }
    if (dragged) bar.scrollLeft = drag.left - dx;
  });
  window.addEventListener("pointerup", () => { drag = null; bar.classList.remove("dragging"); });
  bar.addEventListener("dragstart", e => e.preventDefault());   // 글자·버튼을 끄는 브라우저 기본 동작 막기

  // 목표 위치를 직접 계산해 끝(0 ~ 최대)에서 멈춤 — iPhone Safari에서 scrollBy를 빠르게 두 번 부르면
  // 끝을 넘어 빈 곳까지 밀려 갔음 (2026-11-24). 움직이는 중에 또 누르면 앞의 목표에서 이어서
  let target = null;
  const maxLeft = () => bar.scrollWidth - bar.clientWidth;
  const step = dir => {
    const from = target ?? bar.scrollLeft;
    target = Math.max(0, Math.min(maxLeft(), from + dir * bar.clientWidth * 0.7));
    bar.scrollTo({ left: target, behavior: "smooth" });
  };
  // 스크롤이 멈추면(0.15초 동안 움직임 없음) 목표를 잊음 — scrollend 이벤트는 옛 Safari에 없어서 직접 잼
  let quiet = 0;
  bar.addEventListener("scroll", () => { clearTimeout(quiet); quiet = setTimeout(() => { target = null; }, 150); }, { passive: true });
  bar.addEventListener("pointerdown", () => { target = null; });
  $("levelsPrev").onclick = () => step(-1);
  $("levelsNext").onclick = () => step(1);
  bar.addEventListener("scroll", levelArrows, { passive: true });
  window.addEventListener("resize", levelArrows);
}
/** 잘린 쪽에만 ‹ › 보이기 (1px 오차는 무시) */
function levelArrows() {
  const bar = $("earLevels");
  const max = bar.scrollWidth - bar.clientWidth;
  if (bar.scrollLeft > max + 1) bar.scrollLeft = max;   // 혹시 끝을 넘어갔으면 되돌림 (iPhone Safari)
  $("levelsPrev").hidden = bar.scrollLeft <= 1;
  $("levelsNext").hidden = bar.scrollLeft + bar.clientWidth >= bar.scrollWidth - 1;
}
$("trackNote").onclick = () => goMode(lastOfTrack.note);
$("trackChord").onclick = () => goMode(lastOfTrack.chord);

// ---------- 연주 악기 (기기에 저장: chordoven.earInstrument) ----------
ctx.inst = Ins.INSTRUMENTS.some(x => x.id === store.get("earInstrument")) ? store.get("earInstrument") : "piano";
function renderInst() {
  $("earInst").innerHTML = Ins.INSTRUMENTS.map(x => `<option value="${x.id}"${x.id === ctx.inst ? " selected" : ""}>${t(x.key)}</option>`).join("");
}
$("earInst").onchange = e => { ctx.inst = e.target.value; store.set("earInstrument", ctx.inst); Ins.load(ctx.inst); };
Ins.load(ctx.inst);   // 고른 악기 녹음은 페이지를 열 때 받기 시작 (첫 소리가 늦지 않게)

// ---------- 컴퓨터 키보드·MIDI 건반으로 답 고르기 (컴퓨터에서만, 2026-11-24) ----------
// 출제 설정 "MIDI 입력 허용". 직접 켜고 끈 적이 있으면 그 값(chordoven.earMidi), 없으면 이 브라우저가 MIDI 권한을
// 이미 허용했는지로 정함 — 허용했으면 켜짐, 아니면 꺼짐 (2026-11-24, 아래 IS_PC 블록의 midiDefault)
let midiOn = store.get("earMidi") === "on";

// 키보드 배열 (물리 키 e.code 기준 → 한글 입력 상태에서도 동작): F3부터 반음씩
//   q 2 w 3 e 4 r t 6 y 7 u i 9 o 0 p - [ ] k , l . /
//   = F3 F♯3 G3 G♯3 A3 A♯3 B3 C4 C♯4 D4 D♯4 E4 F4 F♯4 G4 G♯4 A4 A♯4 B4 C5 C♯5 D5 D♯5 E5 F5
//   윗줄(q~])이 흰 건반, 그 사이 숫자·- 가 검은 건반 — 랜덤 코드 연습의 C3부터 배열과 같은 모양, 끝 다섯 개(k , l . /)도 같은 방식
const KEY_CODES = ["KeyQ", "Digit2", "KeyW", "Digit3", "KeyE", "Digit4", "KeyR", "KeyT", "Digit6", "KeyY", "Digit7", "KeyU",
  "KeyI", "Digit9", "KeyO", "Digit0", "KeyP", "Minus", "BracketLeft", "BracketRight", "KeyK", "Comma", "KeyL", "Period", "Slash"];
const KEY_MIDI = new Map(KEY_CODES.map((c, i) => [c, LOW + i]));   // F3(53)부터
/** e.code → 건반에 적을 글자 ("KeyQ" → "Q", "Digit2" → "2", "BracketLeft" → "[") */
const KEY_CHAR = { Minus: "-", BracketLeft: "[", BracketRight: "]", Comma: ",", Period: ".", Slash: "/" };
const keyChar = c => KEY_CHAR[c] || c.replace(/^(Key|Digit)/, "");

if (IS_PC) {
  document.addEventListener("keydown", e => {
    if (!isNoteMode() || authOpen() || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    const m = KEY_MIDI.get(e.code);
    if (m === undefined) return;
    e.preventDefault();
    pick(m);
  });

  // 건반에 키보드 글자 (2026-11-24 — 랜덤 코드 연습처럼)
  setKeyLabels(new Map(KEY_CODES.map((c, i) => [LOW + i, keyChar(c)])));

  // MIDI: 출제 설정의 "MIDI 입력 허용"이 켜져 있을 때만. 단음은 누르는 순간 답 (뗌·페달은 쓰지 않음 —
  // 한 음씩 고르는 단계라서). 켤 때 아직 권한이 없으면 브라우저가 권한 창을 띄우고, 거부하면 다시 끔 (랜덤 코드 연습의 MIDI 입력 모드와 같은 흐름)
  Midi.on("noteon", (m, vel) => { if (!midiOn || document.querySelector("dialog[open]")) return; if (isNoteMode()) pick(m); else chord1Midi("on", m, vel); });
  // 코드 ①은 소리만 — 코드 초견과 같이 떼기·서스테인 페달도 (2026-11-25)
  Midi.on("noteoff", m => { if (midiOn && !isNoteMode()) chord1Midi("off", m); });
  Midi.on("pedal", on => { if (midiOn && !isNoteMode()) chord1Midi("pedal", on); });
  Midi.on("state", renderMidi);
  $("earMidiOpt").checked = midiOn;
  $("earMidiOpt").onchange = async e => {
    midiOn = e.target.checked; store.set("earMidi", midiOn ? "on" : "off"); renderMidi();
    if (midiOn && !(await Midi.connect())) { midiOn = false; store.set("earMidi", "off"); $("earMidiOpt").checked = false; renderMidi(); toast(t("midiDenied")); }
  };
  // 지원하지 않는 브라우저(Safari 등): 체크는 켜지지 않고 안내만
  if (!Midi.supported) {
    $("earMidiLabel").classList.add("is-off");
    $("earMidiLabel").addEventListener("click", e => { e.preventDefault(); toast(t("midiUnsupported")); });
  }
  // 처음 값: 직접 고른 적이 없으면 권한 상태로 (허용한 브라우저 → 켜짐). 그다음 켜져 있으면 연결 (허용했으면 권한 창 없이)
  midiDefault().then(() => {
    $("earMidiOpt").checked = midiOn;
    renderMidi();
    if (midiOn) Midi.connect().then(ok => { if (!ok) { midiOn = false; store.set("earMidi", "off"); $("earMidiOpt").checked = false; renderMidi(); } });
  });
}

/** 직접 켜고 끈 적이 없으면(저장된 값 없음) MIDI 권한이 이미 허용돼 있는지로 midiOn을 정함. 조회를 못 하는 브라우저는 꺼짐 */
async function midiDefault() {
  if (store.get("earMidi") !== null || !Midi.supported || !navigator.permissions) return;
  try { midiOn = (await navigator.permissions.query({ name: "midi" })).state === "granted"; } catch (e) { /* Firefox 등 — 꺼짐 */ }
}

/**
 * MIDI 상태 글씨: 연결됨(초록 점, 기기 이름은 툴팁) / 켜져 있는데 기기 없음(빨간 점) / 미지원 브라우저 안내.
 * 출제 설정의 체크 옆(#midiStatus)과 건반 오른쪽 위(#midiStatusKb) 두 곳에 똑같이 (2026-11-24)
 */
function renderMidi() {
  if (!IS_PC) return;
  const on = midiOn && Midi.state === "ready" && Midi.devices.length > 0;
  const none = midiOn && Midi.state === "ready" && !on;
  for (const id of ["midiStatus", "midiStatusKb"]) {
    const el = $(id);
    el.textContent = !Midi.supported ? t("midiUseChrome") : on ? t("midiConnected") : none ? t("midiNoDevice") : "";
    el.className = "midi-status" + (on ? " on" : none ? " none" : "");
    if (on) el.title = Midi.devices.join("\n"); else el.removeAttribute("title");
  }
}

setModeInUrl(ctx.mode);   // 주소에 mode가 없거나 모르는 값이면 지금 단계(기억한 단계, 없으면 note1)로 고쳐 둠 (코드 초견과 같은 방식)
// 코드 ① 화면 (ear/chord1.js) — 악기·로그인 창·스크롤은 이 페이지 것을 함께 씀
initChord1({ inst: () => ctx.inst, authOpen, cardTopIntoView, revealNextButton: () => revealNextButton($("btnCNext")), setInstLocked: setSounding });
renderInst(); renderSettings(); renderLevels(); resetNote(); renderMidi(); renderDurs();
onLangChange(() => { renderInst(); renderLevels(); renderNoteButtons(); renderMidi(); chord1Lang(); renderReview(); });

// ---------- 틀린 문제 다시 풀기 (2026-12-06, ear/review.js) ----------
// 마이페이지의 [다시 풀기] → ?mode=<단계>&review=1. 로그인 상태를 안 뒤(profile 이벤트) 그 단계의 목록을 받아 두고,
// 소리는 [▶ 시작]부터(브라우저가 누르기 전에는 소리를 막음). 끝나거나 그만두면 기기에 저장된 출제 설정으로 되돌리고 시작 전으로
function afterReview() {
  stopListening();
  reloadS(); renderSettings();
  reloadKeyed();
  if (isChordPanel()) { setChordLevel(null); setChordLevel(ctx.mode); }   // 코드 단계도 시작 전으로
  resetNote();
}
initReview();
initEarShare();   // 출제 설정 공유 링크 · [기본값으로] (2026-12-11, ear/share.js)
let reviewFromUrl = new URLSearchParams(location.search).get("review") === "1";
Account.on("profile", async () => {
  if (!reviewFromUrl) return;
  reviewFromUrl = false;
  const u = new URL(location.href); u.searchParams.delete("review");
  history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  if (!startReview(await Account.reviewItems("ear_" + ctx.mode), afterReview)) toast(t("reviewNone"));
});

// ---------- 폰 세로 안내 (2026-11-25 — 다른 연습 페이지와 같게, 건반 바로 위) ----------
// 보이는 곳(폰 세로)은 CSS(practice.css)가 정함. 랜덤 코드 연습과 따로 기억: chordoven.earRotateTip · chordoven.earScrollTip
// - "폰을 가로로 돌리면 건반이 커져요." + ×: 닫으면 이 기기에서 다시 안 나옴
// - "▼ 아래로 내리면 출제 설정을 바꿀 수 있어요" 알약: 누르면 출제 설정으로 스크롤. 출제 설정 제목이 화면 위쪽 65% 안에
//   한 번 들어오거나 알약·×를 누르면 다시 안 나옴 (넓은 화면은 처음부터 보여서 곧바로 끝남)
$("earRotateTip").hidden = store.get("earRotateTip") === "closed";
const rotateUx = tipTracker("rotate", $("earRotateTip"));   // 안내 반응 기록 (common/track.js)
$("earRotateTipX").onclick = () => { rotateUx.done("close"); $("earRotateTip").hidden = true; store.set("earRotateTip", "closed"); };
matchMedia("(orientation: landscape)").addEventListener("change", e => { if (e.matches) rotateUx.done("rotate"); else rotateUx.check(); });
// 처음 연 모바일은 지금 보이는 출제 설정으로 직접 내려 주고 알약은 띄우지 않음 (2026-12-12, common/dom.js — 단계마다가 아니라 페이지에 한 번)
if (firstVisitScroll("ear", ".sheet:not([hidden]) h2")) store.set("earScrollTip", "seen");
{
  const tip = $("earScrollTip");
  const heads = [...document.querySelectorAll("#sheetNote h2, #sheetChord h2, #sheetChord2 h2")];   // 단음·코드 출제 설정 — 보이는 쪽에 닿으면 끝
  const head = heads[0];
  let ux = null;   // 안내 반응 기록 (common/track.js) — 알약·×를 먼저 보내 뒤따르는 "scroll"은 무시됨
  const done = () => { ux?.done("scroll"); tip.hidden = true; store.set("earScrollTip", "seen"); seen.disconnect(); };
  const seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) done(); }, { rootMargin: "0px 0px -35% 0px" });
  if (store.get("earScrollTip") !== "seen" && head && "IntersectionObserver" in window) {
    tip.hidden = false;
    ux = tipTracker("scroll", tip);
    heads.forEach(h => seen.observe(h));   // 숨겨진 쪽은 화면에 들어오지 않아서 셈에 안 들어감
    $("earScrollTipGo").onclick = () => { ux.done("go"); done(); document.querySelector(".sheet:not([hidden])")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
    $("earScrollTipX").onclick = () => { ux.done("close"); done(); };
  }
}
