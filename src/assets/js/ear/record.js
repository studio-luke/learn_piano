// ===== 청음 연습 — 연습 기록 (2026-12-06, 규칙은 chordoven-spec.md "청음 연습" 기록) =====
// 문제 하나의 결과를 모아 두었다가 문제가 끝날 때(맞힘·정답 확인) 한 번 보냄 → Account.recordEar → DB practice_log (mode "ear_<단계>").
//   정답 = 틀린 입력도 [정답]·[정답(1개)]도 없이 끝까지 맞힘. 기준음을 끈 문제의 첫 오답(기회)은 부르는 쪽이 miss()를 안 부름.
//   오답일 때 answer: 모든 단계(맞힐 칸이 하나여도, 2026-12-06) "맞힌 칸/전체 · #자리 정답→입력, …" — 틀린 칸마다 그 칸의 첫 오답만, 앞에서부터 10칸까지, 넘으면 "(+n)"
//   (2026-12-06 — 전에는 첫 오답 입력 하나뿐이라 어느 자리를 무엇으로 틀렸는지 몰랐음). 자리 = symbol의 몇 번째 음·코드(1부터)
//   끝나지 않은 문제(단계를 바꿈·페이지를 닫음)는 기록하지 않음 — 새 문제의 begin()이 덮어씀.
//   틀린 문제는 문제 전체(spec)도 보내 다시 풀기 목록에 넣음 (2026-12-06, ear/review.js). 다시 풀기 중이면 review로 보내고 맞힌 횟수를 셈
// 단음 화면(note.js · note-dictation.js)과 코드 화면(chord1.js)이 같이 씀 — 한 번에 한 문제뿐이라 상태도 하나.
import { Account } from "../account/account.js";
import { reviewing, reviewResult, encodeSpec } from "./review.js";

const MAX_SLOTS = 10;   // 틀린 칸을 몇 칸까지 적을지 (answer 200자 안에 들게 — 코드 이름이 길어도 칸당 약 18자)
const ANSWER_MAX = 200;   // DB record_attempt의 청음 answer 글자 수 (account.js recordEar도 200에서 자름)
const GOT_MAX = 16;    // 입력 하나의 글자 수 (코드 이름을 길게 친 경우)
const SPEC_MAX = 12000;   // spec 글자(JSON) 바이트 수 — DB는 jsonb로 청음 32KB까지 받고 jsonb는 글자의 약 2배(2026-12-06 잼). 넘으면 spec 없이(다시 풀기 목록에만 안 들어감)
// 지금 문제 { level, quality, symbol, total, slots: 칸마다 symbol 토큰 번호, idx: 지금 칸, bad: 첫 오답 입력(없으면 null),
//            misses: 틀린 칸 [{ pos, exp, got }], clean: 틀림 없이 맞힌 칸 수, itemBad, shown, spec: 문제 전체(JSON) }
let R = null;

/**
 * 새 문제. slots = 맞힐 칸마다 symbol("조:음 음 …", 코드 ①②는 코드 이름 하나)의 몇 번째 토큰인지(0부터) — 생략하면 첫 오답 입력만(지금은 모든 단계가 넘김)
 * spec = 같은 문제를 다시 낼 수 있는 문제 전체(조·음·배치·리듬) — 지금 모양 그대로 떠 둠(풀면서 바뀌는 값이 섞이지 않게). 다시 풀기 중엔 필요 없음
 */
export function begin(level, quality, symbol, slots = null, spec = null) {
  let sp = spec && !reviewing() ? encodeSpec(spec) : null;
  if (sp && new TextEncoder().encode(JSON.stringify(sp)).length > SPEC_MAX) sp = null;
  R = { level, quality, symbol, slots, total: slots ? slots.length : 1, idx: 0, bad: null, misses: [], clean: 0, itemBad: false, shown: false, spec: sp };
}
/** 오답으로 치는 입력 하나 (answer = 그때 입력한 글자, exp = 그 칸의 정답 글자 — 생략하면 symbol의 그 자리) — 칸마다 첫 오답만 남김 */
export function miss(answer, exp) {
  if (!R) return;
  if (R.bad == null) R.bad = answer;
  if (R.slots && !R.itemBad) {
    const k = R.slots[R.idx], toks = R.symbol.slice(R.symbol.indexOf(":") + 1).split(" ");
    R.misses.push({ pos: k + 1, exp: exp ?? toks[k], got: String(answer).slice(0, GOT_MAX) });
  }
  R.itemBad = true;
}
/** 칸 하나가 끝남 (shown = [정답(1개)]로 본 칸) — 마지막 칸은 finish()로 */
export function item(shown = false) {
  if (!R) return;
  if (shown) R.shown = true; else if (!R.itemBad) R.clean++;
  R.itemBad = false;
  R.idx++;
}
/** 여러 칸 문제의 answer 글자 (순수 함수 — 테스트용으로 내보냄) */
export function multiAnswer(clean, total, misses) {
  const head = `${Math.min(clean, total)}/${total}`;
  const parts = [];
  for (const m of misses.slice(0, MAX_SLOTS)) {
    const p = `#${m.pos} ${m.exp}→${m.got}`;
    // 긴 코드 이름이 이어지면 10칸 전에도 멈춤 — 뒤의 "(+n)"이 잘리지 않게 ANSWER_MAX보다 조금 짧게
    if (head.length + 3 + [...parts, p].join(", ").length > ANSWER_MAX - 8) break;
    parts.push(p);
  }
  const more = misses.length > parts.length ? ` (+${misses.length - parts.length})` : "";
  return parts.length ? `${head} · ${parts.join(", ")}${more}` : head;
}
/** 문제가 끝남 (shown = [정답]·[정답(1개)]로 끝남) → 기록을 보냄 */
export function finish(shown = false) {
  if (!R) return;
  item(shown);
  const first = R.bad == null && !R.shown;
  const answer = R.slots ? multiAnswer(R.clean, R.total, R.misses) : R.bad ?? "";
  Account.recordEar(R.level, { quality: R.quality, symbol: R.symbol, first, answer, review: reviewing(), spec: R.spec });
  if (reviewing()) reviewResult(first);
  R = null;
}
