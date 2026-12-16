// ===== 이용 통계 이벤트 보내기 (2026-12-11) =====
// Umami·PostHog 두 도구에 같은 이벤트를 보냄 (스크립트는 tools/build.js ANALYTICS가 모든 페이지 </head> 앞에 넣음).
// 이벤트 목록·보내는 때는 spec "이용 통계". 회원의 연습 내용은 DB(practice_log)에 이미 있으니 보내지 않고,
// DB에 없는 것만 보냄 — 비회원의 연습 시작 → 가입까지의 흐름, 기능 사용(feature_use).
// 화면 사용 기록(설정 변경·안내 반응·버튼까지 걸린 시간, 2026-12-11)은 PostHog에만 — 양이 많아 Umami 무료 한도(월 10만)를 아끼려고.
// 화면 크기·가로/세로·기기 종류는 PostHog가 모든 이벤트에 저절로 붙임($viewport_width 등) → 따로 보내지 않음.
// 스크립트가 없을 때(로컬 서버·광고 차단·불러오기 실패)도 연습은 그대로 되게 오류를 삼킴.
import { Account } from "../account/account.js";

/** 이벤트 하나 보내기. data는 짧은 속성 몇 개만 (Umami는 속성 하나도 이벤트 1개로 셈) */
export function track(name, data) {
  // 페이지 로딩 중이면 끝난 뒤 보냄 — Umami 스크립트(defer)가 아직 없거나, PostHog init(load 때, build.js)이 아직 안 돼
  // capture가 없을 수 있어서. load 처리는 등록 순서대로라 <head>의 PostHog init이 먼저 돎
  if (document.readyState !== "complete") return addEventListener("load", () => track(name, data), { once: true });
  try { window.umami?.track(name, data); } catch {}
  trackUX(name, data);
}

/** PostHog에만 보내기 (화면 사용 기록). opts는 capture 옵션 — 페이지를 떠날 때는 { transport: "sendBeacon" } */
function trackUX(name, data, opts) {
  if (document.readyState !== "complete") return addEventListener("load", () => trackUX(name, data, opts), { once: true });
  try { window.posthog?.capture?.(name, data, opts); } catch {}
}

/** 운영용 실패 기록 (2026-12-16): DB 쓰기가 실패하면 PostHog에만. fn = DB 함수 이름, code = 오류 코드, offline = 인터넷이 끊겼는지 */
export function trackFail(fn, error) {
  trackUX("record_fail", { fn, code: String(error?.code || error?.status || ""), offline: !navigator.onLine });
}

let started = false;
/** 연습 시작: 페이지를 연 뒤 첫 문제(코드 초견은 첫 재생) 때 한 번만. 어느 연습인지는 이벤트에 같이 남는 페이지 주소로 앎 */
export function trackStart() {
  if (started) return;
  started = true;
  track("practice_start", { member: !!Account.user });
}

const used = new Set();
/** 기능 사용: timer · midi · review · share · stats — 페이지마다 기능별로 한 번만 */
export function trackFeature(name) {
  if (used.has(name)) return;
  used.add(name);
  track("feature_use", { name });
}

// ---------- 출제 설정 변경 (2026-12-11) ----------
// 설정은 다음 문제부터 적용되므로(practice/apply-next.js), 문제를 낼 때 지난 문제의 설정과 비교해 바뀐 옵션 이름을 한 번에 보냄
// → 옵션을 여러 번 만지작거려도 이벤트는 문제 하나에 하나. 페이지의 첫 문제에는 설정 전체(practice_settings)를 보냄.
// 코드 초견은 문제가 없어서 재생을 시작할 때와, 재생 중에 바꾸면 5초 뒤(pages/improv.js)에 부름.
const lastSettings = {};   // 갈래(scope)별 지난 설정 — 청음 단계처럼 설정 묶음이 여러 개인 페이지가 있어서
const NOT_SETTING = new Set(["kbdTouched"]);   // 설정 객체에 들어 있지만 사용자가 고른 옵션이 아닌 값

/** 설정을 한 단계 펼침: { types: { M7: true } } → { "types.M7": true } (배열은 그대로 — 바뀌면 이름 하나로) */
function flat(S) {
  const o = {};
  for (const [k, v] of Object.entries(S)) {
    if (NOT_SETTING.has(k)) continue;
    if (v && typeof v === "object" && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) o[k + "." + k2] = JSON.stringify(v2);
    else o[k] = JSON.stringify(v);
  }
  return o;
}

/** 바뀐 옵션 이름 목록 */
export function changedKeys(before, after) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => before[k] !== after[k]);
}

/** 이 갈래의 지금 설정을 기록. scope: 페이지·단계 이름(예: "play", "ear_chord2") */
export function trackSettings(scope, S) {
  const now = flat(S), before = lastSettings[scope];
  lastSettings[scope] = now;
  if (!before) return trackUX("practice_settings", { scope, ...JSON.parse(JSON.stringify(S)) });
  const keys = changedKeys(before, now);
  if (keys.length) trackUX("setting_change", { scope, keys });
}

// ---------- 문제 화면 버튼까지 걸린 시간 (2026-12-11) ----------
// 문제마다 보내면 양이 많아서, 브라우저에 모아 두었다가 페이지가 가려질 때(탭 닫기·다른 앱으로) practice_summary 하나로 보냄.
// 시간은 "문제가 뜬 때부터" — 첫 입력까지, 버튼마다(id 있는 버튼) 그 문제에서 처음 누를 때까지.
// 첫 입력 = 연습 카드(.desk · 청음 .ear-card) 안을 누르거나, 출제 설정·머리글·창 밖에서 친 키(컴퓨터 키보드 건반은 페이지 어디서나 들어와서).
// 출제 설정·언어 바꾸기는 답을 입력한 게 아니라서 뺌 (2026-12-11). 폰에서 카드를 짚고 스크롤을 시작하는 것은 구별하지 못함
// 타이머와 상관없이 잼. 키보드 단축키(Enter·G·N 등)는 버튼 클릭이 아니라서 버튼 시간에 안 들어가고 첫 입력에만 들어감.
const ux = { n: 0, t0: 0, first: false, pressed: new Set(), firstMs: [], btn: {} };

/** 새 문제를 냈을 때 (문제를 내는 곳마다 부름) — S를 주면 설정 변경 기록도 같이 */
export function uxQuestion(scope, S) {
  if (S) trackSettings(scope, S);   // S가 null이면 설정은 기록하지 않음 (청음 다시 풀기)
  ux.n++; ux.t0 = performance.now(); ux.first = false; ux.pressed.clear();
}
const since = () => Math.round(performance.now() - ux.t0);
function firstInput() { if (ux.t0 && !ux.first) { ux.first = true; ux.firstMs.push(since()); } }
const ANSWER_AREA = ".desk, .ear-card", NOT_ANSWER = ".sheet, header, dialog";
const BROWSER = typeof window !== "undefined";   // node 테스트(tests/ear.test.js 등)가 청음 파일을 불러올 때는 듣지 않음
if (BROWSER) addEventListener("pointerdown", e => { if (e.target.closest?.(ANSWER_AREA)) firstInput(); }, true);
if (BROWSER) addEventListener("keydown", e => { if (!e.repeat && !e.target.closest?.(NOT_ANSWER)) firstInput(); }, true);
if (BROWSER) addEventListener("click", e => {
  const b = e.target.closest?.("button[id]");
  if (!b || !ux.t0) return;
  const r = ux.btn[b.id] ??= { n: 0, ms: [] };
  r.n++;
  if (!ux.pressed.has(b.id)) { ux.pressed.add(b.id); r.ms.push(since()); }
}, true);

/** 중앙값. 값이 없으면 null */
export function median(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

// 가려질 때마다 그때까지 모은 것을 보내고 비움 (다시 돌아오면 새로 모음). pagehide보다 visibilitychange가 폰에서 믿을 만함
if (BROWSER) addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden" || !ux.n) return;
  const buttons = {};
  for (const [id, r] of Object.entries(ux.btn)) buttons[id] = { n: r.n, ms: median(r.ms) };
  trackUX("practice_summary", { questions: ux.n, first_ms: median(ux.firstMs), buttons }, { transport: "sendBeacon" });
  Object.assign(ux, { n: 0, firstMs: [], btn: {} });
});

// ---------- 안내(폰 가로·스크롤 알약)에 어떻게 반응하나 (2026-12-11) ----------
// 안내가 화면에 실제로 보일 때만 tip_shown (넓은 화면은 CSS가 숨겨서 안 보냄), 그 안내의 결과는 한 번만 tip_result.
// action: "close"(×) · "go"(알약을 눌러 이동) · "scroll"(직접 내려서 봄) · "rotate"(폰을 가로로 돌림). 결과가 없으면 = 무시
/** @returns { check() 지금 보이면 tip_shown, done(action) 결과 보내기 } */
export function tipTracker(tip, el) {
  let state = 0;   // 0 아직 안 보임 · 1 보임 · 2 결과 보냄
  const check = () => { if (state === 0 && !el.hidden && el.getClientRects().length) { state = 1; trackUX("tip_shown", { tip }); } };
  const done = action => { if (state === 1) { state = 2; trackUX("tip_result", { tip, action }); } };
  check();
  return { check, done };
}
