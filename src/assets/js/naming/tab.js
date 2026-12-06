// ===== 코드 추론하기 — 지금 탭 [양손 | 오른손만] (2026-12-06) =====
// 탭은 주소 ?mode=both · ?mode=right. 탭을 바꾸면 페이지를 새로 엶(출제 설정·기록·타이머가 탭마다 따로라서 — 화면의 <a> 링크).
// 주소에 mode가 없으면 이 기기에서 마지막으로 연 탭(chordoven.nameTab), 처음이면 양손.
// 다른 파일보다 먼저 읽혀야 해서(설정 저장 키가 탭마다 다름) settings.js·quiz.js가 이 파일을 불러옴.
import { store } from "../common/storage.js";

const TABS = ["both", "right"];
const asked = new URLSearchParams(location.search).get("mode");
/** 지금 탭 "both" | "right" */
export const TAB = TABS.includes(asked) ? asked : TABS.includes(store.get("nameTab")) ? store.get("nameTab") : "both";
export const BOTH = TAB === "both";
/** DB의 연습 구분 (supabase/schema.sql practice_log.mode): 오른손만은 예전 그대로 "name" */
export const MODE = BOTH ? "name2" : "name";

store.set("nameTab", TAB);
if (asked !== TAB) {
  const u = new URL(location.href);
  u.searchParams.set("mode", TAB);
  history.replaceState(history.state, "", u.pathname + u.search + u.hash);
}
