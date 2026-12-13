// ===== 랜덤 코드 생성 · 8마디 코드 진행 만들기 — 두 페이지가 같이 쓰는 연주 틀 =====
// 2026-12-12 8마디를 다른 페이지로 나누면서 pages/improv.js에서 옮김. 두 페이지 모두 이 순서로:
//   const P = initPlayer({ ... });  → 메트로놈·[▶ 시작] 버튼·템포·Space·화면 꺼짐 방지·88건반·MIDI·박 점·폰 세로 알약
// 페이지마다 다른 것(박마다 화면을 어떻게 바꿀지, 시작 전에 확인할 것, 시작 버튼 글자)은 opts로 받음.
//
// 기기에 저장하는 값 (계정에는 올리지 않음, 두 페이지 공통):
//   chordoven.improvBpm        템포
//   chordoven.improvMidiSound  MIDI 건반 입력 시 소리 재생 ("off"면 끔, 처음엔 켜짐)
import { isOpen as authOpen } from "../account/auth-dialog.js";
import { t, onLangChange } from "../i18n/index.js";
import { $, toast } from "../common/dom.js";
import { store } from "../common/storage.js";
import { Sound } from "../practice/audio.js";
import { Midi } from "../input/midi.js";
import { tipTracker } from "../common/track.js";
import { createMetronome, clampBpm, BPM_MIN, BPM_MAX } from "./metronome.js";
import { initKeys, press } from "./keys.js";

/** 컴퓨터인지 (마우스처럼 정확히 가리키고 올릴 수 있는 기기) — 랜덤 코드 연습 practice/settings.js IS_PC와 같은 기준 */
export const IS_PC = !!(window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches);

/**
 * 연주 틀 만들기 (페이지마다 한 번).
 * @param opts.onBeat(info, P)  박마다 (카운트인 포함 — metronome.js의 info)
 * @param opts.beats()          한 마디 박 수 (메트로놈을 켤 때)
 * @param opts.beforeStart()    켜기 직전. false를 돌려주면 켜지 않음 (출제할 수 없는 설정 등)
 * @param opts.onStop()         멈췄을 때 화면 정리
 * @param opts.playText()       멈춰 있을 때 시작 버튼 글자 키 (예: "improvStart")
 * @param opts.dots()           멈춰 있을 때 박 점 개수
 * @param opts.tip              폰 세로 알약 { key: 저장 이름, sheet: 출제 설정 id, text: 문구 키, name: 기록 이름, off: 이번에는 띄우지 않음(본 것으로 침) }
 * @param opts.space()          Space를 눌렀을 때 할 일 (선택 — 없으면 시작/중지. 8마디는 [들어보기], 2026-12-12)
 * @param opts.onBpm(bpm)       템포를 바꿨을 때 (선택 — 8마디 [들어보기]도 연주 중에 바로 따라가게)
 * @returns { metro, renderPlay, renderDots, togglePlay, bpm() }
 */
export function initPlayer(opts) {
  document.body.classList.toggle("is-mobile", !IS_PC);   // 모바일에서만 다른 모양 (improv.css .is-mobile)
  let bpm = clampBpm(store.get("improvBpm") ?? undefined);
  let midiSound = store.get("improvMidiSound") !== "off";

  // ---------- 박 점 ----------
  /** d = { count: 점 개수, on: 켤 점, accent: 마디 첫 박인 점들 } — null이면 멈춘 상태(opts.dots()개, 모두 꺼짐) */
  function renderDots(d) {
    const box = $("beatDots");
    const count = d ? d.count : opts.dots();
    if (box.children.length !== count) box.innerHTML = "<i></i>".repeat(count);
    [...box.children].forEach((el, i) => {
      el.classList.toggle("on", !!d && i === d.on);
      el.classList.toggle("accent", !!d && d.accent.includes(i));
    });
  }

  // ---------- 메트로놈·카운트인 ----------
  // 시작하면 한 마디 카운트인(클릭 4번 동안 "3, 2, 1, GO"), 그다음부터 박마다 페이지가 화면을 바꿈 (2026-11-10)
  const metro = createMetronome({
    getContext: Sound.context,
    onBeat: info => opts.onBeat(info, P),
    onStop: () => renderPlay(),
    // 소리 장치를 쓸 수 없음(영상통화 중 등) → 클릭 소리 없이 그대로 진행하고 안내만 (2026-11-10, 이유는 metronome.js)
    onSilent: () => toast(t("improvSilent"), 6000),
  });

  /** 시작/중지 버튼 글자와 상태 + 멈췄으면 화면을 처음 상태로 */
  function renderPlay() {
    const on = metro.running;
    $("btnPlay").setAttribute("aria-pressed", String(on));
    $("btnPlayText").textContent = t(on ? "improvStop" : opts.playText());
    if (!on) { opts.onStop(); renderDots(null); }
    keepAwake(on);
  }

  /** 시작/중지 바꾸기 — [▶ 시작 / ■ 중지] 버튼과 Space 키 */
  function togglePlay() {
    if (metro.running) { metro.stop(); return; }
    if (opts.beforeStart() === false) return;
    metro.start({ bpm, beats: opts.beats(), countIn: true });   // 소리를 낼 수 없어도 소리 없이 진행 (onSilent)
    renderPlay();
  }
  $("btnPlay").onclick = togglePlay;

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
    if (!e.repeat && !$("btnPlay").hidden) (opts.space || togglePlay)();    // 누르고 있어도 한 번만 (버튼이 숨겨진 첫 화면에서는 아무것도 안 함)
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
    opts.onBpm?.(bpm);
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
    // 88건반 카드(#keysCard)는 CSS가 컴퓨터에서만 보여줌 (improv.css .im-keys, 2026-12-13)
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

  // ---------- 폰 세로 첫 방문: 출제 설정이 아래에 있다고 알려주는 알약 (2026-11-10) ----------
  // "가로로 돌리면…" 안내 위에 겹쳐 뜸. 코드 추론하기(pages/naming.js)와 같은 방식이고, 페이지마다 따로 기억(opts.tip.key).
  // 출제 설정 제목이 화면 위쪽 40% 안에 한 번 들어오거나(= 아래로 내려서 봄) 알약을 누르면 다시 안 나옴.
  // 다른 두 페이지는 "위쪽 65%"인데, 이 페이지는 연습 카드가 짧아서 출제 설정 제목이 처음부터 화면 아래쪽에 보임 → 65%면 알약이 뜨자마자 사라졌음.
  // 알약은 CSS가 폰 세로에서만 보여 줌
  const tipEl = $("scrollTip"), tip = opts.tip;
  if (tip.off) store.set(tip.key, "seen");   // 출제 설정으로 직접 내려 준 방문 — 본 것으로 침
  let tipOn = !tip.off && "IntersectionObserver" in window && store.get(tip.key) !== "seen", seen = null, ux = null;
  const tipDone = (action = "scroll") => {
    ux?.done(action);   // 안내 반응 기록 (common/track.js)
    tipOn = false; store.set(tip.key, "seen"); tipEl.hidden = true;
    if (seen) seen.disconnect();
  };
  if (tipOn) {
    seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) tipDone(); }, { rootMargin: "0px 0px -60% 0px" });
    seen.observe(document.querySelector("#" + tip.sheet + " h2"));
  }
  $("scrollTipGo").onclick = () => { tipDone("go"); $(tip.sheet).scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("scrollTipX").onclick = () => tipDone("close");   // ×: 스크롤하지 않고 닫기 (다시 안 나옴)
  const showTip = () => {
    $("scrollTipText").textContent = t(tip.text);
    tipEl.hidden = !tipOn;
    if (tipOn) (ux ??= tipTracker(tip.name, tipEl)).check();
  };
  showTip();

  onLangChange(() => { renderPlay(); renderMidi(); showTip(); });
  const P = { metro, renderPlay, renderDots, togglePlay, bpm: () => bpm };
  return P;
}
