// ===== 회원 기능 — 로그인 창과 계정 사이드바 (화면) =====
// 한 개의 <dialog>가 두 모양으로 쓰여요.
//   - 가운데 창: 로그인, 회원가입, 비밀번호 재설정, 새 비밀번호, 계정 복구, 정보 추가 입력, 회원 탈퇴
//   - 오른쪽 사이드바(.side): 로그인한 뒤의 "내 계정" 메뉴, 회원 정보 변경, 비밀번호 변경
// 창의 HTML은 auth-markup.js의 MARKUP에 있고, 페이지가 열릴 때 <body> 끝에 붙여요(모든 페이지가 같은 창을 쓰도록).
// 실제 로그인·DB 작업은 account.js의 Account가 하고, 여기서는 입력 확인과 화면 전환만 해요.
import { Account } from "./account.js";
import { errorKey, missingFields, langForTimeZone, TERMS_VERSION, PW_MIN, NICK_MAX, GRACE_DAYS } from "./helpers.js";
import { t, lang, locale, setLang, applyI18n, onLangChange } from "../i18n/index.js";
import { $, toast } from "../common/dom.js";
import { ROUTES, pageUrl } from "../common/sitemap.js";
import { drawAvatar, squareJpeg } from "./avatar.js";
import { googleOn, preloadGoogle, renderGoogle } from "./google.js";
import { checkName } from "./names.js";
import { SIDE, TITLES, PROVIDERS, PROVIDER_NAMES, MARKUP } from "./auth-markup.js";

let view = "login";
let msg = { kind: "", key: "", vars: {} };   // 창 위쪽 안내 문구 (언어를 바꾸면 다시 그리려고 기억)
const dlg = () => $("authDlg");
const form = name => dlg().querySelector(`form[data-view="${name}"]`);
const validEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
// 메일 링크(가입 인증, 비밀번호 재설정)를 누르면 돌아올 주소: 지금 보고 있는 페이지
const here = () => location.origin + location.pathname;
const fmtDate = d => new Date(d).toLocaleDateString(locale(), { year: "numeric", month: "long", day: "numeric" });

/**
 * 틀린 문제 다시 풀기를 누르면 할 일. mode = "play"(랜덤 코드 연습) | "name"(코드 추론하기).
 * 기본: 그 연습 페이지로 이동(?review=1). 연습 페이지는 자기 연습이면 바로 시작하도록 바꿔 끼움
 */
export const hooks = { startReview: (mode = "play") => { location.href = `${pageUrl(mode === "name" ? ROUTES.nameTrainer : ROUTES.trainer)}?review=1`; } };

// 구글 공식 버튼 그리기 (지금 보이는 화면의 슬롯만 — 숨겨진 칸은 폭을 잴 수 없어서)
function drawGoogle() {
  if (!googleOn) return;
  renderGoogle([...dlg().querySelectorAll(`[data-view="${view}"] .gsi-slot`)], lang(), async (token, nonce) => {
    const { error } = await Account.signInWithGoogleToken(token, nonce);
    if (error) { setMsg("no", errorKey(error)); drawGoogle(); return; }   // 일회용 값을 새로 만들어 다시 시도할 수 있게
    close();   // 처음 가입이면 프로필을 불러온 뒤 "정보 추가 입력(동의)" 창이 다시 열림
  });
}

/** 창을 열고 화면 v를 보여줌 */
export function open(v, message) {
  const d = dlg();
  if (v === "join" && !PROVIDERS.length) v = "signup";   // 고를 방법이 이메일뿐이면 바로 가입 폼
  // 사이드바와 가운데 창은 같은 요소라, 모양이 바뀌면 닫았다가 다시 엶
  if (d.open && d.classList.contains("side") !== SIDE.has(v)) d.close();
  show(v, message);
  if (!d.open) d.showModal();
  if (v === "login" || v === "join") drawGoogle();
  if (v === "account") countReview();
  const first = d.querySelector(`[data-view="${v}"] input`);
  if (first) first.focus();
}
export const close = () => dlg() && dlg().close();
export const isOpen = () => !!(dlg() && dlg().open);

function show(v, message) {
  view = v;
  if (v === "signup") {
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* 시간대를 모르면 영어 */ }
    $("signupLang").value = langForTimeZone(tz);
    showSourceOther(form("signup"));
  }
  if (v === "complete") fillComplete();
  hideResend();
  if (v === "delete") { form("delete").reset(); $("deletePwField").hidden = !Account.hasPassword(); deleteReady(); }
  if (v === "profile") fillProfile();
  // 앞 화면에서 보이게 해 둔 비밀번호가 다음 화면에서도 보이면 안 됨
  dlg().querySelectorAll(".pw-wrap input").forEach(i => { i.type = "password"; });
  dlg().querySelectorAll(".pw-eye").forEach(b => b.classList.remove("on"));
  dlg().querySelectorAll("[data-view]").forEach(el => { el.hidden = el.dataset.view !== v; });
  pwMatch();
  dlg().classList.toggle("side", SIDE.has(v));
  $("authTitle").textContent = t(TITLES[v]);
  setMsg(message ? message.kind : "", message ? message.key : "", message && message.vars);
}

function setMsg(kind, key, vars) {
  msg = { kind: kind || "", key: key || "", vars: vars || {} };
  const el = $("authMsg");
  el.className = "auth-msg" + (msg.kind ? " " + msg.kind : "");
  el.textContent = msg.key ? t(msg.key, msg.vars) : "";
}

/** 로그인 상태가 바뀔 때마다: 머리글 버튼, 사이드바 이름, 메뉴를 다시 그림 */
function render() {
  const user = Account.user, profile = Account.profile;
  const name = profile ? profile.nickname : user ? (user.email || "").split("@")[0] : "";
  const btn = $("accountBtn");
  if (btn) {
    btn.hidden = !Account.configured;
    btn.classList.toggle("signed-in", !!user);
    $("accountLogin").hidden = !!user;
    $("accountName").hidden = !user;
    $("accountName").textContent = name;
    $("accountAvatar").hidden = !user;
    if (user) drawAvatar($("accountAvatar"), Account.avatarUrl(), name);
  }
  $("acctName").textContent = name;
  // 비밀번호 변경 메뉴 ↔ 소셜 로그인 안내 ("카카오 계정으로 로그인한 회원이에요")
  const social = user && !Account.hasPassword() ? Account.socialProvider() : null;
  $("menuChangepw").hidden = !!social;
  $("acctSocialNote").hidden = !social;
  $("acctSocialNote").textContent = social ? t("socialAccountNote", { provider: PROVIDER_NAMES[social] ? t(PROVIDER_NAMES[social]) : social }) : "";
  drawAvatar($("acctAvatar"), Account.avatarUrl(), name);
  $("acctFullName").textContent = profile && profile.full_name ? profile.full_name : "";
  $("acctEmail").textContent = user ? user.email : "";
  // 회원 ID: 선생님이 학생을 찾을 때 쓰는 무작위 8자리 코드 (2026-11-10, DB profiles.member_code)
  $("acctId").textContent = profile && profile.member_code ? `ID #${profile.member_code}` : "";
  $("acctIdRow").hidden = !(profile && profile.member_code);
  $("menuStudents").hidden = !Account.isAdmin();
  $("restoreText").textContent = profile && profile.deleted_at
    ? t("restoreNote", { date: fmtDate(new Date(new Date(profile.deleted_at).getTime() + GRACE_DAYS * 864e5)) }) : "";
  // 로그아웃했는데 "내 계정"이 열려 있으면 로그인 화면으로
  if (isOpen() && view === "account" && !user) show("login");
}

// 사이드바의 "틀린 문제 다시 풀기" 옆 숫자(두 연습 합) + 펼친 목록의 연습별 숫자. 오답이 없는 연습은 목록에서 숨김
async function countReview() {
  setReviewOpen(false);   // 사이드바를 열 때마다 목록은 접힌 채로
  $("reviewCount").textContent = "";
  const [play, name] = await Promise.all([Account.reviewCount("play"), Account.reviewCount("name")]);
  const n = play + name;
  $("reviewCount").textContent = n || "";
  $("menuReview").disabled = !n;
  for (const [mode, c] of [["play", play], ["name", name]]) {
    const b = $("reviewSub").querySelector(`[data-review="${mode}"]`);
    b.hidden = !c; b.querySelector(".badge").textContent = c || "";
  }
  if (!n) setReviewOpen(false);
}
function setReviewOpen(open) {
  $("reviewSub").hidden = !open;
  $("menuReview").setAttribute("aria-expanded", String(open));
}

// 정보 추가 입력 화면: 소셜 로그인 첫 방문이면 닉네임·언어·동의 칸도 보여주고, 아는 값(소셜 계정 이름 등)을 미리 채움
function fillComplete() {
  const f = form("complete"), p = Account.profile || {}, consent = Account.needsConsent();
  f.querySelector(".consent").hidden = !consent;
  f.querySelectorAll(".consent input, .consent select").forEach(el => { el.disabled = !consent; });
  $("completeNote").dataset.i18n = consent ? "completeSocialNote" : "completeNote";
  $("completeNote").textContent = t($("completeNote").dataset.i18n);
  // 소셜 로그인 첫 방문: 그 계정의 이름(구글 계정 이름 등)을 미리 채움. 없으면 빈칸 (DB의 임시 이름은 닉네임이라 쓰지 않음)
  const meta = (Account.user && Account.user.user_metadata) || {};
  f.fullName.value = consent ? String(meta.full_name || meta.name || "").trim() : p.full_name || "";
  resetNameField(f);
  if (consent) {
    f.nickname.value = p.nickname || "";
    f.lang.value = lang();   // 지금 보고 있는 화면 언어 (프로필의 en은 임시값)
    showSourceOther(f);
  }
}

// ---------- 가입 경로 (2026-12-06) ----------
// '기타'를 골랐을 때만 직접 입력 칸을 보여줌
function showSourceOther(f) {
  const box = f.querySelector(".source-other");
  box.hidden = f.source.value !== "other";
  if (box.hidden) f.sourceOther.value = "";
}
/** 고른 가입 경로. 안 골랐으면 null (새 가입자는 꼭 골라야 함 — DB는 값만 검사) */
function sourceOf(f) {
  if (!f.source.value) return null;
  return { source: f.source.value, other: f.source.value === "other" ? f.sourceOther.value.trim() : "" };
}

// ---------- 인증 메일 다시 보내기 ----------
let resendEmail = "", resendLeft = 0, resendTimer = null;
const RESEND_WAIT = 60;   // 초. Supabase가 같은 주소에 60초에 한 번만 보내서 그동안 버튼을 끔
function drawResend() {
  const b = $("resendBtn");
  b.disabled = resendLeft > 0;
  b.textContent = t("resendConfirm") + (resendLeft > 0 ? ` (${resendLeft})` : "");
}
function showResend(email) { resendEmail = email; $("resendBtn").hidden = false; drawResend(); }
function hideResend() { $("resendBtn").hidden = true; }
async function resend() {
  if (!resendEmail || resendLeft > 0 || needClient()) return;
  resendLeft = RESEND_WAIT; drawResend();
  clearInterval(resendTimer);
  resendTimer = setInterval(() => { resendLeft--; drawResend(); if (resendLeft <= 0) clearInterval(resendTimer); }, 1000);
  const { error } = await Account.resendSignup(resendEmail, here());
  setMsg(error ? "no" : "ok", error ? errorKey(error) : "msgResent");
}

// 회원 정보 변경 화면의 사진: undefined = 그대로, { blob, url } = 새로 고른 사진, null = 지우기(닉네임 첫 글자로)
let pendingAvatar;
// 사진 미리보기 + "기본 이미지로" 버튼 (지금 보이는 게 사진일 때만)
function drawProfileAvatar() {
  const url = pendingAvatar === undefined ? Account.avatarUrl() : pendingAvatar && pendingAvatar.url;
  drawAvatar($("profileAvatar"), url, form("profile").nickname.value || (Account.profile && Account.profile.nickname));
  $("avatarRemove").hidden = !url;
}
async function pickAvatar(file) {
  if (!file) return;
  try {
    const blob = await squareJpeg(file);
    if (pendingAvatar && pendingAvatar.url) URL.revokeObjectURL(pendingAvatar.url);
    pendingAvatar = { blob, url: URL.createObjectURL(blob) };
    setMsg("", "");
  } catch (e) {
    setMsg("no", "errAvatar");   // 이미지가 아니거나 브라우저가 못 여는 형식(일부 HEIC 등)
  }
  drawProfileAvatar();
  profileReady();
}
function removeAvatar() {
  // 저장된 사진이 있으면 지우기로, 방금 고른 사진뿐이면 고르기 전으로
  pendingAvatar = Account.profile && Account.profile.avatar_version ? null : undefined;
  drawProfileAvatar();
  profileReady();
}

// 회원 정보 변경 화면: 지금 계정 정보로 칸을 채움 (열 때마다 — 저장하지 않고 나갔다 오면 원래 값으로)
function fillProfile() {
  const f = form("profile"), p = Account.profile || {};
  pendingAvatar = undefined;
  $("avatarFile").value = "";
  f.email.value = Account.user ? Account.user.email : "";
  f.fullName.value = p.full_name || "";
  f.nickname.value = p.nickname || "";
  f.lang.value = p.preferred_lang || lang();
  drawProfileAvatar();
  profileReady();
}

// 바뀐 칸만 { 열 이름: 새 값 }으로 (앞뒤 빈칸은 무시하고 비교)
function profileChanges() {
  const f = form("profile"), p = Account.profile || {}, out = {};
  if (f.nickname.value.trim() !== (p.nickname || "")) out.nickname = f.nickname.value.trim();
  if (f.lang.value !== p.preferred_lang) out.preferred_lang = f.lang.value;
  return out;
}
// 저장 버튼: 하나라도 바뀌었을 때만 켜짐
function profileReady() {
  $("profileSave").disabled = !Object.keys(profileChanges()).length && pendingAvatar === undefined;
}

// 비밀번호 확인 칸 제목 옆 표시: 확인 칸에 뭔가 썼을 때만, 두 칸이 같으면 초록 "일치합니다", 다르면 주황 "일치하지 않습니다"
// (회원가입·새 비밀번호·비밀번호 변경 화면 모두. 실제 제출 때는 SUBMIT에서 한 번 더 확인)
function pwMatch() {
  dlg().querySelectorAll(".pw-match").forEach(el => {
    const f = el.closest("form"), typed = f.password2.value;
    const same = typed === f.password.value;
    el.className = "pw-match" + (typed ? (same ? " ok" : " no") : "");
    el.textContent = typed ? t(same ? "pwMatch" : "pwNoMatch") : "";
  });
}

// 회원 탈퇴 버튼: 비밀번호를 넣고 확인 문구를 정확히 똑같이 썼을 때만 켜짐
function deleteReady() {
  const f = form("delete");
  $("deleteSubmit").disabled = !((f.current.value || !Account.hasPassword()) && f.phrase.value === t("deletePhrase"));
}

// 눈 버튼: 마우스를 올리고 있는 동안, 또는 손가락·키로 누르고 있는 동안만 비밀번호를 보여줌
function wireEyes() {
  dlg().querySelectorAll(".pw-eye").forEach(btn => {
    const input = btn.parentElement.querySelector("input");
    const set = on => { input.type = on ? "text" : "password"; btn.classList.toggle("on", on); };
    btn.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") set(true); });
    btn.addEventListener("pointerleave", () => set(false));
    btn.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") { e.preventDefault(); set(true); } });
    btn.addEventListener("pointerup", e => { if (e.pointerType !== "mouse") set(false); });
    btn.addEventListener("pointercancel", () => set(false));
    btn.addEventListener("contextmenu", e => e.preventDefault());   // 길게 누를 때 메뉴가 뜨지 않게
    btn.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); set(true); } });
    btn.addEventListener("keyup", () => set(false));
    btn.addEventListener("blur", () => set(false));
  });
}

// 제출 중에는 버튼을 끄고, 예상 못 한 오류는 문구로 보여줌
async function busy(f, fn) {
  const btn = f.querySelector('[type="submit"]');
  if (btn) btn.disabled = true;
  try { await fn(); } catch (e) { setMsg("no", errorKey(e)); }
  finally { if (btn) btn.disabled = false; if (f.dataset.view === "delete") deleteReady(); if (f.dataset.view === "profile") profileReady(); }
}
// ---------- 성명 형식 (2026-11-10) ----------
// 칸에서 나가면 검사하고, 그 뒤로는 고칠 때마다 다시 검사. soft 오류에 [확인]을 누르면 그 이름은 통과(한 글자라도 고치면 다시 검사)
const nameState = new WeakMap();   // 폼 → { touched, confirmed: [확인]을 누른 이름 }
const nameOf = f => nameState.get(f) || nameState.set(f, { touched: false, confirmed: null }).get(f);
/** 성명 칸 검사 + 오류 줄 표시. @returns { ok, name(저장할 값), confirmed(흔하지 않은 이름을 본인이 확인) } */
function checkNameField(f, show = true) {
  const st = nameOf(f), r = checkName(f.fullName.value);
  const confirmed = r.level === "soft" && st.confirmed === r.name;
  const ok = r.level === "ok" || confirmed;
  if (show) {
    const box = f.querySelector(".name-err"), text = box.querySelector(".name-err-text");
    box.hidden = ok;
    box.querySelector(".name-help").hidden = r.level !== "soft";
    // 오류 문구와 ? 안내 모두 페이지 언어로 (안내는 한글 이름 / 영문 이름에 따라)
    text.dataset.i18n = "errNameInvalid"; text.textContent = t("errNameInvalid");
    if (r.level === "soft") {
      const tip = box.querySelector(".name-soft-text");
      tip.dataset.i18n = r.script === "en" ? "nameSoftEn" : "nameSoftKo";
      tip.textContent = t(tip.dataset.i18n);
    }
  }
  return { ok, name: r.name, confirmed };
}
function wireNameField(f) {
  const st = nameOf(f);
  f.fullName.addEventListener("blur", () => { if (f.fullName.value.trim()) { st.touched = true; checkNameField(f); } });
  f.fullName.addEventListener("input", () => { if (st.touched) checkNameField(f); });
  f.querySelector(".name-ok").addEventListener("click", () => {
    st.confirmed = checkName(f.fullName.value).name;
    f.querySelector(".name-help").classList.remove("open");
    checkNameField(f);
  });
}
function resetNameField(f) {
  const st = nameOf(f);
  st.touched = false; st.confirmed = null;
  f.querySelector(".name-err").hidden = true;
}
/** 제출할 때: 통과 못 하면 오류를 보여주고 칸으로 */
function nameForSubmit(f) {
  nameOf(f).touched = true;
  const v = checkNameField(f);
  if (!v.ok) { setMsg("", ""); f.fullName.focus(); }
  return v;
}

// 아직 Supabase를 못 불러왔으면 네트워크 오류로 안내
const needClient = () => (Account.client ? false : (setMsg("no", "errNetwork"), true));

// 화면별 제출 처리
const SUBMIT = {
  async login(f) {
    const email = f.email.value.trim(), password = f.password.value;
    if (!validEmail(email)) return setMsg("no", "errEmail");
    if (needClient()) return;
    const { error } = await Account.signIn(email, password);
    if (error) {
      setMsg("no", errorKey(error));
      if (error.code === "email_not_confirmed") showResend(email); else hideResend();
      return;
    }
    f.reset(); close();
  },
  async signup(f) {
    const nickname = f.nickname.value.trim(), email = f.email.value.trim(), password = f.password.value;
    const chosenLang = f.lang.value;
    const nm = nameForSubmit(f);
    if (!nm.ok) return;
    const fullName = nm.name;
    if (!nickname || nickname.length > NICK_MAX) return setMsg("no", "errNickname");
    if (!validEmail(email)) return setMsg("no", "errEmail");
    if (password.length < PW_MIN) return setMsg("no", "errPwShort");
    if (f.password2.value !== password) return setMsg("no", "errPwMismatch");
    const src = sourceOf(f);
    if (!src) return setMsg("no", "errSource");
    // 동의 확인은 DB(handle_new_user 트리거)도 다시 검사함 — 여기는 편의용
    if (!f.age14.checked || !f.terms.checked || !f.privacy.checked) return setMsg("no", "errAgree");
    if (needClient()) return;
    const { data, error } = await Account.signUp(email, password,
      { nickname, full_name: fullName, name_confirmed: nm.confirmed, preferred_lang: chosenLang, age14: true, terms_version: TERMS_VERSION,
        signup_source: src.source, signup_source_other: src.other }, here());
    if (error) return setMsg("no", errorKey(error));
    f.reset(); resetNameField(f); showSourceOther(f);
    // 이메일 인증을 켜 두어서 보통 세션이 없음 (이미 가입된 주소도 같은 안내 — 가입 여부를 알려주지 않으려고)
    if (data.session) close(); else { show("login", { kind: "ok", key: "msgSignupSent" }); showResend(email); }
    if (chosenLang !== lang()) setLang(chosenLang);   // 고른 언어를 바로 화면 언어로
  },
  async complete(f) {
    const nm = nameForSubmit(f);
    if (!nm.ok) return;
    const fullName = nm.name;
    if (Account.needsConsent()) {
      // 소셜 로그인 첫 방문: 동의는 DB(complete_signup)도 다시 검사함 — 여기는 편의용
      const nickname = f.nickname.value.trim();
      if (!nickname || nickname.length > NICK_MAX) return setMsg("no", "errNickname");
      const src = sourceOf(f);
      if (!src) return setMsg("no", "errSource");
      if (!f.age14.checked || !f.terms.checked || !f.privacy.checked) return setMsg("no", "errAgree");
      const { error } = await Account.completeSignup({ p_full_name: fullName, p_nickname: nickname, p_lang: f.lang.value,
        p_age14: true, p_terms_version: TERMS_VERSION, p_name_confirmed: nm.confirmed,
        p_signup_source: src.source, p_signup_source_other: src.other });
      if (error) return setMsg("no", errorKey(error));
      f.reset(); close();   // 프로필을 다시 불러오며 고른 언어가 화면에 적용됨 ("profile" 이벤트)
      return;
    }
    // 성명이 비어 있던 예전 회원: 한 번만 채움 (그 뒤로는 관리자만 바꿈 — DB set_my_full_name)
    const { error } = await Account.setMyFullName(fullName, nm.confirmed);
    if (error) return setMsg("no", errorKey(error));
    show("account", { kind: "ok", key: "msgSaved" });
  },
  // 내 계정 → 회원 정보 변경: 바뀐 칸만 저장. 사용 언어를 바꿨으면 화면 언어도 바로 바꿈 (언어별 페이지는 그 언어 주소로 이동)
  async profile(f) {
    const changes = profileChanges();
    if (!Object.keys(changes).length && pendingAvatar === undefined) return;
    if ("nickname" in changes && (!changes.nickname || changes.nickname.length > NICK_MAX)) return setMsg("no", "errNickname");
    // 사진 먼저 (실패하면 다른 칸도 저장하지 않고 그대로 둠)
    if (pendingAvatar !== undefined) {
      const res = pendingAvatar ? await Account.uploadAvatar(pendingAvatar.blob) : await Account.removeAvatar();
      if (res.error) return setMsg("no", errorKey(res.error));
      pendingAvatar = undefined;
    }
    if (Object.keys(changes).length) {
      const { error } = await Account.updateProfile(changes);
      if (error) return setMsg("no", errorKey(error));
    }
    show("account", { kind: "ok", key: "msgSaved" });
    if (changes.preferred_lang && changes.preferred_lang !== lang()) setLang(changes.preferred_lang);
  },
  async reset(f) {
    const email = f.email.value.trim();
    if (!validEmail(email)) return setMsg("no", "errEmail");
    if (needClient()) return;
    const { error } = await Account.resetPassword(email, here());
    if (error) return setMsg("no", errorKey(error));
    f.reset(); show("login", { kind: "ok", key: "msgResetSent" });
  },
  // 재설정 메일로 들어온 경우: 현재 비밀번호를 물을 수 없음
  async newpw(f) {
    const password = f.password.value;
    if (password.length < PW_MIN) return setMsg("no", "errPwShort");
    if (f.password2.value !== password) return setMsg("no", "errPwMismatch");
    const { error } = await Account.updatePassword(password);
    if (error) return setMsg("no", errorKey(error));
    f.reset(); show("account", { kind: "ok", key: "msgPwChanged" });
  },
  // 내 계정 → 비밀번호 변경: 현재 비밀번호를 먼저 확인
  async changepw(f) {
    const current = f.current.value, password = f.password.value;
    if (!current) return setMsg("no", "errCurrentPw");
    if (password.length < PW_MIN) return setMsg("no", "errPwShort");
    if (f.password2.value !== password) return setMsg("no", "errPwMismatch");
    const check = await Account.verifyPassword(current);
    if (check.error) return setMsg("no", check.error.code === "invalid_credentials" ? "errCurrentPw" : errorKey(check.error));
    const { error } = await Account.updatePassword(password);
    if (error) return setMsg("no", errorKey(error));
    f.reset(); show("account", { kind: "ok", key: "msgPwChanged" });
  },
  // 회원 탈퇴: 비밀번호 확인 → 7일 유예 시작 → 로그아웃
  async delete(f) {
    if (f.phrase.value !== t("deletePhrase")) return;
    // 비밀번호가 있는 회원만 비밀번호 확인 (소셜 로그인 회원은 로그인 상태 + 확인 문구로 진행)
    if (Account.hasPassword()) {
      const check = await Account.verifyPassword(f.current.value);
      if (check.error) return setMsg("no", check.error.code === "invalid_credentials" ? "errCurrentPw" : errorKey(check.error));
    }
    // 프로필 사진은 탈퇴 신청 때 바로 지움 (사진은 누구나 주소로 볼 수 있는 저장소라 7일을 기다리지 않음)
    if (Account.profile && Account.profile.avatar_version) await Account.removeAvatar();
    const { data, error } = await Account.requestDeletion();
    if (error) return setMsg("no", errorKey(error));
    f.reset();
    Account.forgetProfile();   // 아래 로그아웃을 "복구 거절"로 오해하지 않게
    await Account.signOut();
    show("login", { kind: "ok", key: "msgDeleted", vars: { date: fmtDate(data) } });
  },
};

/** 페이지가 열릴 때 한 번: 창을 붙이고 버튼·이벤트를 연결 */
export function initAuthDialog() {
  if (!Account.configured) return;
  document.body.insertAdjacentHTML("beforeend", MARKUP);
  applyI18n(dlg());
  wireEyes();

  const btn = $("accountBtn");
  if (btn) btn.onclick = () => open(!Account.user ? "login" : Account.profile && Account.profile.deleted_at ? "restore" : "account");

  // 계정 복구 창을 닫으면(✕, Esc) 탈퇴를 그대로 두고 로그아웃.
  // dialog의 "close" 이벤트 대신 각 동작에서 처리: 창을 빠르게 닫았다 열면 Chrome이 close 이벤트를 빠뜨리는 경우가 있었음
  // 소셜 로그인 첫 방문에서 동의하지 않고 창을 닫아도 같은 방식으로 로그아웃 (동의 전에는 계정을 쓰지 않음)
  const declineRestore = () => {
    if (view === "restore" && Account.profile && Account.profile.deleted_at) Account.signOut();
    if (view === "complete" && Account.needsConsent()) Account.signOut();
  };
  dlg().addEventListener("cancel", declineRestore);
  dlg().querySelector(".auth-close button").addEventListener("click", declineRestore);
  // 가운데 창(로그인·회원가입 등)은 ✕나 Esc로만 닫힘. 바깥(어두운 배경)을 눌러도 닫지 않음 (2026-11-07):
  // 입력칸의 글자를 드래그해 고르다가 창 밖에서 마우스를 떼면 그것도 "바깥 클릭"이 되어 창이 꺼지고 입력이 날아갔기 때문.
  // "내 계정" 사이드바 메뉴(account 화면)만 바깥을 누르면 닫힘. 입력칸이 있는 비밀번호 변경 화면은 사이드바여도 안 닫힘.
  // 누르기 시작한 곳도 바깥이어야 닫음 (창 안에서 누르고 밖에서 뗀 경우는 무시)
  let downOutside = false;
  const outside = e => {
    const r = dlg().getBoundingClientRect();
    return e.target === dlg() && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  dlg().addEventListener("pointerdown", e => { downOutside = outside(e); });
  dlg().addEventListener("click", e => {
    const go = e.target.closest("[data-go]");
    if (go) { e.preventDefault(); open(go.dataset.go); return; }
    if (view === "account" && downOutside && outside(e)) close();
  });

  dlg().querySelectorAll("form[data-view]").forEach(f => {
    f.addEventListener("submit", e => { e.preventDefault(); busy(f, () => SUBMIT[f.dataset.view](f)); });
  });
  form("delete").addEventListener("input", deleteReady);
  wireNameField(form("signup"));
  for (const f of [form("signup"), form("complete")]) f.source.addEventListener("change", () => showSourceOther(f));
  wireNameField(form("complete"));
  form("profile").addEventListener("input", profileReady);
  form("profile").addEventListener("change", profileReady);   // 언어 고르기(select)
  form("profile").nickname.addEventListener("input", drawProfileAvatar);   // 사진이 없으면 첫 글자가 따라 바뀜
  $("avatarPick").onclick = () => $("avatarFile").click();
  $("avatarFile").onchange = e => pickAvatar(e.target.files[0]);
  $("avatarRemove").onclick = removeAvatar;
  dlg().addEventListener("input", e => { if (e.target.name === "password" || e.target.name === "password2") pwMatch(); });
  onLangChange(pwMatch);

  // 회원 ID 복사: 코드만(#K7M3Q9TX의 K7M3Q9TX) 클립보드로. 못 쓰면 ID 글자를 선택해 두어 직접 복사하게
  $("acctIdCopy").onclick = () => {
    const code = (Account.profile && Account.profile.member_code) || "";
    const fallback = () => { const r = document.createRange(); r.selectNodeContents($("acctId")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
    try { navigator.clipboard.writeText(code).then(() => toast(t("msgCopied"), 2000), fallback); } catch (e) { fallback(); }
  };
  $("resendBtn").onclick = resend;
  dlg().querySelectorAll("[data-provider]").forEach(b => {
    b.onclick = async () => {
      if (needClient()) return;
      const { error } = await Account.signInWithProvider(b.dataset.provider, here());
      if (error) setMsg("no", errorKey(error));   // 성공하면 그 회사 로그인 화면으로 이동해서 여기로 안 옴
    };
  });
  // 소셜 로그인에서 돌아왔는데 실패한 경우 (주소 뒤에 error_description이 붙어 옴) → 로그인 창에 안내
  const back = new URLSearchParams(location.hash.slice(1) || location.search);
  if (back.get("error_description")) {
    open("login", { kind: "no", key: "errOauth" });
    history.replaceState(null, "", location.pathname);
  }

  $("logoutBtn").onclick = async () => { await Account.signOut(); close(); };
  $("menuReview").onclick = () => setReviewOpen($("reviewSub").hidden);
  $("reviewSub").onclick = e => { const b = e.target.closest("[data-review]"); if (b) { close(); hooks.startReview(b.dataset.review); } };
  $("deleteAcctBtn").onclick = () => open("delete");
  $("restoreBtn").onclick = async () => {
    const { error } = await Account.restore();
    if (error) return setMsg("no", errorKey(error));
    if (!missingFields(Account.profile).length) show("account", { kind: "ok", key: "msgRestored" });
  };
  $("restoreLogoutBtn").onclick = async () => { await Account.signOut(); close(); };

  Account.on("change", render);
  // 로그인하지 않은 방문자: 페이지가 한가해지면 구글 로그인 스크립트를 미리 받아 둠 (로그인 창을 열자마자 구글 버튼이 보이게)
  if (googleOn) {
    let preloaded = false;
    const maybePreload = () => {
      if (preloaded || !Account.ready || Account.user) return;
      preloaded = true;
      (window.requestIdleCallback || (fn => setTimeout(fn, 1500)))(preloadGoogle);
    };
    Account.on("change", maybePreload);
    maybePreload();
  }
  Account.on("restore", () => open("restore"));
  Account.on("complete", () => open("complete"));
  Account.on("recovery", () => open("newpw"));
  // 언어를 바꾸면 JS로 넣은 문구(제목, 안내, 탈퇴 확인 문구)를 다시 그림
  onLangChange(() => {
    if (isOpen() && (view === "login" || view === "join")) drawGoogle();   // 구글 버튼 글자 언어
    $("authTitle").textContent = t(TITLES[view]);
    setMsg(msg.kind, msg.key, msg.vars);
    deleteReady();
    drawResend();
    if (view === "complete") $("completeNote").textContent = t($("completeNote").dataset.i18n);
    render();
  });
  render();
}
