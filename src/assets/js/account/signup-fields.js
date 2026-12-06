// ===== 회원 기능 — 가입 폼·정보 추가 입력 창의 칸 검사 =====
// 성명 형식, 가입 경로('기타' 직접 입력), 이메일·비밀번호 즉시 경고. 창 열기·제출은 auth-dialog.js가 하고 여기 함수를 부름.
// 2026-12-06 auth-dialog.js에서 나눔 — 600줄을 넘어서. 칸 검사는 가입 화면에만 쓰여 따로 두기 좋음.
import { PW_MIN } from "./helpers.js";
import { t } from "../i18n/index.js";
import { checkName } from "./names.js";

/** 이메일 형식 (로그인·비밀번호 찾기에서도 씀) */
export const validEmail = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

// ---------- 가입 경로 (2026-12-06) ----------
// '기타'를 골랐을 때만 직접 입력 칸을 보여줌
export function showSourceOther(f) {
  const box = f.querySelector(".source-other");
  box.hidden = f.source.value !== "other";
  if (box.hidden) f.sourceOther.value = "";
}
/** 고른 가입 경로. 안 골랐으면 null (새 가입자는 꼭 골라야 함 — DB는 값만 검사) */
export function sourceOf(f) {
  if (!f.source.value) return null;
  return { source: f.source.value, other: f.source.value === "other" ? f.sourceOther.value.trim() : "" };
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
export function wireNameField(f) {
  const st = nameOf(f);
  f.fullName.addEventListener("blur", () => { if (f.fullName.value.trim()) { st.touched = true; checkNameField(f); } });
  f.fullName.addEventListener("input", () => { if (st.touched) checkNameField(f); });
  f.querySelector(".name-ok").addEventListener("click", () => {
    st.confirmed = checkName(f.fullName.value).name;
    f.querySelector(".name-help").classList.remove("open");
    checkNameField(f);
  });
}
export function resetNameField(f) {
  const st = nameOf(f);
  st.touched = false; st.confirmed = null;
  f.querySelector(".name-err").hidden = true;
}
/** 제출할 때: 통과 못 하면 오류를 보여주고 칸으로 (위쪽 안내 문구는 auth-dialog.js가 비움) */
export function nameForSubmit(f) {
  nameOf(f).touched = true;
  const v = checkNameField(f);
  if (!v.ok) f.fullName.focus();
  return v;
}

// ---------- 이메일·비밀번호 즉시 경고 (가입 폼, 2026-12-06) ----------
// 성명 칸과 같은 방식: 칸을 처음 벗어날 때 검사하고, 한 번 검사한 칸은 글자를 고칠 때마다 다시 검사
const LIVE = { email: v => (validEmail(v.trim()) ? "" : "errEmail"), password: v => (v.length >= PW_MIN ? "" : "errPwShort") };
const liveTouched = new WeakMap();   // 칸 → 검사를 시작했는지
function liveCheck(f, name) {
  const p = f.querySelector(`.field-err[data-for="${name}"]`);
  const key = liveTouched.get(f[name]) ? LIVE[name](f[name].value) : "";
  p.hidden = !key;
  if (key) { p.dataset.i18n = key; p.textContent = t(key); }
}
export function wireLive(f) {
  for (const name of Object.keys(LIVE)) {
    f[name].addEventListener("blur", () => { if (f[name].value) { liveTouched.set(f[name], true); liveCheck(f, name); } });
    f[name].addEventListener("input", () => liveCheck(f, name));
  }
}
// 제출할 때: 아직 안 건드린 칸도 검사해서 경고를 보여줌 (reset이면 모두 지움)
export function liveAll(f, reset) {
  for (const name of Object.keys(LIVE)) { liveTouched.set(f[name], !reset); liveCheck(f, name); }
}
