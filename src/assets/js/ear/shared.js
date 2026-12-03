// ===== 청음 연습 — 여러 화면이 같이 쓰는 것 (컴퓨터 판별, 화면 스크롤) =====
// 2026-12-03 pages/ear.js에서 나눔 (코드는 옮기기만 함). 쓰는 곳: pages/ear.js(코드 ① 화면에 넘김), ear/note*.js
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

