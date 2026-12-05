// ===== 청음 연습 — 코드 갈래의 건반 (F2~A4, 눌러서 고르고 함께 듣기 + 정답 표시) =====
// 답을 고르는 건반이 아니에요(답은 키패드). 직접 쳐 보며 비교하는 건반 — 모양은 practice.css .key + naming.css .keyboard.wide.
// 2026-12-04부터 랜덤 코드 연습(코드 잡아보기)과 같이 누르면 골라지고(sel) 다시 누르면 풀림 — 여러 음을 골라 두고
// [눌린 건반 재생]으로 함께 듣기, [지우기]로 모두 풀기(ear/chord1.js). 고를 때 그 음이 한 번 울리고, 다른 건반을 눌러도 앞 음을 끄지 않음.
//   마우스는 누르는 순간, 터치는 손을 뗄 때(10px 넘게 움직이면 스크롤로 봄 — 코드 추론하기와 같음)
// 정답을 확인하면 위 화음의 구성음(베이스 제외 — 건반 범위 안의 것만)에 초록 점(ans — 랜덤 코드 연습의 정답 표시와 같음)
// (2026-11-25 ~ 2026-12-03: 누르는 동안만 울리는 건반, 정답은 건반을 칠해서 보였음)
import { Engine } from "../core/engine.js";

export const KB_LOW = 41, KB_HIGH = 69;   // F2 ~ A4 — 흰 건반 17개 (2026-12-04 한 옥타브 내림, 예전 F3~A5 — 위 화음 음역 F3~D5에 맞췄던 것)

/**
 * 건반 만들기.
 * @param kb  건반 상자 (.keyboard.wide)
 * @param on  { toggle(midi, selected) 건반을 눌러 고르거나 풀었을 때 }
 * @returns { selected: 고른 건반(MIDI 번호 집합), toggle(midi), clear(), draw(notes), flash(midi), hold(midi, on) }
 */
export function makeChordKeys(kb, on) {
  const keyEls = new Map();
  const whites = [];
  for (let m = KB_LOW; m <= KB_HIGH; m++) if (Engine.WHITE.includes(m % 12)) whites.push(m);
  kb.style.setProperty("--whites", whites.length);
  let whiteIndex = 0;
  for (let m = KB_LOW; m <= KB_HIGH; m++) {
    const white = Engine.WHITE.includes(m % 12);
    const el = document.createElement("div");
    el.className = "key " + (white ? "white" : "black");
    el.dataset.midi = m;
    el.innerHTML = `<span class="lbl">${m % 12 === 0 ? "C" + (m / 12 - 1) : ""}</span>`;
    if (white) whiteIndex++;
    else el.style.left = `calc(100% / var(--whites) * ${whiteIndex} - 100% / var(--whites) * 0.33)`;
    kb.appendChild(el);
    keyEls.set(m, el);
  }
  const selected = new Set();
  const paint = () => { for (const [m, el] of keyEls) el.classList.toggle("sel", selected.has(m)); };
  /** 고르기 ↔ 풀기 (화면 건반·MIDI 건반이 같이 씀) */
  function toggle(m) {
    if (!keyEls.has(m)) return;
    const now = !selected.has(m);
    if (now) selected.add(m); else selected.delete(m);
    paint();
    on.toggle(m, now);
  }
  let pending = null;      // 터치: 누른 건반 (손을 뗄 때 고름)
  kb.addEventListener("pointerdown", e => {
    const el = e.target.closest(".key"); if (!el) return;
    if (e.pointerType === "mouse") { if (e.button === 0) { e.preventDefault(); toggle(+el.dataset.midi); } return; }
    pending = { id: e.pointerId, midi: +el.dataset.midi, x: e.clientX, y: e.clientY };
  });
  kb.addEventListener("pointermove", e => {
    if (pending && e.pointerId === pending.id && Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > 10) pending = null;
  });
  kb.addEventListener("pointerup", e => {
    if (e.pointerType === "mouse" || !pending || e.pointerId !== pending.id) return;
    const p = pending; pending = null;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const key = el && el.closest(".key");
    if (key && +key.dataset.midi === p.midi) { e.preventDefault(); toggle(p.midi); }
  });
  kb.addEventListener("pointercancel", () => { pending = null; });

  return {
    selected, toggle,
    /** 고른 건반을 모두 풀기 (소리는 페이지가) */
    clear() { selected.clear(); paint(); },
    /** 정답 표시: notes의 건반에 초록 점, 나머지는 지움 */
    draw(notes = []) {
      const ans = new Set(notes.map(n => n.midi));
      for (const [m, el] of keyEls) el.classList.toggle("ans", ans.has(m));
    },
    /** 누르는 동안 칠하기 (MIDI 건반) */
    hold(midi, down) { keyEls.get(midi)?.classList.toggle("ref", down); },
    /** 잠깐 칠하기 (소리에 맞춰) */
    flash(midi, ms = 250) {
      const el = keyEls.get(midi); if (!el) return;
      el.classList.add("ref");
      setTimeout(() => el.classList.remove("ref"), ms);
    },
  };
}
