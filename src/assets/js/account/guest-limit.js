// ===== 비회원 하루 문제 수 제한 (2026-12-06) =====
// 로그인하지 않은 사람은 모든 연습을 합쳐 하루 GUEST_DAILY문제까지. GUEST_NOTICE문제째에 미리 알리고,
// 다 풀면 다음 문제를 내는 대신 가입 안내 창을 띄움. 코드 초견은 세지 않음(메트로놈에 맞춰 코드가 계속 넘어가는 방식이라).
// 각 연습은 새 문제를 내기 직전에 guestGate()를 부르고, false면 문제를 내지 않음.
// 세는 곳은 이 기기의 브라우저 저장소뿐이라 시크릿 창·다른 브라우저로는 다시 셀 수 있음 — 가입을 권하는 장치이지
// 보안 장치가 아님 (서버로 막으려면 IP 등으로 세는 서버 기능이 필요). 회원 기능이 꺼져 있으면(config.js 비어 있음) 제한 없음.
import { Account } from "./account.js";
import { open as openAuth } from "./auth-dialog.js";
import { t } from "../i18n/index.js";
import { $, esc } from "../common/dom.js";
import { store } from "../common/storage.js";
import { GUEST_DAILY, GUEST_NOTICE, countToday, guestStep } from "./helpers.js";

const KEY = "guestCount";   // localStorage chordoven.guestCount = { day: "YYYY-MM-DD"(이 기기 날짜), n: 오늘 낸 문제 수 }

const today = () => new Date().toLocaleDateString("sv");   // 이 기기 시간대의 YYYY-MM-DD
const readN = () => countToday(store.getJSON(KEY), today());
const writeN = n => store.setJSON(KEY, { day: today(), n });
const isGuest = () => Account.configured && !Account.user;

// 페이지를 열자마자 나오는 첫 문제는 로그인 상태를 확인하기 전일 수 있음 → 일단 내고, 확인이 끝났을 때
// 비회원이면 그때 셈. 이미 다 풀었으면 그때 안내 창 (shortcut: 새로고침마다 첫 문제 하나는 보임 — 막아야 하면 페이지 쪽에서 확인 뒤에 출제)
let pending = 0;
Account.on("change", () => {
  if (!Account.ready || !pending) return;
  const p = pending; pending = 0;
  if (Account.user) return;
  const n = readN();
  if (n >= GUEST_DAILY) return showBlock();
  writeN(Math.min(GUEST_DAILY, n + p));
});

/**
 * 새 문제를 내기 직전에 부름. 회원이면 그냥 true.
 * 비회원은 하나 세고 true, 오늘 몫을 다 썼으면 가입 안내 창을 띄우고 false (문제를 내지 말 것).
 */
export function guestGate() {
  if (!Account.configured) return true;
  if (!Account.ready) { pending++; return true; }
  if (!isGuest()) return true;
  const s = guestStep(readN());
  if (!s.allow) { showBlock(); return false; }
  writeN(s.n);
  if (s.notice) showNotice();
  return true;
}

// ---------- 안내 창 (모양은 base.css dialog.mini-dlg + account.css .guest-*) ----------
function dialog() {
  let d = $("guestDlg");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "guestDlg"; d.className = "mini-dlg guest-dlg";
    document.body.appendChild(d);
  }
  return d;
}
const BENEFITS = ["guestBenefitUnlimited", "guestBenefitStats", "guestBenefitReview", "guestBenefitSync"];
const benefitList = () => `<ul class="guest-benefits">${BENEFITS.map(k => `<li>${esc(t(k))}</li>`).join("")}</ul>`;

// GUEST_NOTICE문제째: 하루 GUEST_DAILY문제까지라는 안내 + [계속하기]
function showNotice() {
  const d = dialog();
  d.innerHTML = `<h2 class="guest-title">${esc(t("guestNoticeTitle", { n: GUEST_DAILY }))}</h2>
    <p>${esc(t("guestNoticeText", { n: GUEST_DAILY, left: GUEST_DAILY - GUEST_NOTICE }))}</p>${benefitList()}
    <div class="mini-dlg-btns"><button type="button" class="btn" data-join>${esc(t("guestJoin"))}</button><button type="button" class="btn primary" data-close>${esc(t("guestContinue"))}</button></div>`;
  wire(d);
}

// 오늘 몫을 다 씀: 가입 안내 + [무료 회원가입] [로그인]. 닫아도 다음 문제를 내려 하면 다시 나옴
function showBlock() {
  const d = dialog();
  d.innerHTML = `<form method="dialog" class="guest-close"><button class="icon-btn" aria-label="${esc(t("close"))}">✕</button></form>
    <h2 class="guest-title">${esc(t("guestBlockTitle", { n: GUEST_DAILY }))}</h2>
    <p>${esc(t("guestBlockText"))}</p>${benefitList()}
    <div class="mini-dlg-btns"><button type="button" class="btn" data-login>${esc(t("guestLogin"))}</button><button type="button" class="btn primary" data-join>${esc(t("guestJoin"))}</button></div>`;
  wire(d);
}

function wire(d) {
  const go = v => () => { d.close(); openAuth(v); };
  const join = d.querySelector("[data-join]"), login = d.querySelector("[data-login]"), close = d.querySelector("[data-close]");
  if (join) join.onclick = go("join");
  if (login) login.onclick = go("login");
  if (close) close.onclick = () => d.close();
  if (!d.open) d.showModal();
}
