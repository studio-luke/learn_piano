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
import { track, trackStart } from "../common/track.js";

const KEY = "guestCount";   // localStorage chordoven.guestCount = { day: "YYYY-MM-DD"(이 기기 날짜), n: 오늘 낸 문제 수 }

const today = () => new Date().toLocaleDateString("sv");   // 이 기기 시간대의 YYYY-MM-DD
const readN = () => countToday(store.getJSON(KEY), today());
const writeN = n => store.setJSON(KEY, { day: today(), n });
const isGuest = () => Account.configured && !Account.user;

// 머리글: 비회원이면 [정답/시도] 대신 [비회원 n/20] (2026-12-11). 로그인 확인 전에는 지금 모양 그대로(회원 모양)
// — 머리글은 layout.js startPage가 그리고, 이 파일은 연습 조각이 불러오므로 로그인 상태가 바뀔 때·문제를 셀 때 다시 그림
function renderStat() {
  const box = $("stGuestBox"); if (!box) return;
  const g = Account.ready && isGuest();
  box.hidden = !g;
  if ($("stScore")) $("stScore").hidden = g;
  else box.parentElement.hidden = !g;   // 청음: 정답/시도가 없으니 회원에게는 묶음째 숨김(폰에서 빈 줄이 생기지 않게)
  $("stGuest").textContent = readN();
}
Account.on("change", renderStat);

/**
 * 새 문제를 내기 직전에 부름. 회원이면 그냥 true.
 * 비회원은 하나 세고 true, 오늘 몫을 다 썼으면 가입 안내 창을 띄우고 false (문제를 내지 말 것).
 */
export function guestGate() {
  // 로그인 확인이 끝나기 전에 누르면 비회원으로 셈 — 모든 연습이 [▶ 시작]부터라 페이지를 열자마자 부르는 일은 없음
  // (shortcut: 회원이 페이지를 열자마자 누르면 이 기기의 비회원 수가 하나 늘 수 있음, 회원은 이 수를 안 쓰므로 그대로 둠)
  trackStart();   // 모든 연습이 새 문제 직전에 여기를 지나므로 연습 시작도 여기서 셈 (회원·비회원 모두)
  if (!isGuest()) return true;
  const s = guestStep(readN());
  if (!s.allow) { showBlock(); return false; }
  writeN(s.n); renderStat();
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
  track("guest_notice");
  const d = dialog();
  d.innerHTML = `<h2 class="guest-title">${esc(t("guestNoticeTitle", { n: GUEST_DAILY }))}</h2>
    <p>${esc(t("guestNoticeText", { n: GUEST_DAILY, left: GUEST_DAILY - GUEST_NOTICE }))}</p>${benefitList()}
    <div class="mini-dlg-btns"><button type="button" class="btn" data-join>${esc(t("guestJoin"))}</button><button type="button" class="btn primary" data-close>${esc(t("guestContinue"))}</button></div>`;
  wire(d, "notice");
}

// 오늘 몫을 다 씀: 가입 안내 + [무료 회원가입] [로그인]. 닫아도 다음 문제를 내려 하면 다시 나옴
function showBlock() {
  track("guest_block");
  const d = dialog();
  d.innerHTML = `<form method="dialog" class="guest-close"><button class="icon-btn" aria-label="${esc(t("close"))}">✕</button></form>
    <h2 class="guest-title">${esc(t("guestBlockTitle", { n: GUEST_DAILY }))}</h2>
    <p>${esc(t("guestBlockText"))}</p>${benefitList()}
    <div class="mini-dlg-btns"><button type="button" class="btn" data-login>${esc(t("guestLogin"))}</button><button type="button" class="btn primary" data-join>${esc(t("guestJoin"))}</button></div>`;
  wire(d, "block");
}

/** @param from  "notice" | "block" — 어느 창의 가입 버튼인지 (이용 통계 guest_join_click) */
function wire(d, from) {
  const go = v => () => { d.close(); openAuth(v); };
  const join = d.querySelector("[data-join]"), login = d.querySelector("[data-login]"), close = d.querySelector("[data-close]");
  if (join) join.onclick = () => { track("guest_join_click", { from }); go("join")(); };
  if (login) login.onclick = go("login");
  if (close) close.onclick = () => d.close();
  if (!d.open) d.showModal();
}
