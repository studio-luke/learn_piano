// ===== 코드 초견 (trainer/chord-improv/index.html) — 시작점 =====
// 메트로놈에 맞춰 나오는 코드를 보고 바로 연주하는 연습. 한 페이지에 모드 탭 두 개:
//   "random"  랜덤 코드 — 이전·현재·다음 코드, 한 코드당 ½·1·2마디 (주소 ?mode=random).
//             출제 설정 "코드 진행" [완전 랜덤 | 개연성 있게(키·기능 문법)] — 2026-12-12 화성 진행 연습 탭(?mode=harmony)을 합침
//   "prog"    8마디 초견 — 입시형 코드진행 악보 (주소 ?mode=prog, 5단계부터)
// 각 부분을 만들고 서로 연결해요:
//   improv/metronome.js  메트로놈(클릭 예약·카운트인)     improv/keys.js      88건반(컴퓨터만, 누르는 동안만 선택)
//   improv/random.js     무작위 코드 모드(코드 넘기기)    improv/settings.js  무작위 코드 모드의 출제 설정
//   practice/audio.js    피아노 소리(랜덤 코드 연습과 같음) — 메트로놈도 같은 소리 장치를 씀
//   input/midi.js        MIDI 건반 (hold 규칙)
// 규칙은 chordoven-spec.md "코드 초견".
import { startPage } from "../common/layout.js";
import { isOpen as authOpen } from "../account/auth-dialog.js";
import { t, onLangChange } from "../i18n/index.js";
import { $, toast } from "../common/dom.js";
import { store } from "../common/storage.js";
import { Sound } from "../practice/audio.js";
import { Midi } from "../input/midi.js";
import { trackStart, trackSettings, tipTracker } from "../common/track.js";
import { createMetronome, clampBpm, BPM_MIN, BPM_MAX } from "../improv/metronome.js";
import { initKeys, press } from "../improv/keys.js";
import { initSettings, syncSettingsUI, presetSource, applyPreset, HAD_SAVED, setGen, DEFAULTS, S as RandomS } from "../improv/settings.js";
import { initPresetLink } from "../common/share-settings.js";
import { Engine } from "../core/engine.js";
import { ROUTES } from "../common/sitemap.js";
import * as Random from "../improv/random.js";
import { generateProgression } from "../improv/progression.js";
import { drawSheet, fitLabels, setPerLine } from "../improv/sheet.js";
import { initProgSettings, syncProgUI, progOptions, applyProgPreset, S as ProgS, HAD_SAVED as PROG_SAVED, DEFAULTS as PROG_DEFAULTS } from "../improv/prog-settings.js";
import { encodeHarmony, decodeHarmony, sameHarmony, encodeProg, decodeProg, sameProg } from "../common/preset.js";

startPage({ title: "navImprov" });


/** 컴퓨터인지 (마우스처럼 정확히 가리키고 올릴 수 있는 기기) — 랜덤 코드 연습 practice/settings.js IS_PC와 같은 기준 */
const IS_PC = !!(window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches);
document.body.classList.toggle("is-mobile", !IS_PC);   // 모바일에서만 다른 모양 (improv.css .is-mobile)

// ---------- 기기에 저장하는 값 (계정에는 올리지 않음) ----------
//   chordoven.improvBpm        템포 (두 모드 공통)
//   chordoven.improvMidiSound  MIDI 건반 입력 시 소리 재생 ("off"면 끔, 처음엔 켜짐)
//   chordoven.improvRandom.v1  무작위 코드 모드의 출제 설정 (improv/settings.js)
let bpm = clampBpm(store.get("improvBpm") ?? undefined);
let midiSound = store.get("improvMidiSound") !== "off";

// ---------- 모드 탭 ----------
const MODES = ["random", "prog"];
const TABS = { random: $("tabRandom"), prog: $("tabProg") };
const PANELS = { random: $("panelRandom"), prog: $("panelProg") };
const SHEETS = { random: $("sheetRandom"), prog: $("sheetProg") };   // 모드별 출제 설정
let mode = "random";
/** 이전·현재·다음 코드 화면(improv/random.js)을 쓰는 모드인지 */
const chordMode = m => m !== "prog";

/**
 * 주소의 ?mode → 지금 모드. 모르는 값이나 없으면 랜덤 코드 (주소는 setModeInUrl이 ?mode=random으로 맞춤 — 2026-11-17).
 * 옛 화성 진행 연습 주소(?mode=harmony — 북마크·공유 링크 ?hpreset)는 랜덤 코드 + 개연성 있게로, 무작위 코드 공유 링크(?preset)는
 * 완전 랜덤으로 (2026-12-12 — 코드 진행은 저장된 설정이라, 링크 설정이 지금과 같아 링크가 아무것도 안 할 때도 맞는 쪽이 보이게)
 */
function modeFromUrl() {
  const q = new URLSearchParams(location.search), m = q.get("mode");
  if (m === "harmony" || q.has("hpreset")) setGen("harmony");
  else if (q.has("preset")) setGen("random");
  return MODES.includes(m) ? m : "random";
}

/**
 * 고른 모드를 주소에 남김. 방문 기록을 새로 쌓지 않고 지금 주소만 바꿔요(replaceState) —
 * 탭을 여러 번 눌러도 뒤로 가기 한 번이면 이전 페이지로 (통계 화면 탭과 같은 방식, stats/view.js setModeInUrl)
 */
function setModeInUrl(m) {
  const u = new URL(location.href);
  if (u.searchParams.get("mode") === m) return;
  u.searchParams.set("mode", m);   // 랜덤 코드도 ?mode=random (2026-11-17 — 예전엔 mode 없음)
  history.replaceState(history.state, "", u.pathname + u.search + u.hash);
}

/** 모드 화면 바꾸기: 고른 탭만 선택 표시, 그 모드의 내용·출제 설정만 보임 (출제 설정이 없으면 연습 카드가 전체 폭) */
function showMode(m) {
  mode = m;
  for (const x of MODES) {
    TABS[x].setAttribute("aria-selected", String(x === m));
    TABS[x].tabIndex = x === m ? 0 : -1;   // 탭 줄 안에서는 ← → 로 옮겨 다님 (아래 keydown)
    PANELS[x].hidden = PANELS[x] !== PANELS[m];
    if (SHEETS[x]) SHEETS[x].hidden = SHEETS[x] !== SHEETS[m];
  }
  document.querySelector(".im-layout").classList.toggle("no-sheet", !SHEETS[m]);
  // 모드별 모양 (improv.css): 8마디 모드는 박 점 없음, 폰 가로 간격 줄이기 등
  document.querySelector(".im-layout .im-card").classList.toggle("is-prog", m === "prog");
  document.querySelector(".im-layout").classList.toggle("is-prog", m === "prog");   // 컴퓨터에서도 출제 설정을 악보 아래로
  // 모바일 8마디 모드: [새 코드진행]이 주인공(주황), 시작 버튼은 보통 버튼 "메트로놈" (2026-11-10)
  const mobileProg = !IS_PC && m === "prog";
  $("btnNewProg").classList.toggle("primary", mobileProg);
  $("btnPlay").classList.toggle("primary", !mobileProg);
  renderPlayText();
  $("btnNewProg").hidden = m !== "prog";
  // 폰 세로 안내("가로로 돌리면…" + "▼ 아래로 내리면…" 알약)의 자리 (2026-11-10):
  // 무작위 코드 모드는 연습 카드와 출제 설정 사이, 8마디 모드는 카드 안의 박 점 자리(8마디 모드는 박 점을 없앰)
  const between = document.querySelector(".im-between");
  if (m === "prog") $("beatDots").after(between);
  else document.querySelector(".im-layout .im-card").after(between);
  $("rotateRandom").hidden = !chordMode(m); $("rotateProg").hidden = m !== "prog";   // "코드를 더 크게" / "악보를 더 크게"
  scrollTip.show(m);   // showMode는 아래 scrollTip을 만든 뒤에만 불림
  if (m === "prog") fitLabels();   // 숨겨져 있을 때 그린 악보는 폭을 잴 수 없어서, 보일 때 코드 기호 크기를 다시 맞춤
  renderDots(null);
}

// 탭을 바꾸면 메트로놈은 멈춤 (모드마다 무엇을 셀지 달라서)
for (const m of MODES) TABS[m].onclick = () => { if (metro.running) metro.stop(); showMode(m); setModeInUrl(m); };

// 키보드: 탭에 초점이 있을 때 ← → 로 다른 탭으로 (탭 목록의 일반적인 키 동작)
$("tabRandom").parentElement.addEventListener("keydown", e => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const i = MODES.indexOf(e.target.dataset.mode);
  if (i < 0) return;
  const next = MODES[(i + (e.key === "ArrowRight" ? 1 : MODES.length - 1)) % MODES.length];
  e.preventDefault();
  TABS[next].focus();
  TABS[next].click();
});

// ---------- 박 점 ----------
/**
 * 박 점 그리기. d = { count: 점 개수, on: 켤 점, accent: 마디 첫 박인 점들 } — null이면 멈춘 상태(한 마디 4개, 모두 꺼짐).
 * 무작위 코드 모드는 한 코드가 이어지는 박 수만큼(½마디 2 · 1마디 4 · 2마디 8 — 4개마다 띄움), 그 밖에는 한 마디 4개
 */
function renderDots(d) {
  const box = $("beatDots");
  const count = d ? d.count : mode === "prog" && prog ? prog.meter.pulses : 4;
  if (box.children.length !== count) box.innerHTML = "<i></i>".repeat(count);
  [...box.children].forEach((el, i) => {
    el.classList.toggle("on", !!d && i === d.on);
    el.classList.toggle("accent", !!d && d.accent.includes(i));
  });
}

// ---------- 메트로놈·카운트인 ----------
// 시작하면 한 마디 카운트인(클릭 4번 동안 "3, 2, 1, GO"), 그다음부터 박마다 모드가 화면을 바꿈 (2026-11-10)
const metro = createMetronome({
  getContext: Sound.context,
  onBeat: info => {
    if (chordMode(mode)) { renderDots(Random.beat(info)); return; }
    // 8마디 모드 (지금은 메트로놈만 — 악보 강조는 나중에)
    const c = $("countIn");
    if (info.countIn) {
      c.hidden = false;
      c.textContent = info.label;
      c.classList.toggle("go", info.label === "GO");
      c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop");   // 숫자가 바뀔 때마다 톡 튀어나옴 (애니메이션 다시 시작)
    } else c.hidden = true;
    renderDots({ count: prog.meter.pulses, on: info.beat, accent: [0] });
  },
  onStop: () => renderPlay(),
  // 소리 장치를 쓸 수 없음(영상통화 중 등) → 클릭 소리 없이 그대로 진행하고 안내만 (2026-11-10, 이유는 metronome.js)
  onSilent: () => toast(t("improvSilent"), 6000),
});

/** 시작/중지 버튼 글자: "▶ 시작" / "■ 중지" — 모바일 8마디 모드에서는 "▶ 메트로놈" / "■ 중지" (그 화면의 주인공은 [새 코드진행]이라서) */
function renderPlayText() {
  const on = metro.running;
  $("btnPlayText").textContent = t(on ? "improvStop" : !IS_PC && mode === "prog" ? "improvMetronome" : "improvStart");
}

/** 시작/중지 버튼 글자와 상태 + 멈췄으면 화면을 처음 상태로 */
function renderPlay() {
  const on = metro.running;
  $("btnPlay").setAttribute("aria-pressed", String(on));
  renderPlayText();
  if (!on) {
    $("countIn").hidden = true;
    Random.stop();
    renderDots(null);
  }
  keepAwake(on);
}

/** 시작/중지 바꾸기 — [▶ 시작 / ■ 중지] 버튼과 Space 키 */
function togglePlay() {
  if (metro.running) { metro.stop(); return; }
  // 무작위 코드 모드: 첫 코드를 뽑을 수 없는 설정이면(코드 종류·베이스 0개) 시작하지 않고 이유를 알림
  if (chordMode(mode)) { const err = Random.start(); if (err) { toast(t(err)); return; } }
  trackStart();   // 코드 초견은 비회원 제한(guestGate)을 거치지 않으므로 첫 재생을 연습 시작으로 셈
  settingsNow();
  metro.start({ bpm, beats: mode === "prog" ? prog.meter.pulses : 4, countIn: true });   // 소리를 낼 수 없어도 소리 없이 진행 (onSilent)
  renderPlay();
}
$("btnPlay").onclick = togglePlay;

// ---------- 출제 설정 변경 기록 (2026-12-11, common/track.js) ----------
// 문제가 없는 페이지라 재생을 시작할 때 지난 재생과 비교하고, 재생 중에 바꾸면 마지막으로 만진 뒤 5초 지나 한 번에 보냄
// (옵션을 연달아 여러 개 바꾸는 동안 이벤트가 여러 개 나가지 않게). 바뀐 게 없으면 trackSettings가 보내지 않음
// 기록 이름은 탭마다(improv_random · improv_prog). 코드 진행 [완전 랜덤 | 개연성 있게]은 improv_random의 gen 변경으로 남음
// (2026-12-11~12-12에는 화성 진행 연습 탭이 improv_harmony였음)
const settingsNow = () => trackSettings("improv_" + mode, mode === "prog" ? ProgS : RandomS);
let settingsWait = 0;
for (const id of ["sheetRandom", "sheetProg"]) for (const ev of ["click", "input"]) $(id).addEventListener(ev, () => {
  if (!metro.running) return;
  clearTimeout(settingsWait);
  settingsWait = setTimeout(settingsNow, 5000);
});

// ---------- Space: 시작/중지 (2026-11-10) ----------
// 옵션 체크·코드 칩·라디오·버튼에 초점이 있어도 그것을 누르지 않고 시작/중지 (랜덤 코드 연습·코드 추론하기의 Space와 같은 방식).
// 템포 칸에 숫자를 쓴 뒤 바로 Space로 시작할 수 있게 템포 칸에서도 동작. 로그인 창 등이 열려 있거나 글자 칸(select 등)이면 그대로
const spaceTarget = e => {
  if (e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey) return false;
  if (authOpen() || document.querySelector("dialog[open]")) return false;
  const el = e.target, tag = (el.tagName || "").toLowerCase();
  return !(tag === "select" || tag === "textarea" || el.isContentEditable || (tag === "input" && !/^(checkbox|radio|number)$/.test(el.type)));
};
document.addEventListener("keydown", e => {
  if (!spaceTarget(e)) return;
  e.preventDefault();             // 페이지 스크롤·체크 바꾸기 막기
  if (!e.repeat) togglePlay();    // 누르고 있어도 한 번만
}, true);
// 체크박스·버튼은 Space를 뗄 때 눌림(클릭)으로 처리하는 브라우저가 있어서, 뗄 때도 막음
document.addEventListener("keyup", e => { if (spaceTarget(e)) e.preventDefault(); }, true);

// ---------- 템포 (30~240, 기본 60 — 2026-11-10) ----------
// 연주 중에 바꾸면 다음 박부터 적용. 칸에 쓰는 동안(input)에는 범위 밖 값을 그대로 두고, 칸을 벗어날 때(change) 범위로 맞춤
const bpmInput = $("bpm");
function setBpm(v, fromTyping = false) {
  bpm = clampBpm(v);
  if (!fromTyping) bpmInput.value = bpm;
  metro.setBpm(bpm);
  store.set("improvBpm", String(bpm));
}
bpmInput.value = bpm;
bpmInput.addEventListener("input", () => {
  const n = Number(bpmInput.value);
  if (bpmInput.value !== "" && n >= BPM_MIN && n <= BPM_MAX) setBpm(n, true);
});
bpmInput.addEventListener("change", () => setBpm(bpmInput.value === "" ? bpm : bpmInput.value));
/**
 * −/+ 버튼 (2026-11-10): 누르는 순간 1 바뀌고, 꾹 누르고 있으면 HOLD_DELAY 뒤부터 HOLD_EVERY마다
 * 다음 10단위로 (60에서 + : 61 → 70 → 80…, − : 59 → 50 → 40…).
 * 손가락이 10px 넘게 움직이면(스크롤하려던 것) 반복을 멈춤. 키보드(Tab으로 초점 → Enter·Space)는 click으로 1씩.
 * @param dir  -1(−) | 1(+)
 */
const HOLD_DELAY = 500, HOLD_EVERY = 250;
/** 그 방향의 다음 10단위 값: tenStep(61, 1) = 70, tenStep(70, 1) = 80, tenStep(59, -1) = 50 (범위 끝은 setBpm이 맞춤) */
const tenStep = (v, dir) => (dir > 0 ? Math.floor(v / 10) * 10 + 10 : Math.ceil(v / 10) * 10 - 10);
function stepButton(btn, dir) {
  let timer = 0, start = null;
  const end = () => { clearTimeout(timer); clearInterval(timer); timer = 0; start = null; };
  btn.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    e.preventDefault();   // 초점·글자 선택이 생기지 않게 (누르는 순간 바뀌므로 click은 아래에서 무시)
    end();
    start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    setBpm(bpm + dir);
    timer = setTimeout(() => { setBpm(tenStep(bpm, dir)); timer = setInterval(() => setBpm(tenStep(bpm, dir)), HOLD_EVERY); }, HOLD_DELAY);
  });
  btn.addEventListener("pointermove", e => {
    if (start && e.pointerId === start.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) end();
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) btn.addEventListener(ev, end);
  btn.addEventListener("contextmenu", e => e.preventDefault());   // 폰에서 꾹 누를 때 메뉴가 뜨지 않게
  // 키보드로 누른 click만 받음 (마우스·터치는 이미 pointerdown에서 바꿨음 — detail 0 = 키보드)
  btn.addEventListener("click", e => { if (e.detail === 0) setBpm(bpm + dir); });
}
stepButton($("bpmDown"), -1);
stepButton($("bpmUp"), 1);

// ---------- 화면 꺼짐 방지 (재생 중에만 — 폰을 악보대에 세워 두고 볼 때, 2026-11-10) ----------
// Wake Lock은 탭이 뒤로 가면 브라우저가 풀어 버려서, 돌아왔을 때 아직 재생 중이면 다시 요청해요. 지원하지 않는 브라우저는 그냥 넘어감
let wakeLock = null;
async function keepAwake(on) {
  if (!("wakeLock" in navigator)) return;
  try {
    if (on && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch (e) { /* 배터리 절약 모드 등으로 거절되면 화면 꺼짐 방지 없이 계속 */ }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && metro.running) keepAwake(true); });

// ---------- 88건반과 MIDI 건반 (컴퓨터에서만, 2026-11-10) ----------
// 아직 연주를 채점하지 않으니 누르는 동안 하이라이트 + 소리만.
//   - 마우스: 누르면 선택·소리, 떼면 해제·소리 줄어듦 (늘 소리 — "MIDI 건반 입력 시 소리 재생" 옵션은 MIDI에만)
//   - MIDI: hold 규칙(누르는 동안만 선택). 세기·떼기·서스테인 페달 반영(practice/audio.js noteOn 등)
//   - 권한: 전에 허용한 브라우저면 페이지를 열 때 자동 연결, 아니면 [MIDI 건반 연결]을 누를 때 권한 창 (모든 방문자에게 권한 창을 띄우지 않으려고)
if (IS_PC) {
  Sound.preload();   // 피아노 녹음 (폰은 메트로놈만 쓰니 받지 않음)
  $("keysCard").hidden = false;
  initKeys((m, down) => { if (down) Sound.noteOn(m, 90); else Sound.noteOff(m); });

  $("optMidiSound").checked = midiSound;
  $("optMidiSound").onchange = e => { midiSound = e.target.checked; store.set("improvMidiSound", midiSound ? "on" : "off"); };
  // MIDI 건반이 연결되지 않았으면 옵션은 막고(renderMidi의 is-off), 누르면 그 이유에 맞게: 권한 요청 / 미지원 안내 / 건반 연결 안내 (2026-11-17)
  $("midiSoundLabel").addEventListener("click", e => {
    if (!$("midiSoundLabel").classList.contains("is-off")) return;
    e.preventDefault();
    if (Midi.state === "ready") toast(t("improvMidiPlugIn")); else $("midiConnect").onclick();
  });

  let soundTipShown = false;
  Midi.on("noteon", (m, vel) => {
    if (document.querySelector("dialog[open]")) return;   // 로그인 창 등이 열려 있으면 꺼짐 (랜덤 코드 연습과 같은 규칙)
    press(m, "midi", true);
    if (midiSound) {
      Sound.noteOn(m, vel);
      // 화면을 한 번도 누르지 않았으면 브라우저가 소리를 막음(MIDI 입력은 "사용자가 눌렀다"로 인정되지 않음) → 한 번만 안내
      setTimeout(() => { if (!soundTipShown && !Sound.running()) { soundTipShown = true; toast(t("midiClickForSound")); } }, 300);
    }
  });
  Midi.on("noteoff", m => { press(m, "midi", false); Sound.noteOff(m); });
  Midi.on("pedal", on => Sound.pedal(on));
  Midi.on("state", () => { renderMidi(); if (Midi.devices.length) Sound.loadFull(); });   // 건반이 연결되면 88건반 녹음도 미리 받기

  $("midiConnect").onclick = async () => {
    if (!Midi.supported) { toast(t("midiUnsupported")); return; }
    if (!(await Midi.connect())) toast(t("midiDenied"));
    renderMidi();
  };
  Midi.autoConnect();
  renderMidi();
}

/**
 * 건반 위 작은 글씨: "● MIDI 연결됨"(초록 점, 기기 이름은 툴팁) / "● 연결된 MIDI 건반 없음"(빨간 점) /
 * 지원하지 않는 브라우저 안내. 아직 권한을 받지 않았으면(또는 거부했으면) [MIDI 건반 연결] 버튼 — 랜덤 코드 연습과 같은 문구
 */
function renderMidi() {
  if (!IS_PC) return;
  const el = $("midiStatus");
  const ready = Midi.state === "ready";
  const on = ready && Midi.devices.length > 0;
  el.textContent = !Midi.supported ? t("midiUseChrome") : on ? t("midiConnected") : ready ? t("midiNoDevice") : "";
  el.classList.toggle("on", on);
  el.classList.toggle("none", ready && !on);
  if (on) el.title = Midi.devices.join("\n"); else el.removeAttribute("title");
  $("midiConnect").hidden = !Midi.supported || ready;
  // 소리 재생 옵션: 건반이 연결됐을 때만 켜고 끌 수 있음. 아니면 회색 + 이유(권한 필요 / 건반 연결 필요, 미지원 브라우저는 이유 없이)
  $("midiSoundLabel").classList.toggle("is-off", !on);
  $("optMidiSound").setAttribute("aria-disabled", String(!on));
  $("midiSoundNeed").textContent = on || !Midi.supported ? "" : t(ready ? "improvMidiNeedDevice" : "improvMidiNeedPerm");
}

initSettings();

// ---------- 8마디 코드진행 (5단계, 2026-11-10) ----------
// 페이지를 열 때 하나 만들어 두고, [새 코드진행]을 누를 때만 새로 (옵션을 바꿔도 지금 악보는 그대로).
// 메트로놈은 박자표의 펄스마다(6/8은 한 마디 2번). 연주 중에 새로 만들면: 박자표가 같으면 계속, 바뀌면 멈춤(한 마디 박 수가 달라져서)
let prog = null;
function newProgression() {
  const before = prog;
  prog = generateProgression(progOptions());
  drawSheet(prog);
  if (metro.running && mode === "prog" && before && before.meter.pulses !== prog.meter.pulses) metro.stop();
  else if (!metro.running) renderDots(null);
}
// 폰 세로(폭 600px 이하)는 2마디 × 4줄, 그 밖에는 4마디 × 2줄 (2026-11-10 — 4마디 × 2줄은 폰 세로에서 코드 기호가 너무 작았음).
// 폰을 돌리면 바로 다시 그림
{
  const portrait = matchMedia("(max-width: 600px) and (orientation: portrait)");
  const apply = () => setPerLine(portrait.matches ? 2 : 4);
  apply();
  portrait.addEventListener("change", apply);
}
initProgSettings();
$("btnNewProg").onclick = newProgression;
newProgression();

// ---------- 폰 세로 첫 방문: 출제 설정이 아래에 있다고 알려주는 알약 (2026-11-10) ----------
// "가로로 돌리면…" 안내 위에 겹쳐 뜸(자리는 showMode). 코드 추론하기(pages/naming.js)와 같은 방식이고, 모드마다 따로 기억:
//   무작위 코드 모드 chordoven.improvScrollTip "아래로 내리면 등장할 코드를 고를 수 있어요" → 무작위 코드 모드 출제 설정
//   8마디 모드     chordoven.improvProgScrollTip "아래로 내리면 출제 옵션을 고를 수 있어요" → 8마디 모드 출제 설정
// 그 모드의 출제 설정 제목이 화면 위쪽 40% 안에 한 번 들어오거나(= 아래로 내려서 봄) 알약을 누르면 그 모드에서는 다시 안 나옴.
// 다른 두 페이지는 "위쪽 65%"인데, 이 페이지는 연습 카드가 짧아서 출제 설정 제목이 처음부터 화면 아래쪽에 보임 → 65%면 알약이 뜨자마자 사라졌음.
// 알약은 CSS가 폰 세로에서만 보여 줌
const scrollTip = (() => {
  const tip = $("scrollTip");
  const TIPS = {
    random: { key: "improvScrollTip", sheet: "sheetRandom", text: "improvScrollTip" },
    prog: { key: "improvProgScrollTip", sheet: "sheetProg", text: "progScrollTip" },
  };
  let current = "random";
  const ok = "IntersectionObserver" in window;
  for (const [m, x] of Object.entries(TIPS)) {
    x.active = ok && store.get(x.key) !== "seen";
    if (!x.active) continue;
    // 출제 설정 제목을 한 번 보면 그 모드의 알약은 끝 (다른 모드의 출제 설정은 숨겨져 있어서 화면에 들어오지 않음)
    x.seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) done(m); }, { rootMargin: "0px 0px -60% 0px" });
    x.seen.observe(document.querySelector("#" + x.sheet + " h2"));
  }
  function done(m, action = "scroll") {
    const x = TIPS[m];
    x.ux?.done(action);   // 안내 반응 기록 (common/track.js)
    x.active = false; store.set(x.key, "seen");
    if (x.seen) x.seen.disconnect();
    if (m === current) tip.hidden = true;
  }
  $("scrollTipGo").onclick = () => { const m = current; done(m, "go"); $(TIPS[m].sheet).scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("scrollTipX").onclick = () => done(current, "close");   // ×: 스크롤하지 않고 닫기 (다시 안 나옴)
  /** 모드를 바꿀 때: 그 모드의 알약이 아직 남았으면 그 문구로 보임 */
  function show(m) {
    current = m;
    $("scrollTipText").textContent = t(TIPS[m].text);
    tip.hidden = !TIPS[m].active;
    if (TIPS[m].active) (TIPS[m].ux ??= tipTracker("scroll_" + (m === "prog" ? "prog" : "random"), tip)).check();
  }
  return { show };
})();

// 출제 설정 공유 링크(?preset=…, 2026-11-10): [🔗 출제 설정 링크 복사](2026-12-11부터 모든 사람에게), 링크로 들어오면 바꿀지 묻기 (common/share-settings.js).
// 무작위 코드 모드의 출제 설정만 담음 — 코드 종류, 특정 베이스, 텐션, 기호 표기, 복잡한 음 표현, 분수코드, 한 코드당 마디수.
// 링크는 랜덤 코드 탭의 완전 랜덤으로 열림(modeFromUrl). 템포는 담지 않음(출제 설정이 아니라서). 이 페이지 설정은 계정에 올리지 않아서 consume()은 쓰지 않음
initPresetLink({
  spec: { route: ROUTES.improv, types: Engine.TYPES.map(x => x.id), flags: ["B", "C", "D", "E", "S", "H", "L"] },
  S: presetSource,
  defaults: () => presetSource(DEFAULTS),
  apply(p) {
    if (mode !== "random") TABS.random.click();   // 8마디 모드를 보고 있었으면 랜덤 코드 탭으로
    applyPreset(p); setGen("random");
  },
  hasPrior: () => HAD_SAVED,   // 이 페이지 설정은 이 기기에만 저장(계정에 안 올림)
});
// 개연성 있게·8마디 초견 링크 (2026-11-16): 형식이 달라 따로(common/preset.js) — 주소에 ?mode도 담아 그 화면으로 열림.
// 개연성 있게는 옛 링크와 같게 ?mode=harmony를 그대로 씀(modeFromUrl이 랜덤 코드 탭 + 개연성 있게로)
const IMPROV_SPEC = { route: ROUTES.improv, types: [], flags: [] };
initPresetLink({
  spec: { ...IMPROV_SPEC, query: "mode=harmony" },
  codec: { param: "hpreset", encode: encodeHarmony, decode: decodeHarmony, same: sameHarmony },
  btnId: "presetBtnH",
  S: presetSource,
  defaults: () => presetSource(DEFAULTS),
  apply(p) { if (mode !== "random") TABS.random.click(); applyPreset(p); setGen("harmony"); },
  hasPrior: () => HAD_SAVED,
});
initPresetLink({
  spec: { ...IMPROV_SPEC, query: "mode=prog" },
  codec: { param: "ppreset", encode: encodeProg, decode: decodeProg, same: sameProg },
  btnId: "presetBtnP",
  S: ProgS,
  defaults: () => PROG_DEFAULTS,
  apply(p) { if (mode !== "prog") TABS.prog.click(); applyProgPreset(p); if (!metro.running) newProgression(); },   // 받은 설정으로 바로 새 악보
  hasPrior: () => PROG_SAVED,
});

onLangChange(() => { renderPlay(); renderMidi(); syncSettingsUI(); syncProgUI(); scrollTip.show(mode); if (metro.running) Random.render(); });
{ const m = modeFromUrl(); showMode(m); setModeInUrl(m); }   // /trainer/chord-improv/ → ?mode=random
renderPlay();
