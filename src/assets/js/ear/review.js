// ===== 청음 연습 — 틀린 문제 다시 풀기 (2026-12-06, 규칙은 chordoven-spec.md "청음 연습" 다시 풀기) =====
// 마이페이지 [다시 풀기] → /trainer/ear/?mode=<단계>&review=1 → pages/ear.js가 그 단계의 목록(Account.reviewItems("ear_<단계>"))으로 startReview.
// 틀린 문제는 통째로(spec — 조·음·배치·리듬) 저장해 두었다가(record.js begin) 같은 소리로 다시 냄 — note.js · chord1.js · chord3.js가 nextSpec()으로 받음.
// 랜덤 코드 연습(practice/quiz.js)과 같은 규칙: 남은 문제 중 무작위(바로 앞 문제 제외), 처음 결과로 2번 맞히면 목록에서 빠짐(DB record_attempt도 같은 규칙).
// 그동안 출제 설정은 잠그고 조는 그 문제의 조로 바꿈(저장 안 함 — note-state saveS · chord-settings saveS2), 끝나면 onStop이 저장된 설정으로 되돌림.
import { $, toast } from "../common/dom.js";
import { t } from "../i18n/index.js";
import { trackFeature } from "../common/track.js";

let RV = null;   // { queue: 아직 남은 [{ symbol, spec, hits }], cur: 지금 문제, onStop(done) }
export const reviewing = () => !!RV;

/** 문제 객체 → DB에 넣을 JSON (Set은 { $set: [...] } — 코드 문제의 q.pcs) */
export const encodeSpec = o => JSON.parse(JSON.stringify(o, (k, v) => (v instanceof Set ? { $set: [...v] } : v)));
/** DB의 JSON → 문제 객체 (encodeSpec의 반대) */
export const decodeSpec = o => JSON.parse(JSON.stringify(o), (k, v) => (v && Array.isArray(v.$set) ? new Set(v.$set) : v));

/** 다시 풀기 시작 (items = Account.reviewItems). spec이 없는 문제는 건너뜀 — 풀 문제가 없으면 false */
export function startReview(items, onStop) {
  const queue = (items || []).filter(it => it.spec);
  if (!queue.length) return false;
  trackFeature("review");
  RV = { queue, cur: null, onStop };
  renderReview();
  return true;
}
/** 끝냄 (done = 모두 풀었음) — 설정을 되돌리는 일은 onStop이 */
export function stopReview(done) {
  if (!RV) return;
  const { onStop } = RV;
  RV = null;
  renderReview();
  onStop(done);
  if (done) toast(t("reviewDone"));
}
/** 다음 문제의 spec (풀 문제가 없으면 다시 풀기를 끝내고 null) */
export function nextSpec() {
  const prev = RV.cur;
  if (prev && prev.hits < 2) RV.queue.push(prev);   // 아직 2번 못 맞힌 문제는 목록에 남음
  const choices = RV.queue.length > 1 ? RV.queue.filter(it => it !== prev) : RV.queue;
  RV.cur = choices.length ? choices[Math.floor(Math.random() * choices.length)] : null;
  if (!RV.cur) { stopReview(true); return null; }
  RV.queue.splice(RV.queue.indexOf(RV.cur), 1);
  renderReview();
  return decodeSpec(RV.cur.spec);
}
/** 문제 하나가 끝남 (record.js finish) — 처음 결과로 맞혔으면 +1 */
export function reviewResult(first) {
  if (RV && RV.cur && first) RV.cur.hits++;
  renderReview();
}
/** 조를 그 문제의 것으로 (s = 단음 S 또는 코드 S2, k = { root, minor, atonal }) — 바뀌었으면 true(스케일부터 다시 들려줌) */
export function useKey(s, k) {
  const changed = s.root !== k.root || !!s.minor !== !!k.minor || !!s.atonal !== !!k.atonal;
  Object.assign(s, { root: k.root, minor: !!k.minor, atonal: !!k.atonal });
  return changed;
}

/** 남은 문제 막대 · 출제 설정 잠금 (practice.css .review-bar · .sheet.locked) */
export function renderReview() {
  $("earReviewBar").hidden = !RV;
  if (RV) $("earReviewText").textContent = t("reviewBar", { n: RV.queue.length + (RV.cur && RV.cur.hits < 2 ? 1 : 0) });
  for (const sheet of document.querySelectorAll(".ear-layout .sheet")) {
    sheet.classList.toggle("locked", !!RV);
    sheet.querySelector(".lock-note").hidden = !RV;
    sheet.querySelector(".lock-note").textContent = RV ? t("lockNote") : "";
    sheet.querySelector(".sheet-lock").hidden = !RV;
    // 키보드(Tab)로도 못 바꾸게 — 막만으로는 마우스만 막힘
    for (const el of sheet.children) if (!el.matches(".sheet-head, .lock-note, .sheet-lock")) el.inert = !!RV;
  }
}
/** 처음 한 번 (pages/ear.js — 테스트가 record.js를 거쳐 이 파일을 불러서 화면 연결은 따로) */
export function initReview() {
  // 잠긴 설정을 누름 · [다른 조로 바꾸기](맨 윗줄 — 다시 풀기는 문제마다 조가 정해져 있음) → 안내만
  document.addEventListener("click", e => {
    if (!RV || !e.target.closest(".ear-layout .sheet-lock, #earOtherKey")) return;
    e.preventDefault(); e.stopPropagation();
    toast(t("lockNote"));
  }, true);
  $("earReviewStop").onclick = () => stopReview(false);
}
