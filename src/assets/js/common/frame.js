// ===== 머리글·바닥글 HTML (2026-12-13 layout.js에서 나눔) =====
// 브라우저(common/layout.js startPage)와 빌드(tools/build.js)가 같은 HTML을 만들려고 따로 둔 파일이에요.
// 빌드가 이 HTML을 페이지에 미리 넣어 두면, JS가 늦게 떠도 머리글 자리가 처음부터 있어서 화면이 아래로 밀리지 않아요(CLS).
// 브라우저 기능(document·localStorage 등)을 쓰지 않는 순수 함수만 — Node에서도 불러옴.
// 머리글 종류는 각 HTML의 <header id="siteHeader" data-header="…">에 적어요:
//   stats = 연습 페이지의 "정답/시도 · 연속", guest = "비회원 n/20"만(정답/시도가 없는 연습), back = "← 연습으로" 링크
import { GUEST_DAILY } from "../account/helpers.js";   // 머리글 "비회원 n/20"의 20

const LANG_SELECT = `
  <label class="lang">
    <span class="visually-hidden">Language</span>
    <select id="langSel" aria-label="Language">
      <option value="ko">한국어</option><option value="en">English</option><option value="ja">日本語</option><option value="zh">简体中文</option>
    </select>
  </label>`;

// 줄 3개 메뉴 아이콘
const MENU_ICON = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

/**
 * 머리글 안쪽 HTML.
 * @param kind  data-header 값 ("stats" | "guest" | "back" | "")
 * @param home  홈 링크 { href, route }
 * @param last  [← 연습으로]가 갈 곳 { href, route, query } (kind가 back일 때만)
 * @param root  사이트 맨 위 주소 (로고 그림 경로)
 */
export function headerHTML(kind, { home, last, root }) {
  const stats = kind === "stats", guest = kind === "guest", back = kind === "back";
  return `
    <div class="brand">
      <button class="menu-btn" id="menuBtn" type="button" aria-label="메뉴" data-i18n-aria="menuOpen" aria-controls="navDrawer" aria-expanded="false">${MENU_ICON}</button>
      <h1><a href="${home.href}" data-route="${home.route}" class="brand-link"><img class="logo" src="${root}favicon.svg" alt="">Chord<em>Oven</em></a></h1>
      <span data-i18n="tagline"></span>
    </div>
    <div class="top-right">
      ${back ? `<a class="linkbtn top-back" href="${last.href}" data-route="${last.route}" data-query="${last.query}" data-i18n="backPractice"></a>` : ""}
      ${stats || guest ? `<div class="stats" aria-label="연습 기록" data-i18n-aria="statsAria"${stats ? "" : " hidden"}>
        ${stats ? `<span class="stat" id="stScore"><span data-i18n="firstTry"></span> <b id="stFirst">0</b> / <b id="stTotal">0</b></span>` : ""}
        <span class="stat" id="stGuestBox" hidden><span data-i18n="guestStat"></span> <b id="stGuest">0</b> / ${GUEST_DAILY}</span>
        ${stats ? `<span class="stat"><span data-i18n="streak"></span> <b id="stStreak">0</b></span>` : ""}
      </div>` : ""}
      ${LANG_SELECT}
      <button class="account-btn" id="accountBtn" type="button" hidden><span id="accountLogin" data-i18n="login"></span><span class="avatar avatar-xs" id="accountAvatar" aria-hidden="true" hidden></span><span id="accountName" hidden></span></button>
    </div>`;
}

/** 바닥글: 문의(이메일 복사 버튼, 인스타그램)와 약관 링크(회원 기능이 켜졌을 때만) */
export const footerHTML = root => `
  <h2 id="contactH" data-i18n="contactH"></h2>
  <dl>
    <div class="contact-row">
      <dt>E-mail</dt>
      <dd><span class="contact-val" id="mailText">kim_8417@naver.com</span><button class="mini-btn" id="copyMail" type="button" data-i18n="copy"></button></dd>
    </div>
    <div class="contact-row">
      <dt>Instagram</dt>
      <dd><a class="contact-val" href="https://www.instagram.com/thrill_kim/" target="_blank" rel="noopener">@thrill_kim</a></dd>
    </div>
  </dl>
  <nav class="legal-links" hidden><a href="${root}terms" data-i18n="termsLink"></a><a href="${root}privacy" data-i18n="privacyLink"></a></nav>`;
