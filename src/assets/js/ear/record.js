// ===== 청음 연습 — 연습 기록 (2026-12-06, 규칙은 chordoven-spec.md "청음 연습" 기록) =====
// 문제 하나의 결과를 모아 두었다가 문제가 끝날 때(맞힘·정답 확인) 한 번 보냄 → Account.recordEar → DB practice_log (mode "ear_<단계>").
//   정답 = 틀린 입력도 [정답]·[정답(1개)]도 없이 끝까지 맞힘. 기준음을 끈 문제의 첫 오답(기회)은 부르는 쪽이 miss()를 안 부름.
//   오답일 때 answer: 칸이 하나면 첫 오답 입력(없으면 "" = 정답 확인), 여럿(멜로디·진행)이면 "맞힌 칸/전체 · 첫 오답".
//   끝나지 않은 문제(단계를 바꿈·페이지를 닫음)는 기록하지 않음 — 새 문제의 begin()이 덮어씀.
// 단음 화면(note.js · note-dictation.js)과 코드 화면(chord1.js)이 같이 씀 — 한 번에 한 문제뿐이라 상태도 하나.
import { Account } from "../account/account.js";

let R = null;   // 지금 문제 { level, quality, symbol, total, bad: 첫 오답 입력(없으면 null), clean: 틀림 없이 맞힌 칸 수, itemBad, shown }

/** 새 문제. total = 맞힐 칸 수 (음 하나·코드 하나면 1) */
export function begin(level, quality, symbol, total = 1) {
  R = { level, quality, symbol, total, bad: null, clean: 0, itemBad: false, shown: false };
}
/** 오답으로 치는 입력 하나 (answer = 그때 입력한 글자) */
export function miss(answer) {
  if (!R) return;
  R.itemBad = true;
  if (R.bad == null) R.bad = answer;
}
/** 칸 하나가 끝남 (shown = [정답(1개)]로 본 칸) — 마지막 칸은 finish()로 */
export function item(shown = false) {
  if (!R) return;
  if (shown) R.shown = true; else if (!R.itemBad) R.clean++;
  R.itemBad = false;
}
/** 문제가 끝남 (shown = [정답]·[정답(1개)]로 끝남) → 기록을 보냄 */
export function finish(shown = false) {
  if (!R) return;
  item(shown);
  const first = R.bad == null && !R.shown;
  const tail = R.bad ?? "";
  const answer = R.total > 1 ? `${Math.min(R.clean, R.total)}/${R.total}${tail ? " · " + tail : ""}` : tail;
  Account.recordEar(R.level, { quality: R.quality, symbol: R.symbol, first, answer });
  R = null;
}
