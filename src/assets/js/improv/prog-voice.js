// ===== 8마디 코드 진행 만들기 — [들어보기]의 보이싱 (순수 함수, tests/improv.test.js) =====
// 2026-12-12. 청음 코드 ④의 "자리바꿈 허용" 배치(ear/chords.js makeChordOf·makeSlashOf — 왼손 베이스 + 오른손 위 화음)를 쓰고,
// 코드마다 후보를 여럿 뽑아 앞 코드에서 가장 덜 움직이는 것을 고름(보이스 리딩 — 청음 ③④ ear/chord3.js moveCost와 같은 셈, 후보는 더 많이).
//   - 7alt는 청음 쪽에 배치 규칙이 없어서 7(♭9,♭13)으로 울림
//   - 분수코드에 텐션이 붙은 것(청음 분수코드는 텐션 없음)은 텐션 코드로 배치한 뒤 베이스만 그 음으로 바꿈
import { parse } from "../core/naming.js";
import { makeChordOf, makeSlashOf, BASS_LOW, BASS_HIGH } from "../ear/chords.js";

const TRIES = 40;          // 코드마다 배치 후보 수
const BASS_WEIGHT = 0.5;   // 베이스가 움직인 거리는 위 화음의 반만 셈
const mod12 = n => ((n % 12) + 12) % 12;

/** 위 화음 움직임 (맨 위 음은 2배) — ear/chord3.js moveCost와 같은 셈 */
function moveCost(from, to) {
  if (!from) return 0;
  return from.upper.reduce((a, m) => a + Math.min(...to.upper.map(x => Math.abs(x - m))), 0)
    + Math.abs(to.upper.at(-1) - from.upper.at(-1)) + BASS_WEIGHT * Math.abs(to.bass - from.bass);
}

/** 코드 하나의 배치 후보 하나 → { bass, upper } (MIDI 번호, 위 화음은 낮은 음부터) 또는 null */
function voiceOnce(q, rnd) {
  const tens = q.alt ? ["b9", "b13"] : q.tens;
  if (q.bass && !tens.length) {
    const b = parse(q.bass).root;
    const tone = q.tones.find(t => t.pc === q.bassPc);
    const v = makeSlashOf({ inv: true }, q.type, q.root, b, tone ? tone.deg : null, q.slash === "hybrid", rnd);
    if (v) return { bass: v.bass.midi, upper: v.upper.map(n => n.midi) };
  }
  const v = makeChordOf({ inv: true, fixTens: tens }, q.type, q.root, rnd);
  if (!v) return null;
  let bass = v.bass.midi;
  if (q.bass) {   // 베이스 음 자리: C2~D♯3 안에서 낮은 쪽 또는 (들어가면)한 옥타브 위
    bass = BASS_LOW + mod12(q.bassPc - BASS_LOW);
    if (bass + 12 <= BASS_HIGH && rnd() < 0.5) bass += 12;
  }
  return { bass, upper: v.upper.map(n => n.midi) };
}

/** 배치를 못 만들면(거의 없음): 베이스 + 구성음을 C4부터 차례로 쌓음 */
function fallback(q) {
  const pcs = [...new Set(q.tones.map(t => t.pc))];
  let m = 59;
  const upper = pcs.map(pc => (m = m + (mod12(pc - m) || 12)));
  return { bass: BASS_LOW + mod12((q.bassPc ?? q.rootPc) - BASS_LOW), upper };
}

/**
 * 진행 전체의 배치.
 * @param p    progression.js generateProgression의 결과(또는 prog-edit.js로 고친 것)
 * @returns [[{ bass, upper }] × 8] — p.bars와 같은 모양
 */
export function voiceProgression(p, rnd = Math.random) {
  let prev = null;
  return p.bars.map(bar => bar.map(c => {
    let best = null, bestCost = Infinity;
    for (let k = 0; k < TRIES; k++) {
      const v = voiceOnce(c.q, rnd);
      if (!v) continue;
      const cost = moveCost(prev, v);
      if (cost < bestCost) { best = v; bestCost = cost; }
    }
    prev = best || fallback(c.q);
    return prev;
  }));
}
