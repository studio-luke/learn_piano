// ===== 피드백 보내기 (2026-12-13) =====
// 연습 페이지(sitemap.js PRACTICE_ROUTES)마다 맨 아래(바닥글 바로 위)에 [<페이지 제목> 피드백 보내기] 버튼 → 작은 창에서 글을 써서 보냄.
// 회원·비회원 모두 보낼 수 있고, 비회원은 답장 받을 이메일을 골라서 적을 수 있음(회원은 계정 이메일이 함께 보임).
// 함께 저장: 페이지·탭(?mode=)·언어·기기(pc|mobile)·그때의 출제 설정 공유 링크(share-settings.js settingsLinks).
// 저장·길이 검사·하루 상한은 DB submit_feedback, 목록은 관리자의 '접수된 피드백' 페이지(teacher/feedback, pages/feedback-list.js).
// 창을 닫아도 쓰던 글은 남아 있고, 보내면 비움.
import { Account } from "../account/account.js";
import { t, lang, onLangChange } from "../i18n/index.js";
import { $, toast } from "./dom.js";
import { store } from "./storage.js";
import { countToday } from "../account/helpers.js";
import { SITEMAP } from "./sitemap.js";
import { settingsLinks } from "./share-settings.js";

const MAX = 2000;   // 글자 수 상한 — DB submit_feedback의 2000과 같게
// 비회원은 이 기기에서 하루 GUEST_DAY개까지 (회원은 DB가 하루 10개로 막음 — 같은 수). DB는 비회원을 구별 못 해(IP 저장 안 함)
// 모든 비회원 합계 500개만 막으므로, 한 사람이 연달아 보내는 것은 여기서 막음. 브라우저 저장소라 시크릿 창으로는 다시 셀 수 있음
const GUEST_DAY = 10, KEY = "feedbackCount";   // localStorage chordoven.feedbackCount = { day, n }
const today = () => new Date().toLocaleDateString("sv");   // 이 기기 시간대의 YYYY-MM-DD (guest-limit.js와 같게)

const pageKey = route => SITEMAP.flatMap(g => g.items).find(it => it.path === route)?.key;

/** startPage가 연습 페이지에서 부름. 회원 기능이 꺼져 있으면(config.js 비어 있음) 보낼 곳이 없어 버튼을 만들지 않음 */
export function initFeedback(route) {
  const footer = $("siteFooter"), key = pageKey(route);
  if (!footer || !key || !Account.configured) return;
  footer.insertAdjacentHTML("beforebegin", `<div class="fb-row"><button type="button" class="btn fb-btn" id="fbBtn"></button></div>`);
  const btn = $("fbBtn");
  const label = () => { btn.textContent = t("feedbackBtn", { page: t(key) }); };
  label(); onLangChange(label);
  btn.onclick = () => open(route, key);
}

function open(route, key) {
  let d = $("fbDlg");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "fbDlg"; d.className = "mini-dlg guest-dlg fb-dlg";
    d.innerHTML = `<form method="dialog" class="guest-close"><button class="icon-btn" data-x>✕</button></form>
      <h2 class="guest-title" id="fbTitle"></h2>
      <p class="fb-desc" id="fbDesc"></p>
      <textarea class="fb-body" id="fbBody" rows="7" maxlength="${MAX}"></textarea>
      <p class="fb-count" id="fbCount" aria-live="polite"></p>
      <label class="fb-contact" id="fbContactRow"><span id="fbContactLabel"></span><input type="email" id="fbContact" maxlength="254" autocomplete="email"></label>
      <div class="mini-dlg-btns"><button type="button" class="btn" id="fbCancel"></button><button type="button" class="btn primary" id="fbSend"></button></div>`;
    document.body.appendChild(d);
    // 창 안의 키는 페이지 단축키(청음의 Space 다시 듣기 등)로 넘기지 않음 — 창 밖 document에서 받는 단축키가 있어서
    d.addEventListener("keydown", e => e.stopPropagation());
    $("fbBody").addEventListener("input", count);
    $("fbCancel").onclick = () => d.close();
    $("fbSend").onclick = () => send(d);
  }
  d.dataset.route = route;
  // 문구는 열 때마다 (언어를 바꿨을 수 있어서)
  $("fbTitle").textContent = t("feedbackBtn", { page: t(key) });
  $("fbDesc").textContent = t("feedbackDesc");
  d.querySelector("[data-x]").setAttribute("aria-label", t("close"));
  $("fbContactLabel").textContent = t("feedbackContact");
  $("fbContact").placeholder = t("feedbackContactPh");
  $("fbContactRow").hidden = !!Account.user;   // 회원은 계정 이메일로 답장
  $("fbCancel").textContent = t("cancel");
  $("fbSend").textContent = t("feedbackSend");
  count();
  if (!d.open) d.showModal();
  $("fbBody").focus();
}

// 입력칸 아래 "N/2000" (2026-12-13)
const count = () => { $("fbCount").textContent = `${$("fbBody").value.length}/${MAX}`; };

async function send(d) {
  const body = $("fbBody").value.trim(), contact = $("fbContact");
  if (!body) { toast(t("feedbackEmpty")); $("fbBody").focus(); return; }
  const sent = countToday(store.getJSON(KEY), today());
  if (!Account.user && sent >= GUEST_DAY) { toast(t("feedbackLimit")); return; }
  if (!Account.user && contact.value.trim() && !contact.checkValidity()) { toast(t("feedbackBadMail")); contact.focus(); return; }
  const btn = $("fbSend");
  btn.disabled = true;
  const { error } = await Account.sendFeedback({
    body, page: d.dataset.route,
    mode: new URLSearchParams(location.search).get("mode"),
    contact: Account.user ? null : contact.value.trim() || null,
    lang: lang(),
    device: matchMedia("(hover: hover) and (pointer: fine)").matches ? "pc" : "mobile",
    settings: settingsLinks.map(f => f()).join(" ") || null,
  });
  btn.disabled = false;
  if (error) { console.warn("feedback", error); toast(t(/daily limit/.test(error.message || "") ? "feedbackLimit" : "feedbackFail")); return; }
  if (!Account.user) store.setJSON(KEY, { day: today(), n: sent + 1 });
  $("fbBody").value = ""; contact.value = ""; count();
  d.close();
  toast(t("feedbackThanks"));
}
