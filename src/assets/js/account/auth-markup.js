// ===== 회원 기능 — 로그인 창·계정 사이드바의 HTML =====
// auth-dialog.js가 페이지를 열 때 MARKUP을 <body> 끝에 붙이고, 동작(화면 전환·입력 확인·제출)은 그쪽에서 해요.
// 2026-12-06 auth-dialog.js에서 나눔 — HTML과 동작은 따로 고치는 일이 많아서.
import { NICK_MAX, NAME_MAX } from "./helpers.js";
import { ROUTES, pageUrl } from "../common/sitemap.js";
import { CONFIG } from "../config.js";
import { googleOn } from "./google.js";
// 사이드바 모양으로 여는 화면들
// 사이드바 다시 풀기의 청음 단계 [단계, 갈래, 번호] (stats/view.js EAR_LEVELS와 같은 순서)
export const EAR_REVIEW = [["note1", "note", 1], ["note2", "note", 2], ["note3", "note", 3], ["chord1", "chord", 1], ["chord2", "chord", 2], ["chord3", "chord", 3], ["chord4", "chord", 4]];
export const SIDE = new Set(["account", "profile", "changepw"]);
// 화면마다 제목 문구 키
export const TITLES = { login: "viewLogin", join: "viewSignup", signup: "viewSignup", reset: "viewReset", newpw: "viewNewpw", changepw: "viewChangepw", profile: "viewProfile",
  account: "viewAccount", complete: "viewComplete", restore: "viewRestore", delete: "deleteAcct" };

// 비밀번호 칸 오른쪽의 눈 모양 버튼 (누르고 있는 동안 비밀번호가 보임)
const EYE = `<button type="button" class="pw-eye" aria-label="비밀번호 보기" data-i18n-aria="showPw"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg></button>`;
// name이 password2(비밀번호 확인 칸)이면 제목 옆에 "일치합니다 / 일치하지 않습니다" 자리를 둠 (pwMatch()가 채움)
const pw = (name, autocomplete, labelKey, hint = "") =>
  `<label class="field"><span class="field-head"><span data-i18n="${labelKey}"></span>${name === "password2" ? `<span class="pw-match" aria-live="polite"></span>` : ""}</span><span class="pw-wrap"><input type="password" name="${name}" autocomplete="${autocomplete}" required>${EYE}</span>${hint}</label>`;
const LANG_OPTIONS = `<option value="ko">한국어</option><option value="en">English</option><option value="ja">日本語</option><option value="zh">简体中文</option>`;
const PW_HINT = `<small data-i18n="pwHint"></small>`;

// 소셜 로그인 버튼 (config.js의 oauthProviders에 있는 것만, 그 순서로). 색·로고는 각 회사의 로그인 버튼 안내를 따름
const SOCIAL_ICONS = {
  google: `<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`,
  kakao: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#000" d="M12 3C6.48 3 2 6.58 2 11c0 2.85 1.86 5.35 4.66 6.77l-.95 3.48c-.08.3.26.54.52.37l4.15-2.75c.53.07 1.07.11 1.62.11 5.52 0 10-3.58 10-8S17.52 3 12 3z"/></svg>`,
  apple: `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.86-.76-1.47.02-2.83.86-3.59 2.17-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.24 2.73 2.2 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.07 2.65-2.13.84-1.23 1.18-2.42 1.2-2.48-.03-.01-2.3-.88-2.32-3.5zM14.2 6.13c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.64-1.05 1.67-.92 2.66.97.08 1.96-.49 2.56-1.21z"/></svg>`,
};
const SOCIAL_KEYS = { google: "withGoogle", kakao: "withKakao", apple: "withApple" };
export const PROVIDER_NAMES = { google: "nameGoogle", kakao: "nameKakao", apple: "nameApple" };
export const PROVIDERS = (CONFIG.oauthProviders || []).filter(p => SOCIAL_ICONS[p]);
const SOCIAL_BTN = p => `<button type="button" class="btn social-btn ${p}" data-provider="${p}">${SOCIAL_ICONS[p]}<span data-i18n="${SOCIAL_KEYS[p]}"></span></button>`;
// 구글은 googleClientId가 있으면 구글 공식 버튼(google.js)을 .gsi-target에 그리고, 그게 되면 예전 방식 버튼은 숨김
const SOCIAL_BTNS = PROVIDERS.map(p => p === "google" && googleOn
  ? `<div class="gsi-slot">${SOCIAL_BTN(p)}<div class="gsi-spin" aria-hidden="true"><span></span></div><div class="gsi-target"></div></div>` : SOCIAL_BTN(p)).join("");
// 로그인 화면 아래: "또는" + 소셜 버튼
const SOCIAL = PROVIDERS.length ? `<div class="auth-or" data-i18n="orDivider"></div><div class="social">${SOCIAL_BTNS}</div>` : "";
const EMAIL_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 6.5 12 13l8.5-6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
// 회원 ID 옆 복사 버튼 (2026-11-10)
const COPY_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>`;

// 성명 칸 + 바로 아래 형식 오류 줄 (2026-11-10, 규칙은 names.js).
// 실제 이름일 수도 있는 오류(흔하지 않은 한글 글자, 성씨가 아님, 읽을 수 없는 영문 단어)에는 ? 표시 —
// 마우스를 올리거나 누르면 안내와 [확인] 버튼. 문구는 모두 페이지 언어로 (2026-11-10)
const NAME_FIELD = `
    <label class="field"><span data-i18n="fullName"></span><input type="text" name="fullName" autocomplete="name" maxlength="${NAME_MAX}" required><small data-i18n="fullNameHint"></small></label>
    <p class="name-err" hidden><span class="name-err-text"></span><span class="help name-help" hidden><button type="button" class="help-btn" aria-expanded="false" aria-label="안내">?</button><span class="help-pop left" role="tooltip"><span class="name-soft-text"></span><button type="button" class="mini-btn name-ok" data-i18n="nameOk"></button></span></span></p>`;

// 가입 경로 (2026-12-06): 새 가입자에게만 묻고 꼭 고르게 함(auth-dialog.js sourceOf). 기타를 고르면 직접 입력 칸(선택)이 나옴.
// 값은 DB profiles.signup_source의 목록과 같아야 함
const SOURCES = ["friend", "teacher", "search", "sns", "other"];
const SOURCE_FIELD = `
    <label class="field"><span data-i18n="signupSource"></span><select name="source" required><option value="" data-i18n="sourcePick"></option>${SOURCES.map(v => `<option value="${v}" data-i18n="source_${v}"></option>`).join("")}</select></label>
    <label class="field source-other" hidden><span data-i18n="sourceOtherLabel"></span><input type="text" name="sourceOther" maxlength="50" autocomplete="off"></label>`;

// 처음 가입할 때 받는 동의 (이메일 가입 화면, 소셜 로그인 첫 방문의 정보 입력 화면)
const CONSENT = `
    <label class="check"><input type="checkbox" name="age14" required><span data-i18n="agreeAge"></span></label>
    <label class="check"><input type="checkbox" name="terms" required><span data-i18n="agreeTermsHTML"></span></label>
    <label class="check"><input type="checkbox" name="privacy" required><span data-i18n="agreePrivacyHTML"></span></label>`;

// 창 HTML. data-view = 화면 이름, data-i18n = 문구 키 (applyI18n이 채움), data-go = 누르면 그 화면으로
export const MARKUP = `
<dialog class="auth" id="authDlg" aria-labelledby="authTitle">
  <form method="dialog" class="auth-close"><button class="icon-btn" aria-label="닫기" data-i18n-aria="close">✕</button></form>
  <h2 id="authTitle"></h2>
  <p class="auth-msg" id="authMsg" role="status"></p>
  <!-- 인증 메일 다시 보내기: 가입 직후, 또는 인증 안 된 주소로 로그인하려 할 때만 보임 (showResend) -->
  <button type="button" class="linkbtn resend-btn" id="resendBtn" hidden></button>

  <form class="auth-form" data-view="login" novalidate>
    <p class="auth-note" data-i18n="loginNote"></p>
    <label class="field"><span data-i18n="email"></span><input type="email" name="email" autocomplete="email" required></label>
    ${pw("password", "current-password", "password")}
    <button class="btn primary" type="submit" data-i18n="login"></button>
    <div class="auth-links"><button type="button" class="linkbtn" data-go="join" data-i18n="goSignup"></button><button type="button" class="linkbtn" data-go="reset" data-i18n="goReset"></button></div>
    ${SOCIAL}
  </form>

  <!-- 회원가입 첫 화면: 가입 방법 고르기. [이메일로 가입하기] → 아래 signup 폼, 소셜 버튼 → 그 회사 로그인 (2026-11-07)
       소셜 로그인이 하나도 켜져 있지 않으면 이 화면을 건너뛰고 바로 signup 폼 (open 참고) -->
  <div class="auth-form" data-view="join" hidden>
    <div class="social">
      <button type="button" class="btn social-btn email" data-go="signup">${EMAIL_ICON}<span data-i18n="joinEmail"></span></button>
      ${SOCIAL_BTNS}
    </div>
    <div class="auth-links"><button type="button" class="linkbtn" data-go="login" data-i18n="goLogin"></button></div>
  </div>

  <!-- req-marks: required 칸 제목 뒤에 * (account.css), 경고 줄 .field-err는 auth-dialog.js liveCheck가 채움 (2026-12-06) -->
  <form class="auth-form req-marks" data-view="signup" novalidate hidden>
    <p class="req-note"><span class="req">*</span> <span data-i18n="reqNote"></span></p>
    ${NAME_FIELD}
    <label class="field"><span data-i18n="nickname"></span><input type="text" name="nickname" autocomplete="nickname" maxlength="${NICK_MAX}" required><small data-i18n="nicknameHint"></small></label>
    <label class="field"><span data-i18n="email"></span><input type="email" name="email" autocomplete="email" required></label>
    <p class="field-err" data-for="email" hidden></p>
    ${pw("password", "new-password", "password", PW_HINT)}
    <p class="field-err" data-for="password" hidden></p>
    ${pw("password2", "new-password", "passwordConfirm")}
    <label class="field"><span data-i18n="prefLang"></span><select name="lang" id="signupLang" required>${LANG_OPTIONS}</select><small data-i18n="prefLangHint"></small></label>
    ${SOURCE_FIELD}
    ${CONSENT}
    <button class="btn primary" type="submit" data-i18n="doSignup"></button>
    <div class="auth-links"><button type="button" class="linkbtn" data-go="join" data-i18n="otherJoin"></button><button type="button" class="linkbtn" data-go="login" data-i18n="goLogin"></button></div>
  </form>

  <!-- 비밀번호 찾기: 이메일 → 재설정 메일 (2026-12-06 본인 확인 질문 단계를 없앰 — 사양은 spec "회원 기능") -->
  <form class="auth-form" data-view="reset" novalidate hidden>
    <p class="auth-note" data-i18n="resetNote"></p>
    <label class="field"><span data-i18n="email"></span><input type="email" name="email" autocomplete="email" required></label>
    <button class="btn primary" type="submit" data-i18n="doReset"></button>
    <div class="auth-links"><button type="button" class="linkbtn" data-go="login" data-i18n="backLogin"></button></div>
  </form>

  <form class="auth-form" data-view="newpw" novalidate hidden>
    ${pw("password", "new-password", "newPassword", PW_HINT)}
    ${pw("password2", "new-password", "newPasswordConfirm")}
    <button class="btn primary" type="submit" data-i18n="doNewpw"></button>
  </form>

  <!-- 회원 정보 변경: 지금 정보를 채워 두고, 하나라도 바뀌었을 때만 저장 버튼이 켜짐 (profileReady). 이메일은 보기만 -->
  <form class="auth-form" data-view="profile" novalidate hidden>
    <!-- 프로필 사진: 고르면 미리보기만 바뀌고, 저장을 눌러야 올라감 (pendingAvatar) -->
    <div class="avatar-edit">
      <span class="avatar avatar-lg" id="profileAvatar" aria-hidden="true"></span>
      <div class="avatar-actions">
        <span class="avatar-label" data-i18n="avatar"></span>
        <div class="avatar-btns">
          <button type="button" class="mini-btn" id="avatarPick" data-i18n="avatarPick"></button>
          <button type="button" class="linkbtn" id="avatarRemove" data-i18n="avatarRemove"></button>
        </div>
        <input type="file" id="avatarFile" accept="image/*" hidden>
        <small data-i18n="avatarHint"></small>
      </div>
    </div>
    <label class="field"><span data-i18n="email"></span><input type="email" name="email" readonly tabindex="-1"><small data-i18n="emailFixedHint"></small></label>
    <label class="field"><span data-i18n="fullName"></span><input type="text" name="fullName" readonly tabindex="-1"><small data-i18n="fullNameLocked"></small></label>
    <label class="field"><span data-i18n="nickname"></span><input type="text" name="nickname" autocomplete="nickname" maxlength="${NICK_MAX}" required><small data-i18n="nicknameHint"></small></label>
    <label class="field"><span data-i18n="prefLang"></span><select name="lang">${LANG_OPTIONS}</select><small data-i18n="prefLangHint"></small></label>
    <button class="btn primary" type="submit" id="profileSave" disabled data-i18n="doSave"></button>
    <div class="auth-links"><button type="button" class="linkbtn" data-go="account" data-i18n="backAccount"></button></div>
  </form>

  <form class="auth-form" data-view="changepw" novalidate hidden>
    ${pw("current", "current-password", "currentPassword")}
    ${pw("password", "new-password", "newPassword", PW_HINT)}
    ${pw("password2", "new-password", "newPasswordConfirm")}
    <button class="btn primary" type="submit" data-i18n="doNewpw"></button>
    <div class="auth-links"><button type="button" class="linkbtn" data-go="account" data-i18n="backAccount"></button></div>
  </form>

  <form class="auth-form" data-view="delete" novalidate hidden>
    <p class="auth-warn" data-i18n="deleteConfirm"></p>
    <!-- 비밀번호 확인: 소셜 로그인으로만 가입한 회원은 비밀번호가 없어서 숨기고 확인 문구만 받음 -->
    <div class="auth-form" id="deletePwField">${pw("current", "current-password", "currentPassword")}</div>
    <label class="field"><span class="delete-type" data-i18n="deleteTypeHTML"></span><input type="text" name="phrase" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
    <button class="btn danger" type="submit" id="deleteSubmit" disabled data-i18n="deleteAcct"></button>
    <div class="auth-links"><button type="button" class="linkbtn" data-go="account" data-i18n="backAccount"></button></div>
  </form>

  <div class="auth-form" data-view="restore" hidden>
    <p class="auth-note" id="restoreText"></p>
    <button class="btn primary" type="button" id="restoreBtn" data-i18n="doRestore"></button>
    <button class="btn" type="button" id="restoreLogoutBtn" data-i18n="logout"></button>
  </div>

  <!-- 정보 추가 입력: 필수 항목이 새로 생긴 경우(성명만), 또는 소셜 로그인 첫 방문(.consent 부분까지 — 닉네임·언어·가입 경로·동의) -->
  <form class="auth-form req-marks" data-view="complete" novalidate hidden>
    <p class="auth-note" id="completeNote"></p>
    <p class="req-note"><span class="req">*</span> <span data-i18n="reqNote"></span></p>
    ${NAME_FIELD}
    <div class="consent auth-form" hidden>
      <label class="field"><span data-i18n="nickname"></span><input type="text" name="nickname" autocomplete="nickname" maxlength="${NICK_MAX}" required><small data-i18n="nicknameHint"></small></label>
      <label class="field"><span data-i18n="prefLang"></span><select name="lang" required>${LANG_OPTIONS}</select><small data-i18n="prefLangHint"></small></label>
      ${SOURCE_FIELD}
      ${CONSENT}
    </div>
    <button class="btn primary" type="submit" data-i18n="doSave"></button>
  </form>

  <div class="auth-form" data-view="account" hidden>
    <div class="acct-head">
      <span class="avatar avatar-md" id="acctAvatar" aria-hidden="true"></span>
      <p class="acct-who"><b id="acctName"></b><span id="acctFullName"></span><span id="acctEmail"></span><span class="acct-id-row" id="acctIdRow" hidden><span class="acct-id" id="acctId"></span><button type="button" class="copy-btn" id="acctIdCopy" aria-label="ID 복사" title="ID 복사" data-i18n-aria="copyId" data-i18n-title="copyId">${COPY_ICON}</button></span></p>
    </div>
    <nav class="side-menu">
      <a class="menu-item" id="menuMy" href="${pageUrl(ROUTES.mypage)}"><span data-i18n="menuMy"></span><span class="chev" aria-hidden="true">›</span></a>
      <a class="menu-item" id="menuStudents" href="${pageUrl(ROUTES.teacher)}" hidden><span data-i18n="menuStudents"></span><span class="chev" aria-hidden="true">›</span></a>
      <a class="menu-item" id="menuFeedback" href="${pageUrl(ROUTES.feedback)}" hidden><span data-i18n="menuFeedback"></span><span class="chev" aria-hidden="true">›</span></a>
      <!-- 틀린 문제 다시 풀기: 누르면 아래에 오답이 있는 연습 목록이 펼쳐짐(다시 누르면 닫힘), 오답이 하나도 없으면 회색 (2026-11-08) -->
      <button class="menu-item" type="button" id="menuReview" aria-expanded="false" aria-controls="reviewSub"><span data-i18n="menuReview"></span><span class="badge" id="reviewCount"></span></button>
      <div class="side-sub" id="reviewSub" hidden>
        <button class="menu-item menu-sub" type="button" data-review="play"><span data-i18n="navTrainer"></span><span class="badge"></span></button>
        <button class="menu-item menu-sub" type="button" data-review="name2"><span><span data-i18n="navNameTrainer"></span> · <span data-i18n="nameTabBoth"></span></span><span class="badge"></span></button>
        <button class="menu-item menu-sub" type="button" data-review="name"><span><span data-i18n="navNameTrainer"></span> · <span data-i18n="nameTabRight"></span></span><span class="badge"></span></button>
        <!-- 청음 연습 (2026-12-06): 한 줄 — 누르면 그 아래에 오답이 있는 단계만 펼쳐짐 -->
        <button class="menu-item menu-sub" type="button" id="reviewEar" aria-expanded="false" aria-controls="reviewEarSub"><span data-i18n="navEar"></span><span class="badge"></span></button>
        <div class="side-sub" id="reviewEarSub" hidden>
          ${EAR_REVIEW.map(([lv, track, n]) => `<button class="menu-item menu-sub menu-sub2" type="button" data-review="ear_${lv}"><span><span data-i18n="${track === "note" ? "earTrackNote" : "earTrackChord"}"></span> ${"①②③④"[n - 1]} <span data-i18n="${track === "note" ? "earN" : "earC"}${n}"></span></span><span class="badge"></span></button>`).join("")}
        </div>
      </div>
    </nav>
    <!-- 계정 설정 묶음 (2026-11-07: 메뉴가 모두 나란히 있어 읽기 어려움 → 제목으로 나눔) -->
    <nav class="side-menu" aria-labelledby="acctSettingsHead">
      <h3 class="side-head" id="acctSettingsHead" data-i18n="acctSettings"></h3>
      <button class="menu-item" type="button" data-go="profile"><span data-i18n="menuProfile"></span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-item" type="button" id="menuChangepw" data-go="changepw"><span data-i18n="changePw"></span><span class="chev" aria-hidden="true">›</span></button>
      <!-- 소셜 로그인으로만 가입한 회원: 비밀번호가 없으므로 변경 메뉴 대신 어느 계정으로 로그인하는지 안내 -->
      <p class="menu-note" id="acctSocialNote" hidden></p>
      <button class="menu-item" type="button" id="logoutBtn"><span data-i18n="logout"></span></button>
    </nav>
    <p class="auth-note" data-i18n="syncNote"></p>
    <hr class="divider">
    <button class="linkbtn danger" type="button" id="deleteAcctBtn" data-i18n="deleteAcct"></button>
  </div>
</dialog>`;
