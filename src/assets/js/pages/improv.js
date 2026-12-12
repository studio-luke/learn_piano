// ===== 랜덤 코드 생성 (trainer/random-chord/index.html) — 시작점 =====
// 메트로놈에 맞춰 나오는 코드를 보고 바로 연주하는 연습. 이전·현재·다음 코드, 한 코드당 ½·1·2마디.
// 출제 설정 "코드 진행" [완전 랜덤 | 개연성 있게(키·기능 문법)] — 2026-12-12 화성 진행 연습 탭을 합침.
// 8마디 코드진행은 2026-12-12에 다른 페이지로 나눔(pages/chord-progression.js), 주소도 trainer/chord-improv/ → trainer/random-chord/.
// 각 부분을 만들고 서로 연결해요:
//   improv/player.js     메트로놈·템포·시작 버튼·88건반·MIDI (8마디 페이지와 같이 씀)
//   improv/random.js     코드 넘기기      improv/settings.js  출제 설정
// 규칙은 chordoven-spec.md "코드 초견".
import { startPage } from "../common/layout.js";
import { t, onLangChange } from "../i18n/index.js";
import { $, toast } from "../common/dom.js";
import { trackStart, trackSettings } from "../common/track.js";
import { initPlayer, IS_PC } from "../improv/player.js";
import { initSettings, syncSettingsUI, presetSource, applyPreset, HAD_SAVED, setGen, DEFAULTS, S } from "../improv/settings.js";
import { initPresetLink } from "../common/share-settings.js";
import { Engine } from "../core/engine.js";
import { ROUTES } from "../common/sitemap.js";
import * as Random from "../improv/random.js";
import { encodeHarmony, decodeHarmony, sameHarmony } from "../common/preset.js";

startPage({ title: "navImprov" });

// 주소로 코드 진행 고르기 (2026-12-12): 개연성 있게 공유 링크(?mode=harmony&hpreset)·옛 화성 진행 연습 주소(?mode=harmony)는 개연성 있게,
// 완전 랜덤 공유 링크(?preset)는 완전 랜덤 — 코드 진행은 저장된 설정이라, 링크 설정이 지금과 같아 링크가 아무것도 안 할 때도 맞는 쪽이 보이게.
// 탭이 없어져서 ?mode는 주소창에서 지움(마이페이지 [← 연습으로]가 다시 ?mode=harmony로 열어 고른 쪽을 바꾸지 않게)
{
  const q = new URLSearchParams(location.search);
  if (q.get("mode") === "harmony" || q.has("hpreset")) setGen("harmony");
  else if (q.has("preset")) setGen("random");
  if (q.has("mode")) {
    const u = new URL(location.href);
    u.searchParams.delete("mode");
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  }
}

// ---------- 출제 설정 변경 기록 (2026-12-11, common/track.js) ----------
// 문제가 없는 페이지라 재생을 시작할 때 지난 재생과 비교하고, 재생 중에 바꾸면 마지막으로 만진 뒤 5초 지나 한 번에 보냄
// (옵션을 연달아 여러 개 바꾸는 동안 이벤트가 여러 개 나가지 않게). 바뀐 게 없으면 trackSettings가 보내지 않음.
// 기록 이름 improv_random. 코드 진행 [완전 랜덤 | 개연성 있게]은 gen 변경으로 남음 (2026-12-11~12에는 화성 진행 연습 탭이 improv_harmony였음)
const settingsNow = () => trackSettings("improv_random", S);

const P = initPlayer({
  onBeat: info => P.renderDots(Random.beat(info)),
  beats: () => 4,
  beforeStart() {
    // 코드 진행을 아직 안 골랐으면(처음 방문) 고르라고 알리고 출제 설정 제목이 화면 위쪽에 오게 (2026-12-12)
    if (!S.gen) { toast(t("improvGenFirst")); document.querySelector("#sheetRandom h2").scrollIntoView({ behavior: "smooth", block: "start" }); return false; }
    // 첫 코드를 뽑을 수 없는 설정이면(코드 종류·베이스 0개) 시작하지 않고 이유를 알림
    const err = Random.start(); if (err) { toast(t(err)); return false; }
    trackStart();   // 이 페이지는 비회원 제한(guestGate)을 거치지 않으므로 첫 재생을 연습 시작으로 셈
    settingsNow();
  },
  onStop: () => Random.stop(),
  playText: () => "improvStart",
  dots: () => 4,
  // "아래로 내리면 등장할 코드를 고를 수 있어요" (기록 이름 scroll_random은 나누기 전과 같게)
  // 처음 방문의 모바일은 출제 설정으로 직접 내려 주므로(아래) 알약은 띄우지 않음 — 다음 방문부터는 그대로
  tip: { key: "improvScrollTip", sheet: "sheetRandom", text: "improvScrollTip", name: "scroll_random", off: !S.gen && !IS_PC },
});

let settingsWait = 0;
for (const ev of ["click", "input"]) $("sheetRandom").addEventListener(ev, () => {
  if (!P.metro.running) return;
  clearTimeout(settingsWait);
  settingsWait = setTimeout(settingsNow, 5000);
});

initSettings();
// 처음 방문(코드 진행을 한 번도 안 고름)의 모바일: 출제 설정이 카드 아래에 있어서 "출제 설정" 제목이 화면 위쪽에 오게 내려 줌 (2026-12-12).
// (그때는 "아래에 출제 설정이 있어요" 알약을 띄우지 않음 — 위 tip.off)
if (!S.gen && !IS_PC) {
  // 페이지가 다 열린 뒤에 — 그 전이면 글꼴·그림이 늦게 들어와 자리가 밀리거나 브라우저의 스크롤 위치 복원에 덮임
  const go = () => setTimeout(() => document.querySelector("#sheetRandom h2").scrollIntoView({ behavior: "smooth", block: "start" }), 300);
  if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
}

// 출제 설정 공유 링크(?preset=…, 2026-11-10): [🔗 출제 설정 링크 복사](2026-12-11부터 모든 사람에게), 링크로 들어오면 바꿀지 묻기 (common/share-settings.js).
// 완전 랜덤의 출제 설정만 담음 — 코드 종류, 특정 베이스, 텐션, 기호 표기, 복잡한 음 표현, 분수코드, 한 코드당 마디수.
// 템포는 담지 않음(출제 설정이 아니라서). 이 페이지 설정은 계정에 올리지 않아서 consume()은 쓰지 않음
initPresetLink({
  spec: { route: ROUTES.improv, types: Engine.TYPES.map(x => x.id), flags: ["B", "C", "D", "E", "S", "H", "L"] },
  S: presetSource,
  defaults: () => presetSource(DEFAULTS),
  apply(p) { applyPreset(p); setGen("random"); },
  hasPrior: () => HAD_SAVED,   // 이 페이지 설정은 이 기기에만 저장(계정에 안 올림)
});
// 개연성 있게 링크 (2026-11-16): 형식이 달라 따로(common/preset.js). 옛 링크와 같게 ?mode=harmony를 붙임(위에서 개연성 있게로)
initPresetLink({
  spec: { route: ROUTES.improv, types: [], flags: [], query: "mode=harmony" },
  codec: { param: "hpreset", encode: encodeHarmony, decode: decodeHarmony, same: sameHarmony },
  btnId: "presetBtnH",
  S: presetSource,
  defaults: () => presetSource(DEFAULTS),
  apply(p) { applyPreset(p); setGen("harmony"); },
  hasPrior: () => HAD_SAVED,
});

onLangChange(() => { syncSettingsUI(); if (P.metro.running) Random.render(); });
P.renderPlay();
