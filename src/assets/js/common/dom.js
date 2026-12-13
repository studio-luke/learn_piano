// ===== 화면(DOM) 작은 도구들 =====
import { store } from "./storage.js";

/** id로 요소 찾기: $("btnCheck") */
export const $ = id => document.getElementById(id);

/** HTML에 끼워 넣을 글자를 안전하게 바꿈 (<, >, & 등).
 *  닉네임·성명·코드 이름처럼 사용자나 DB에서 온 글자는 innerHTML에 넣기 전에 반드시 esc()를 거칠 것 — 안 그러면
 *  학생이 닉네임에 스크립트를 넣어 선생님 화면에서 실행시킬 수 있어요(XSS). */
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** 코드 이름을 HTML로: 끝의 괄호(텐션·♭5 등)를 살짝 작게 위로 올린 윗첨자로 ("C7(♭9,13)" → C7<sup>(♭9,13)</sup>).
 *  esc()를 먼저 거치므로 DB에서 온 코드 이름에 그대로 써도 안전. 모양은 base.css의 .ch-ten (2026-11-07) */
export const chordHTML = s => esc(s).replace(/\(([^()]*)\)$/, '<sup class="ch-ten">($1)</sup>');

/** 출제 설정 칩의 코드 종류 이름: chordHTML과 같되 괄호로 시작하는 이름("(add9)")은 작게 올리지 않고 보통 글씨로 —
 *  앞에 글자가 없어 칩 전체가 작게 보였음 (2026-11-10). m(add9)·m7(♭5)·6(9) 등은 그대로 작게 위로 */
export const chipHTML = s => (s.startsWith("(") ? esc(s) : chordHTML(s));

/**
 * 문제 코드 기호(엔진이 만든 문제 q)를 큰 글씨용 HTML로: 괄호 부분은 윗첨자처럼 작게 위로, 괄호 안 항목이 2개 이상이면
 * 재즈 차트처럼 세로로 쌓음(높은 텐션이 위) (2026-11-07). 모양은 practice.css의 .symbol .sup / .stack.
 * 랜덤 코드 연습과 코드 초견이 함께 씀 (2026-11-10 practice/quiz.js에서 옮김). 엔진이 만든 글자만 넣으므로 esc 불필요
 */
export function symbolHTML(q) {
  const base = q.rootName + q.head;
  // 분수코드(코드 초견, improv/slash.js)면 끝에 "/베이스" — 보통 크기로 (2026-11-10)
  const bass = q.bass ? `<span class="slash-bass">/${q.bass}</span>` : "";
  if (q.items.length < 2) return base + (q.items.length ? `<span class="sup">(${q.items[0]})</span>` : "") + bass;
  const col = q.items.slice().reverse().map(x => `<span>${x}</span>`).join("");
  return `${base}<span class="stack" style="--n:${q.items.length}" aria-hidden="true"><span class="paren">(</span><span class="col">${col}</span><span class="paren">)</span></span>${bass}`;
}

let toastTimer, toastFade;
const SWIPE_CLOSE_PX = 30;   // 아래로 이만큼 밀고 놓으면 닫힘

/** 알림을 제자리에서 흐려지게 하며 닫기 (시간이 다 됐을 때·아래로 밀었을 때 같은 모양) */
function fadeToast(el) {
  clearTimeout(toastTimer); clearTimeout(toastFade);
  el.classList.add("out");
  toastFade = setTimeout(() => { el.hidden = true; el.classList.remove("out"); }, TOAST_FADE_MS);
}

// 알림을 손가락으로 아래로 30px 이상 밀고 놓으면 바로 제자리에서 흐려지며 닫힘 (2026-11-08, 폰).
// 알림은 손가락을 따라 움직이지 않음. 마우스로 끌어도 같음
function swipeToClose(el) {
  let y0 = null;
  el.addEventListener("pointerdown", e => { y0 = e.clientY; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointerup", e => {
    if (y0 !== null && e.clientY - y0 >= SWIPE_CLOSE_PX) fadeToast(el);
    y0 = null;
  });
  el.addEventListener("pointercancel", () => { y0 = null; });
}
const TOAST_FADE_MS = 400;   // 사라질 때 흐려지는 시간 (base.css .toast의 transition과 같게)
/**
 * 화면 아래에 잠깐 뜨는 알림. 페이지에 <div class="toast" id="toast">가 없으면 만들어 붙임
 * @param ms  보여 주는 시간 (그 뒤 0.4초 동안 흐려지며 사라짐 — 2026-11-08)
 */
export function toast(text, ms = 3200) {
  let el = $("toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast"; el.id = "toast"; el.setAttribute("role", "status");
    document.body.appendChild(el);
    swipeToClose(el);
  }
  // 열린 창(로그인 창·내 계정 사이드바 등 <dialog>)이 있으면 그 안에 띄움 — 밖에 두면 창에 가려서 안 보임 (2026-11-10)
  const host = document.querySelector("dialog[open]") || document.body;
  if (el.parentElement !== host) host.appendChild(el);
  el.textContent = text;
  el.hidden = false;
  el.classList.remove("out");   // 흐려지던 중에 다시 뜨면 바로 또렷하게
  clearTimeout(toastTimer); clearTimeout(toastFade);
  toastTimer = setTimeout(() => fadeToast(el), ms);
}

/**
 * 출제 설정 제목(head — 선택자, 내려 줄 때 찾음)이 화면 위쪽에 오게 부드럽게 내림 (2026-12-12).
 * 페이지가 다 열린 뒤에 — 그 전이면 글꼴·그림이 늦게 들어와 자리가 밀리거나 브라우저의 스크롤 위치 복원에 덮임.
 * 위 여백은 practice.css .sheet h2의 scroll-margin-top
 */
export function scrollToSettings(head) {
  history.scrollRestoration = "manual";   // 앞뒤 이동·새로고침의 스크롤 위치 복원이 내려 주기를 덮지 않게 (이번 방문만)
  const go = () => setTimeout(() => {
    const h = document.querySelector(head);
    if (!h) return;
    // 출제 설정이 짧아 페이지 끝에 걸려도 제목이 위까지 오게 — 모자란 만큼 페이지 맨 아래(바닥글 밑)에 여백.
    // 출제 설정 칸을 늘리면 그 아래 바닥글이 밀려 화면 밀림(CLS)으로 잡혀서 (2026-12-13)
    const top = h.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(h).scrollMarginTop) || 0);
    const lack = top + innerHeight - document.body.getBoundingClientRect().height;   // scrollHeight는 화면 높이보다 작아지지 않아서 body 높이로
    if (lack > 0) document.body.style.paddingBottom = (parseFloat(getComputedStyle(document.body).paddingBottom) || 0) + lack + "px";
    h.scrollIntoView({ behavior: "smooth", block: "start" });
  }, 300);
  if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
}

/**
 * 이 기기에서 이 페이지를 처음 연 모바일이면 출제 설정으로 내려 줌 (2026-12-12 — 폰에서는 출제 설정이 연습 카드 아래라 있는 줄 모름).
 * key: 페이지마다 따로 기억(chordoven.firstScroll.<key>, 내려 준 뒤 "seen"). 컴퓨터(마우스)는 출제 설정이 옆에 보여서 안 함.
 * 내려 줬으면 true — 그 페이지의 "아래에 출제 설정이 있어요" 알약은 이때 띄우지 않고 본 것으로 침
 */
export function firstVisitScroll(key, head) {
  if (matchMedia("(hover: hover) and (pointer: fine)").matches || store.get("firstScroll." + key) === "seen") return false;
  store.set("firstScroll." + key, "seen");
  scrollToSettings(head);
  return true;
}
