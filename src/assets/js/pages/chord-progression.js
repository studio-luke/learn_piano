// ===== 8마디 코드 진행 만들기 (trainer/chord-progression/index.html) — 시작점 =====
// 실용음악 입시형 8마디 코드진행 악보를 만들어 보고, 원하면 메트로놈에 맞춰 연주. 2026-12-12 랜덤 코드 생성 페이지의 8마디 탭을 나눔.
//   - 처음 화면은 악보 자리에 [코드 진행 만들기] 버튼만. 누르면 첫 악보 + 템포·메트로놈·[새 코드진행]·[이미지 복사]·[이미지 저장]
//   - 비회원 하루 문제 수에 들어감: [코드 진행 만들기]·[새 코드진행]을 누를 때마다 1문제 (account/guest-limit.js).
//     공유 링크로 받은 설정으로 다시 그리는 것은 세지 않음
//   - 메트로놈은 박자표의 펄스마다(6/8은 한 마디 2번). 연주 중에 새로 만들거나 고치면: 박 수가 같으면 계속, 바뀌면 멈춤
//   - 악보 위에서 고치기·실행 취소(improv/prog-ui.js, 2026-12-12), [▶ 들어보기](improv/prog-listen.js — 메트로놈과 동시에 켜지 않음).
//     손으로 고친 뒤 [새 코드진행]은 한 번 묻고 만듦
// 각 부분: improv/player.js(메트로놈·템포·88건반·MIDI — 랜덤 코드 생성과 같이 씀), improv/progression.js(진행 만들기),
//          improv/sheet.js(악보 그리기), improv/sheet-image.js(악보 → PNG), improv/prog-settings.js(출제 설정),
//          improv/prog-edit.js·prog-ui.js(고치기), improv/prog-listen.js·prog-voice.js(들어보기). 규칙은 spec "코드 초견".
import { startPage } from "../common/layout.js";
import { t, onLangChange } from "../i18n/index.js";
import { $, toast, firstVisitScroll } from "../common/dom.js";
import { trackSettings } from "../common/track.js";
import { guestGate } from "../account/guest-limit.js";
import { initPlayer } from "../improv/player.js";
import { generateProgression } from "../improv/progression.js";
import { drawSheet, setPerLine } from "../improv/sheet.js";
import { sheetBlob } from "../improv/sheet-image.js";
import { initProgUI } from "../improv/prog-ui.js";
import { initListen } from "../improv/prog-listen.js";
import { initProgSettings, syncProgUI, progOptions, applyProgPreset, S, HAD_SAVED, DEFAULTS } from "../improv/prog-settings.js";
import { initPresetLink } from "../common/share-settings.js";
import { encodeProg, decodeProg, sameProg } from "../common/preset.js";
import { ROUTES } from "../common/sitemap.js";

startPage({ title: "navProgression", guest: true });   // 정답/시도가 없는 연습이라 비회원 n/20만 (청음과 같음)

let prog = null;

const P = initPlayer({
  onBeat(info) {
    const c = $("countIn");
    if (info.countIn) {
      c.hidden = false;
      c.textContent = info.label;
      c.classList.toggle("go", info.label === "GO");
      c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop");   // 숫자가 바뀔 때마다 톡 튀어나옴 (애니메이션 다시 시작)
    } else c.hidden = true;
    P.renderDots({ count: prog.meter.pulses, on: info.beat, accent: [0] });   // 지금은 메트로놈만 — 악보 강조는 나중에
  },
  beats: () => prog.meter.pulses,
  beforeStart() { listen.stop(); },   // 메트로놈과 [들어보기]는 하나씩
  onStop: () => { $("countIn").hidden = true; },
  onBpm: bpm => listen.setBpm(bpm),
  // Space: 무엇이든 울리고 있으면 멈춤, 아니면 [들어보기] (2026-12-12)
  space: () => (P.metro.running ? P.metro.stop() : listen.running ? listen.stop() : listen.start()),   // [들어보기] 중에도 바로 따라감
  playText: () => "improvMetronome",   // 이 페이지의 주인공은 [새 코드진행]이라 시작 버튼은 보통 버튼 "▶ 메트로놈" (2026-12-12 컴퓨터도)
  dots: () => (prog ? prog.meter.pulses : 4),
  // 처음 연 모바일은 출제 설정으로 직접 내려 주고 알약은 띄우지 않음 (2026-12-12, common/dom.js)
  tip: { key: "improvProgScrollTip", sheet: "sheetProg", text: "progScrollTip", name: "scroll_prog", off: firstVisitScroll("prog", "#sheetProg h2") },
});

/**
 * 새 진행 만들기. free = 비회원 수를 세지 않음(공유 링크로 받은 설정으로 다시 그릴 때).
 * 옵션을 바꿔도 지금 악보는 그대로, 여기서만 새로 (기록 이름 improv_prog는 페이지를 나누기 전과 같게)
 */
function newProgression(free = false) {
  if (!free && ui.edited() && !confirm(t("progNewConfirm"))) return;
  if (!free && !guestGate()) return;
  trackSettings("improv_prog", S);
  ui.reset();
  show(generateProgression(progOptions()));
  document.querySelector(".improv").classList.remove("is-empty");   // 첫 화면 → 악보·버튼들 (improv.css)
}
/** 진행을 화면에 (새로 만들기·고치기·실행 취소 모두) — [들어보기]는 멈추고, 메트로놈은 박 수가 바뀔 때만 멈춤 */
function show(p) {
  const before = prog;
  prog = p;
  listen.stop();
  drawSheet(prog);
  if (P.metro.running && before && before.meter.pulses !== prog.meter.pulses) P.metro.stop();
  else if (!P.metro.running) P.renderDots(null);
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
const listen = initListen({ getProg: () => prog, getBpm: () => P.bpm(), onStart: () => P.metro.stop() });
const ui = initProgUI({ get: () => prog, apply: show, listenFrom: (b, i) => listen.start(b, i), copyImg, saveImg });
$("btnMakeProg").onclick = () => newProgression();
$("btnNewProg").onclick = () => newProgression();

// ---------- 이미지 복사·저장 (2026-12-12) ----------
// 지금 보이는 악보 그대로(폰 세로면 2마디 × 4줄) PNG로. 복사는 클립보드에 이미지로 — Safari는 누른 순간에 write를 불러야 해서
// Blob 대신 Promise를 넘김. 클립보드 이미지를 못 쓰는 브라우저·권한 거절(앱 안 브라우저 등)이면 [이미지 저장] 안내
async function copyImg() {
  try {
    if (!window.ClipboardItem || !navigator.clipboard?.write) throw new Error("no clipboard image");
    await navigator.clipboard.write([new ClipboardItem({ "image/png": sheetBlob() })]);
    toast(t("progCopied"));
  } catch { toast(t("progCopyFail")); }
}
async function saveImg() {
  const url = URL.createObjectURL(await sheetBlob());
  const a = document.createElement("a");
  a.href = url; a.download = `chordoven-8bars-${new Date().toLocaleDateString("sv")}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("btnCopyImg").onclick = copyImg;
$("btnSaveImg").onclick = saveImg;

// 출제 설정 공유 링크 (2026-11-16, common/preset.js ?ppreset). 받은 설정으로 바로 새 악보 — 아직 첫 화면이면 설정만 바꿈
initPresetLink({
  spec: { route: ROUTES.progression, types: [], flags: [] },
  codec: { param: "ppreset", encode: encodeProg, decode: decodeProg, same: sameProg },
  btnId: "presetBtnP",
  S,
  defaults: () => DEFAULTS,
  apply(p) { applyProgPreset(p); if (prog && !P.metro.running) newProgression(true); },
  hasPrior: () => HAD_SAVED,
});

onLangChange(() => { syncProgUI(); listen.render(); if (prog) drawSheet(prog); });   // 악보의 버튼 이름(빈 칸·박자표)도 그 언어로
P.renderPlay();
listen.render();
