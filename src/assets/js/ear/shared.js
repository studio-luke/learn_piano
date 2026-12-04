// ===== 청음 연습 — 여러 화면이 같이 쓰는 것 (컴퓨터 판별, 화면 스크롤, BPM [−]·[+]) =====
// 2026-12-03 pages/ear.js에서 나눔 (코드는 옮기기만 함). 쓰는 곳: pages/ear.js(코드 ① 화면에 넘김), ear/note*.js, ear/chord-settings.js(BPM)
import { $ } from "../common/dom.js";

// 컴퓨터 판별은 다른 연습과 같은 기준 (마우스처럼 정확히 가리키는 기기). 폰·태블릿은 화면 건반만
export const IS_PC = !!(window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches);

// ---------- 자동 스크롤 (2026-11-25, 화면이 작을 때) ----------
/** 정답을 맞혔는데 [다음 문제](btn — 코드 ①은 자기 버튼)가 화면 아래로 잘려 있으면 보이는 데까지 내림 */
export function revealNextButton(btn = $("btnNext")) {
  requestAnimationFrame(() => {
    const r = btn.getBoundingClientRect(), over = r.bottom + 12 - window.innerHeight;
    if (over > 0) window.scrollBy({ top: over, behavior: "smooth" });
  });
}
/**
 * [시작]·다음 문제 뒤 카드 위치 맞추기.
 *   - 폰: 지금 어디에 있든 카드 위 경계선이 화면 맨 위에 딱 붙게 (2026-11-25 — 화면이 빽빽해서 카드가 조금만
 *     내려가 있어도 건반 아랫부분이 가려짐)
 *   - 컴퓨터: 카드 위 경계선이 화면 위로 잘려 있을 때만 조금 여유(8px)를 두고 올림
 */
export function cardTopIntoView() {
  requestAnimationFrame(() => {
    const top = document.querySelector(".ear-card").getBoundingClientRect().top;
    if (!IS_PC) { if (Math.abs(top) > 1) window.scrollTo({ top: Math.max(0, top + window.scrollY), behavior: "smooth" }); }
    else if (top < 0) window.scrollTo({ top: Math.max(0, top + window.scrollY - 8), behavior: "smooth" });
  });
}

// ---------- BPM [−]·[+] 버튼 ----------
// [−]·[+]: 누르면 1씩, 꾹 누르고 있으면 0.5초 뒤부터 0.25초마다 10단위로(61 → 70 → 80, 59 → 50 → 40)
// — 코드 초견(pages/improv.js stepButton)과 같은 방식 (2026-11-25). 손가락이 10px 넘게 움직이면(스크롤) 멈춤,
// 키보드(Tab → Enter·Space)는 click으로 1씩. 2026-12-04 note-settings.js에서 옮김 — 코드 ③·④ BPM도 같이 쓰게(꾹 눌러도 안 올라갔음)
export const BPM_HOLD_DELAY = 500, BPM_HOLD_EVERY = 250;
export const tenStep = (v, dir) => (dir > 0 ? Math.floor(v / 10) * 10 + 10 : Math.ceil(v / 10) * 10 - 10);
/**
 * @param btn  [−] 또는 [+] 버튼
 * @param dir  -1 | 1
 * @param get  지금 BPM을 읽는 함수
 * @param set  BPM을 바꾸는 함수 (범위 맞추기 · 저장 · 화면은 그쪽에서)
 */
export function bpmStepButton(btn, dir, get, set) {
  let timer = 0, start = null;
  const end = () => { clearTimeout(timer); clearInterval(timer); timer = 0; start = null; };
  btn.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    e.preventDefault();   // 초점·글자 선택이 생기지 않게 (누르는 순간 바뀌므로 click은 아래에서 무시)
    end();
    start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    set(get() + dir);
    timer = setTimeout(() => { set(tenStep(get(), dir)); timer = setInterval(() => set(tenStep(get(), dir)), BPM_HOLD_EVERY); }, BPM_HOLD_DELAY);
  });
  btn.addEventListener("pointermove", e => {
    if (start && e.pointerId === start.id && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) end();
  });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) btn.addEventListener(ev, end);
  btn.addEventListener("contextmenu", e => e.preventDefault());   // 폰에서 꾹 누를 때 메뉴가 뜨지 않게
  btn.addEventListener("click", e => { if (e.detail === 0) set(get() + dir); });   // 키보드로 누른 click만 (detail 0)
}
