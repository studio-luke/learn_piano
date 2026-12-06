// ===== 청음 연습 — 코드 ①의 큰보표 (SVG로 직접 그림) =====
// 위 화음은 높은음자리표, 베이스는 낮은음자리표에 온음표로 (2026-11-25). 박자·조표·기둥은 없음.
// 음표 머리·임시표·덧줄 자리는 코드 추론하기의 계산(naming/staff.js layout)을 그대로 씀:
//   2도로 붙은 음은 위쪽 머리를 오른쪽으로, 임시표가 여럿이면 겹치지 않게 열을 나눔
//   낮은음자리표는 "한 줄 = 높은음자리표의 같은 자리" — 낮은음자리표 맨 윗줄 A3 = 높은음자리표 맨 윗줄 F5 (12칸 차이)라
//   베이스 음을 12칸 올린 가짜 음으로 계산하고 그림만 아래 보표에 그림
// 위 화음 F3~A5 → 높은음자리표 아래 덧줄 최대 3개(C4 A3 F3), 위 덧줄 1개(A5), 베이스 C2~D♯3 → 낮은음자리표 아래 덧줄 최대 2개(C2)
// 조표 (코드 ② 조 안의 코드 — 2026-11-28): sig를 주면 두 보표에 조표를 그리고, 음표 임시표는 조표와 다를 때만(제자리표 포함).
//   조표 폭만큼 그림을 넓히고 음표를 오른쪽으로 옮김. 낮은음자리표의 조표 자리는 높은음자리표보다 두 칸(3도) 아래
import { layout, ACC_PATH, headPath } from "../naming/staff.js";
import { SHARP_STEPS, FLAT_STEPS, NATURAL_PATH } from "./staff.js";
import { sigAcc } from "./theory.js";
const SIG_X = 40, SIG_W = 9;     // 조표 시작 x, 변화표 하나의 폭 (ear/staff.js와 같음)

const SP = 10, HALF = SP / 2;
const TOP = 37;                  // 높은음자리표 맨 윗줄 (naming/staff.js와 같음)
const W = 130;                   // 그림 폭 (naming/staff.js와 같음 — 음표 머리 x도 같음)
const GAP = 94;                  // 두 보표의 맨 윗줄 사이 — 위 보표 맨 아랫줄 아래 54(E3 머리까지 약 45)
const H = TOP + GAP + 4 * SP + 30;   // 아래 보표 밑에 덧줄 둘(C2) 자리
const X0 = 8;                    // 오선 시작 (왼쪽에 보표를 묶는 세로줄)
const VB_TOP = 18;               // 그림 위쪽 빈 곳을 잘라 냄 (음은 D5까지라 맨 윗줄 위 덧줄이 없음 — 높은음자리표 머리 자리만 남김).
                                 // 폰에서 세로 공간을 아끼려고 (2026-11-25), 음자리표 글자가 조금 넘쳐도 svg overflow: visible

// 베이스 음 → 12칸 위의 가짜 음 (낮은음자리표 자리를 높은음자리표 계산으로)
function lift(n) {
  const L = n.l + 12;
  return { ...n, l: L % 7, oct: n.oct + Math.floor(L / 7), orig: n };
}

/**
 * 큰보표 그리기.
 * @param el     그릴 상자
 * @param upper  위 화음 음 [{ midi, l, a, oct, name }] — 비우면 오선·음자리표만
 * @param bass   베이스 음 (없으면 null)
 * @param cls    음표 색: "" | "good"(정답 — 초록), 또는 음마다 정하는 함수 note → 글자 (코드 추론하기 양손 탭의 "bad" 주황, 2026-12-06)
 */
export function drawGrand(el, upper = [], bass = null, cls = "", sig = null) {
  const sigN = sig ? sig.count : 0, DX = sigN ? sigN * SIG_W + 4 : 0, WW = W + DX;
  // 조표가 있으면 음마다 그릴 임시표를 정함 (조표와 같으면 없음, 조표 글자의 원래 음이면 ♮)
  const withSig = n => (sig ? { ...n, show: n.a === sigAcc(sig, n.l) ? 0 : n.a === 0 ? "n" : n.a } : n);
  const staff = (y0, clef) => {
    let s = "";
    for (let i = 0; i < 5; i++) s += `<line class="st-line" x1="${X0}" x2="${WW}" y1="${y0 + i * SP}" y2="${y0 + i * SP}"/>`;
    if (sigN) {
      const steps = sig.a > 0 ? SHARP_STEPS : FLAT_STEPS, down = clef === "g" ? 0 : 2;
      for (let i = 0; i < sigN; i++) s += `<path class="st-acc" transform="translate(${SIG_X + i * SIG_W + SIG_W / 2},${y0 + (38 - steps[i] + down) * HALF})" d="${ACC_PATH[String(sig.a)]}"/>`;
    }
    // 음자리표 글자의 기준선: 𝄞는 G4 줄(아래에서 둘째 줄). 𝄢는 글자 아래 끝이 기준선이라 넷째 줄 조금 아래에 맞춰야
    // 두 점이 F3 줄(위에서 둘째 줄)을 사이에 둠 (Noto Music으로 확인)
    s += clef === "g" ? `<text class="st-clef" x="${X0 + 3}" y="${y0 + 3 * SP}">𝄞</text>`
      : `<text class="st-clef bass" x="${X0 + 3}" y="${y0 + 3 * SP + 2}">𝄢</text>`;
    return s;
  };
  const clsOf = n => (typeof cls === "function" ? cls(n) : cls);
  const notesSvg = (notes, dy) => {
    if (!notes.length) return "";
    const { heads, accs, ledgers } = layout(notes);
    let s = `<g transform="translate(${DX},0)">`;
    for (const g of ledgers) s += `<line class="st-ledger" x1="${g.x1}" x2="${g.x2}" y1="${g.y + dy}" y2="${g.y + dy}"/>`;
    for (const a of accs) s += `<path class="st-acc ${clsOf(a.note)}" transform="translate(${a.x.toFixed(2)},${a.y + dy})" d="${a.a === "n" ? NATURAL_PATH : ACC_PATH[String(a.a)]}"/>`;
    for (const h of heads) s += `<path class="st-head ${clsOf(h.note)}" fill-rule="evenodd" d="${headPath(h.x, h.y + dy)}"/>`;
    return s + `</g>`;
  };
  let svg = `<svg viewBox="0 ${VB_TOP} ${WW} ${H - VB_TOP}" aria-hidden="true">`;
  svg += `<line class="st-line" x1="${X0}" x2="${X0}" y1="${TOP}" y2="${TOP + GAP + 4 * SP}"/>`;   // 두 보표를 잇는 세로줄
  svg += staff(TOP, "g") + staff(TOP + GAP, "f");
  svg += notesSvg(upper.map(withSig), 0);
  if (bass) svg += notesSvg([lift(withSig(bass))], GAP);   // 임시표는 원래 글자로 정한 뒤 12칸 올림
  svg += `</svg>`;
  el.innerHTML = svg;
}
