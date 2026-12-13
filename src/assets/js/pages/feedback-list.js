// ===== 접수된 피드백 (teacher/feedback.html, 2026-12-13) =====
// 관리자만. 연습 페이지의 [피드백 보내기](common/feedback.js)로 들어온 글을 최근 것부터 한 장씩 보여 줌 — 모양은 따로 꾸미지 않음.
// 한 장: 연락처(회원은 계정 이메일, 비회원은 적은 이메일 — 없으면 "연락처 없음")·닉네임 / 날짜·페이지·탭·기기·언어 / 내용 / 그때의 출제 설정 링크.
// 데이터: DB 함수 feedback_list() (관리자가 아니면 빈 목록, 최근 500개)
import { startPage } from "../common/layout.js";
import { Account } from "../account/account.js";
import { t, onLangChange } from "../i18n/index.js";
import { $, esc } from "../common/dom.js";
import { SITEMAP } from "../common/sitemap.js";
import { gateHTML, wireGate, leaveOnSignOut } from "../stats/gate.js";

startPage({ title: "menuFeedback" });   // 머리글 종류는 HTML data-header="back"

const body = $("statsBody");
let list = null, failed = false, loading = false;

async function load() {
  loading = true;
  const res = await Account.feedbackList();
  loading = false;
  if (res.error) failed = true; else list = res.data;
  render();
}

// 페이지 주소(route) → 메뉴 이름 (없어진 페이지면 주소 그대로)
const pageName = route => { const it = SITEMAP.flatMap(g => g.items).find(x => x.path === route); return it ? t(it.key) : route; };

function render() {
  const gate = gateHTML("admin");
  if (gate) { body.innerHTML = gate; return; }
  if (failed) { body.innerHTML = `<p class="st-empty">${esc(t("errLoad"))}</p>`; return; }
  if (!list) { body.innerHTML = `<p class="st-empty">${esc(t("loading"))}</p>`; return; }
  if (!list.length) { body.innerHTML = `<p class="st-empty">${esc(t("feedbackListEmpty"))}</p>`; return; }
  // 사용자가 쓴 글·이메일·닉네임은 모두 esc (XSS — dom.js esc 설명)
  body.innerHTML = list.map(f => {
    const who = f.contact ? esc(f.contact) : `<i>${esc(t("feedbackNoContact"))}</i>`;
    const meta = [new Date(f.created_at).toLocaleString(), pageName(f.page) + (f.mode ? ` (${f.mode})` : ""), f.device, f.lang].filter(Boolean).map(esc).join(" · ");
    const links = (f.settings || "").split(" ").filter(u => /^https?:\/\//.test(u))
      .map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t("feedbackSettings"))}</a>`).join(" ");
    return `<section class="st-card">
      <p><b>${who}</b>${f.nickname ? ` · ${esc(f.nickname)}` : ""}</p>
      <p><small>${meta}</small> ${links}</p>
      <p style="white-space: pre-wrap">${esc(f.body)}</p>
    </section>`;
  }).join("");
}

wireGate(body);
onLangChange(render);
Account.on("change", () => { if (!gateHTML("admin") && !list && !loading) load(); else render(); });
leaveOnSignOut();
render();
