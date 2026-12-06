// ===== 청음 연습 — 단음 출제 설정 화면 (조성·조성 없이·조 밖의 음·재생 속도·맞힐 음 개수·최소 박자·마디 수·BPM·받아쓸 것·개연성) =====
// 2026-12-03 pages/ear.js에서 나눔 (코드는 옮기기만 함). 값은 note-state.js S, 화면은 trainer/ear/index.html #sheetNote
import { $ } from "../common/dom.js";
import { setSignature } from "./staff.js";
import { chord2OtherKey } from "./chord1.js";
import { KEY_ROOTS, signature, otherKey, sameRoot } from "./theory.js";
import { bpmStepButton } from "./shared.js";
import { N, S, atonal, ctx, isNoteMode, key, keyLabel, melodic, saveS } from "./note-state.js";
import { newQuestion, renderNoteButtons } from "./note.js";

const CHANCES = ["high", "mid", "low", "random"];   // 멜로디 개연성 슬라이더 칸 순서 (S.chance 값)
export function renderSettings() {
  $("earRoot").innerHTML = KEY_ROOTS[S.minor ? "minor" : "major"].map(r => `<option value="${r}"${r === S.root ? " selected" : ""}>${r}</option>`).join("");
  $("earMode").textContent = S.minor ? "minor" : "Major";
  $("earMode").setAttribute("aria-pressed", String(S.minor));
  $("earChrom").checked = S.chromatic;
  $("earTonicEach").checked = S.tonicEach;
  // 조성 없이 연습하기 (③만): 켜면 조성·조 밖의 음 포함·문제마다 기준음 재생을 회색으로 끔 (값은 남겨 둠 — 끄면 그대로)
  const at = atonal();
  $("earAtonal").hidden = ctx.mode !== "note3";
  $("earAtonal").setAttribute("aria-pressed", String(at));
  $("earRoot").disabled = $("earMode").disabled = $("earChrom").disabled = $("earTonicEach").disabled = at;
  $("earOtherKey").hidden = at;
  // 단음 ②만: 멜로디 재생 속도(슬라이더)·맞힐 음 개수
  $("earMelodyOpts").hidden = !melodic();
  $("earSpeed").value = S.speed;
  $("earSpeed").style.setProperty("--p", (S.speed / 3 * 100) + "%");   // 슬라이더에서 손잡이 왼쪽을 칠함
  [...$("earSpeedLabels").children].forEach((el, i) => el.classList.toggle("on", i === S.speed));
  $("earCount1").checked = S.count === 1; $("earCount2").checked = S.count === 2;
  // 단음 ③만: 최소 박자(슬라이더 0·1·2 = 4분·8분·16분)·마디 수
  // ③만: BPM(조성 오른쪽) · 최소 박자·마디 수 · 받아쓸 것·멜로디 개연성. 두 번째 구분선은 ②·③ (옵션 묶음이 둘 있을 때)
  $("earRhythmOpts").hidden = $("earDictOpts").hidden = $("earBpmOpt").hidden = ctx.mode !== "note3";
  $("earSep2").hidden = !melodic() && ctx.mode !== "note3";
  const mi = [4, 2, 1].indexOf(S.min);
  $("earMin").value = mi;
  $("earMin").style.setProperty("--p", (mi / 2 * 100) + "%");
  [...$("earMinLabels").children].forEach((el, i) => el.classList.toggle("on", i === mi));
  $("earBars1").checked = S.bars === 1; $("earBars2").checked = S.bars === 2;
  $("earBpm").value = S.bpm;
  for (const w of ["Both", "Pitch", "Rhythm"]) $("earWrite" + w).checked = S.write === w.toLowerCase();
  const ci = Math.max(0, CHANCES.indexOf(S.chance));
  $("earChance").value = ci;
  $("earChance").style.setProperty("--p", (ci / 3 * 100) + "%");
  [...$("earChanceLabels").children].forEach((el, i) => el.classList.toggle("on", i === ci));
  if (isNoteMode()) $("earKeyName").textContent = keyLabel();
  $("earKeyNowLabel").hidden = isNoteMode() && atonal();   // 조성 없이: "조" 없이 "조성 없음"만   // 코드 ②는 자기 조를 씀 (ear/chord1.js)
  setSignature(signature(key()));
}
/** 조를 바꿈 → 저장, 화면, 시작한 뒤라면 스케일부터 다시 들려주고 새 문제 */
export function keyChanged() {
  saveS();
  renderSettings();
  if (N.phase !== "idle") newQuestion(true);
}
$("earRoot").onchange = e => { S.root = e.target.value; keyChanged(); };
$("earMode").onclick = () => { S.minor = !S.minor; S.root = sameRoot(S.root, S.minor); keyChanged(); };
$("earOtherKey").onclick = () => { if (/^chord[234]$/.test(ctx.mode)) { chord2OtherKey(); return; } S.root = otherKey(key()).root; keyChanged(); };
// 조 밖의 음은 다음 문제부터 (지금 문제는 그대로)
$("earChrom").onchange = e => { S.chromatic = e.target.checked; saveS(); };
// 조성 없이 연습하기: 바꾸면 조를 바꿨을 때처럼 (시작한 뒤라면 새 문제)
$("earAtonal").onclick = () => { S.atonal = !S.atonal; keyChanged(); renderNoteButtons(); };
// 문제마다 기준음 재생도 다음 문제부터
$("earTonicEach").onchange = e => { S.tonicEach = e.target.checked; saveS(); };
// 멜로디 재생 속도: 다음에 들려줄 때부터 (지금 문제의 다시 듣기에도), 맞힐 음 개수: 다음 문제부터
export const setSpeed = v => { S.speed = v; saveS(); renderSettings(); };
$("earSpeed").oninput = e => setSpeed(+e.target.value);
[...$("earSpeedLabels").children].forEach((el, i) => { el.onclick = () => setSpeed(i); });
for (const n of [1, 2]) $("earCount" + n).onchange = () => { S.count = n; saveS(); };
// 단음 ③: 최소 박자·마디 수 — 바꾸면 새 예시 (지금은 악보 미리보기만)
export const setMin = i => { S.min = [4, 2, 1][i]; saveS(); renderSettings(); };   // 다음 문제부터
$("earMin").oninput = e => setMin(+e.target.value);
[...$("earMinLabels").children].forEach((el, i) => { el.onclick = () => setMin(i); });
for (const n of [1, 2]) $("earBars" + n).onchange = () => { S.bars = n; saveS(); };   // 다음 문제부터
// BPM: 40~160 (처음 60). 바꾸면 다음에 들려줄 때부터
export const BPM_MIN = 40, BPM_MAX = 160;
export const setBpm = v => { S.bpm = Math.max(BPM_MIN, Math.min(BPM_MAX, Math.round(+v) || 60)); saveS(); renderSettings(); };
$("earBpm").onchange = e => setBpm(e.target.value);
// [−]·[+]: 누르면 1씩, 꾹 누르면 10단위로 (ear/shared.js bpmStepButton — 코드 ③·④와 같이 씀)
bpmStepButton($("earBpmDown"), -1, () => S.bpm, setBpm);
bpmStepButton($("earBpmUp"), 1, () => S.bpm, setBpm);
// 받아쓸 것: 다음 문제부터
for (const w of ["Both", "Pitch", "Rhythm"]) $("earWrite" + w).onchange = () => { S.write = w.toLowerCase(); saveS(); };
// 멜로디 개연성 (슬라이더 칸 0~3 = 높음 · 중간 · 낮음 · 랜덤): 다음 문제부터
const setChance = i => { S.chance = CHANCES[i]; saveS(); renderSettings(); };
$("earChance").oninput = e => setChance(+e.target.value);
[...$("earChanceLabels").children].forEach((el, i) => { el.onclick = () => setChance(i); });

