// ===== 출제 설정을 바꾸면 다음 문제부터 (2026-12-11) =====
// 랜덤 코드 연습·코드 추론하기가 함께 씀. 예전에는 설정을 바꿀 때마다 바로 새 문제를 냈는데, 청음 연습처럼
// 지금 문제는 그대로 두고 다음 문제부터 새 설정으로 냄 — 문제 S를 매번 다시 읽어 출제하므로 할 일은 알림뿐.
// 알림("다음 문제부터 적용돼요")은 푸는 중인 문제 하나에 한 번만 — 옵션을 연달아 여러 개 바꿀 때 매번 뜨지 않게.
import { t } from "../i18n/index.js";
import { toast } from "../common/dom.js";

/**
 * 설정이 바뀐 뒤 부를 함수를 만듦.
 * @param state        그 페이지 quiz의 state { started, q, locked }
 * @param newQuestion  그 페이지의 newQuestion — 지금 문제가 없을 때만(코드 종류를 다 꺼서 오류가 보이던 중) 바로 다시 냄
 */
export function applyNext(state, newQuestion) {
  let noticed = null;   // 알림을 띄운 문제 (문제 객체가 바뀌면 다시 띄울 수 있음)
  return () => {
    if (!state.started) return;                 // 시작 전: 첫 문제가 새 설정으로 나옴
    if (!state.q) return newQuestion(true);     // 지금 문제가 없음(출제할 수 없다는 안내) → 고친 설정으로 바로
    if (state.locked || noticed === state.q) return;   // 끝난 문제는 다음 문제가 곧 새 설정 · 이 문제에 이미 알림
    noticed = state.q;
    toast(t("settingsNextQ"));
  };
}
