// ===== 없는 주소 안내 (404.html) =====
// 옛 주소(sitemap.js movedTo)면 새 주소로 바로 넘기고, 아니면 [홈으로]와 학습 페이지 목록(sitemap.js "학습" 묶음)을 보여줘요.
import { startPage } from "../common/layout.js";
import { SITEMAP, ROUTES, pageUrl, movedTo } from "../common/sitemap.js";
import { t } from "../i18n/index.js";
import { $, esc } from "../common/dom.js";

const to = movedTo(location.pathname, location.search);
if (to) location.replace(to + location.hash);
else {
  // 링크는 data-route라 언어를 바꾸면 layout.js relink가 주소를 고쳐 줌
  $("nfHome").dataset.route = ROUTES.home;
  $("nfHome").href = pageUrl(ROUTES.home);
  $("nfLinks").innerHTML = SITEMAP.find(g => g.group === "navLearn").items.filter(it => !it.soon).map(it =>
    `<a class="btn" href="${pageUrl(it.path)}" data-route="${it.path}"><span aria-hidden="true">${it.icon || ""}</span> <span data-i18n="${it.key}">${esc(t(it.key))}</span></a>`).join("");
  startPage({ title: "nfTitle" });
}
