// ===== 청음 연습 — 멜로디 밑에 깔 코드 진행 (단음 ③ 멜로디 개연성 높음·중간·낮음, 순수 함수 → tests/ear.test.js) =====
// 2026-12-03 ear/harmony.js에서 나눔 (코드는 옮기기만 했고 출제 결과는 그대로). 쓰는 곳: harmony.js(멜로디), 규칙 요약은 harmony.js 머리 주석 1)·2)
// 코드 모양: { root, type, tones: [{l,a}], pcs: Set, avoid: Set(pc), name } + 모달 코드는 src(빌려 온 음계), chromatic(조 밖 코드), degree(도수)
import { keyNotes, pcOf } from "./theory.js";

/** 가중치대로 하나 고르기 (harmony.js 멜로디도 씀) — 가중치 합이 0이면 null */
export function weighted(items, ws, rnd) {
  const total = ws.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return null;
  let r = rnd() * total;
  for (let i = 0; i < items.length; i++) { r -= ws[i]; if (r < 0) return items[i]; }
  return items[items.length - 1];
}

// ---------- 코드 ----------
// 코드 종류: 구성음 [반음, 글자 차이] (근음부터)
const TYPES = {
  M7: [[0, 0], [4, 2], [7, 4], [11, 6]],
  "7": [[0, 0], [4, 2], [7, 4], [10, 6]],
  m7: [[0, 0], [3, 2], [7, 4], [10, 6]],
  m7b5: [[0, 0], [3, 2], [6, 4], [10, 6]],
  "7sus4": [[0, 0], [5, 3], [7, 4], [10, 6]],
  mM7: [[0, 0], [3, 2], [7, 4], [11, 6]],
  dim7: [[0, 0], [3, 2], [6, 4], [9, 6]],
};
export const TYPE_NAMES = { M7: "M7", "7": "7", m7: "m7", m7b5: "m7(♭5)", "7sus4": "7sus4", mM7: "mM7", dim7: "°7" };

/** 근음 { l, a }에서 반음 semis·글자 letters만큼 위의 음 철자 */
function above(root, semis, letters) {
  const l = (root.l + letters) % 7;
  const want = (pcOf(root) + semis) % 12;
  let a = want - pcOf({ l, a: 0 });
  if (a > 6) a -= 12;
  if (a < -6) a += 12;
  return { l, a };
}

/**
 * 코드 하나 만들기.
 * @param root   근음 { l, a }
 * @param type   TYPES의 이름
 * @param avoid  어보이드 노트 (근음에서 반음 수 목록)
 * @returns { root, type, tones: [{l,a}], pcs: Set, avoid: Set(pc), name }
 */
function chord(root, type, avoid = []) {
  const tones = TYPES[type].map(([s, k]) => above(root, s, k));
  const name = "CDEFGAB"[root.l] + (root.a > 0 ? "♯".repeat(root.a) : "♭".repeat(-root.a)) + TYPE_NAMES[type];
  return { root, type, tones, pcs: new Set(tones.map(pcOf)), avoid: new Set(avoid.map(s => (pcOf(root) + s) % 12)), name };
}

// 빌려 온 음계 (2026-11-25 — C장조 Fm7·A♭M7 위에 B♮가 나오던 버그): 모달 코드는 빌려 온 조·선법의 음계로
// 멜로디 음을 고름 (notesFor). 으뜸음에서의 반음 — 글자는 으뜸음부터 차례로
const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],      // 같은 으뜸음 장조 (단조의 IM7 피카르디)
  minor: [0, 2, 3, 5, 7, 8, 10],      // 같은 으뜸음 자연단음계 (장조의 IVm7·IVmM7·♭VIM7·♭VII7)
  dorian: [0, 2, 3, 5, 7, 9, 10],     // 도리안 (단조의 IIm7·IV7 — 6음이 반음 높음)
  phrygian: [0, 1, 3, 5, 7, 8, 10],   // 프리지안 (단조의 ♭IIM7 나폴리 — 2음이 반음 낮음)
};
/** 조의 으뜸음에서 선법 mode의 음계 7음 {l, a} */
function modeScale(key, mode) {
  const tonic = keyNotes(key).scale[0];
  return MODES[mode].map((semis, i) => above(tonic, semis, i));
}
/** 모달 코드 표시: 멜로디를 고를 음계를 붙임 */
const borrowed = (key, c, mode) => ({ ...c, chromatic: true, src: modeScale(key, mode) });

// 다이아토닉 코드 (도수 1~6): [종류, 어보이드(반음)] — 2026-11-24 (IIm7의 13은 어보이드가 아님)
const DIATONIC = {
  major: { 1: ["M7", [5]], 2: ["m7", []], 3: ["m7", [1, 8]], 4: ["M7", []], 5: ["7", [5]], 6: ["m7", [8]] },
  minor: { 1: ["m7", [8]], 2: ["m7b5", [1]], 3: ["M7", [5]], 4: ["m7", []], 5: ["7", [5]], 6: ["M7", []] },
};

// 단조의 도리안(가락단음계) 코드 — 4도의 IV7, 6도의 VIm7(♭5)도 다이아토닉 (2026-11-28, 청음 코드 ②·코드 초견과 같음).
// "조 밖의 음 포함"을 꺼도 나옴(화성단음계의 V7처럼). 멜로디는 도리안 음계(Am에서는 F 대신 F♯)에서 고름
const DORIAN_IV7 = 0.2, DORIAN_VI = 0.15;   // 4도·6도 자리 중 바꾸는 몫

/** 조의 d도 다이아토닉 코드 (단조 5도는 V7 · 가끔 자연단음계 Vm7, 5도는 가끔 7sus4, 단조 4도·6도는 가끔 IV7 · VIm7(♭5)) */
function diatonic(key, d, rnd) {
  const { scale } = keyNotes(key);
  const mode = key.minor ? "minor" : "major";
  let [type, avoid] = DIATONIC[mode][d];
  let root = scale[d - 1];
  if (d === 5) {
    const r = rnd();
    if (key.minor && r < 0.3) { type = "m7"; avoid = [1, 8]; }        // v — 자연단음계
    else if (r > 0.75) { type = "7sus4"; avoid = [4]; }              // V7sus4 — 3음이 어보이드
  }
  if (key.minor && d === 4 && rnd() < DORIAN_IV7) return { ...chord(root, "7", [5]), src: modeScale(key, "dorian"), degree: d };   // IV7
  if (key.minor && d === 6 && rnd() < DORIAN_VI) return { ...chord(above(scale[0], 9, 5), "m7b5", [1]), src: modeScale(key, "dorian"), degree: d };   // VIm7(♭5)
  return { ...chord(root, type, avoid), degree: d };
}

// 머니코드 패턴 (도수) — 코드 초견 improv/grammar/next-chord.js PATTERNS의 난이도 0·1 목록에서 1~6도만인 것 (7도가 든 단조 패턴은 뺌)
const MONEY = {
  major: ["1-5-6-4", "6-4-1-5", "1-6-4-5", "1-6-2-5", "4-5-3-6", "2-5-1", "3-6-2-5", "4-5-6", "1-5-6-3-4-1-4-5", "1-5-6-1-4-1-2-5",
    "4-3-2-1", "1-5-6-3", "4-1-2-5", "6-2-5-1", "2-5-1-6", "2-4-6-5", "6-3-4-1", "4-2-6-5", "6-4-2-5"],
  minor: ["2-5-1", "4-5-1", "1-3-4-5"],
};
// 단조는 장조 패턴도 같은 도수로 씀 (코드 초견과 같음)
MONEY.minor.push(...MONEY.major);

/** 몇 마디·개연성 → 코드 개수 (높음 마디당 1 · 중간 2 · 낮음 4) */
export const PER_BAR = { high: 1, mid: 2, low: 4 };

/**
 * 코드 진행 만들기.
 * @param n          코드 개수
 * @param chromatic  "조 밖의 음 포함" — 켜면 끼워 넣기·모달 인터체인지
 * @returns [chord × n]
 */
export function makeProgression(key, n, chromatic = false, rnd = Math.random) {
  // 조 밖의 음을 허용하면 조 밖 코드가 하나 이상 들어간 진행만 (2026-11-25 — 개연성 높음·중간에서 코드가 적어
  // 조 밖 코드가 거의 안 나오던 문제). 맞을 때까지 진행부터 다시 뽑아서 끼워 넣기 종류의 비율은 그대로.
  // 끝내 못 만들면(단조 + 코드 하나처럼 끼워 넣을 자리가 없을 때) 마지막 진행을 그대로
  let prog;
  for (let tries = 0; tries < 80; tries++) {
    prog = diatonicProgression(key, n, rnd);
    if (!chromatic) return prog;
    insertChromatic(key, prog, rnd);
    if (prog.some(c => c.chromatic)) return prog;
  }
  return prog;
}

/** 머니코드 패턴에서 n개를 이어서 (다이아토닉만) */
function diatonicProgression(key, n, rnd) {
  const pats = MONEY[key.minor ? "minor" : "major"];
  const degs = pats[Math.floor(rnd() * pats.length)].split("-").map(Number);
  const start = rnd() < 0.6 ? 0 : Math.floor(rnd() * degs.length);   // 패턴 처음부터를 더 많이
  return Array.from({ length: n }, (_, i) => diatonic(key, degs[(start + i) % degs.length], rnd));
}

/**
 * 조 밖의 코드 끼워 넣기 (2026-11-24 — 끼워넣기 방식). 앞 자리를 바꾸는 방식이라 코드 개수는 그대로:
 *   - 세컨더리 도미넌트: x 앞 자리를 V7/x로 (x가 m7(♭5)·°7이 아니고, V7/x가 원래 다이아토닉 V7이 아닐 때)
 *   - 리딩톤 디미니시드: x 앞 자리를 x 근음 반음 아래의 °7로
 *   - Related II–V: x 앞 두 자리를 IIm7(x가 단조 코드면 IIm7(♭5)) – V7/x로
 *   - 모달 인터체인지(장조): IV → IVm7·IVmM7, VI → ♭VIM7, V → ♭VII7 · ♭VII7sus4
 * 한 번에 조 밖 코드가 하나도 안 생기기도 함 (확률) — makeProgression이 생길 때까지 다시 뽑음
 */
function insertChromatic(key, prog, rnd) {
  const { scale } = keyNotes(key);
  if (prog.length === 1) return singleChord(key, scale[0], prog, rnd);
  for (let i = prog.length - 1; i >= 1; i--) {
    const x = prog[i];
    if (x.chromatic || prog[i - 1].chromatic || x.type === "m7b5" || x.type === "dim7") continue;
    const r = rnd();
    if (r < 0.28) {
      const v = chord(above(x.root, 7, 4), "7", [5]);
      if (pcOf(v.root) !== pcOf(scale[4]) || key.minor) prog[i - 1] = { ...v, chromatic: true };   // V7/x (원래 V7이면 그대로)
    } else if (r < 0.4) {
      prog[i - 1] = { ...chord(above(x.root, 11, 6), "dim7"), chromatic: true };                  // °7 (x 반음 아래)
    } else if (r < 0.55 && i >= 2 && !prog[i - 2].chromatic) {
      const minorTarget = x.type === "m7" || x.type === "mM7";
      prog[i - 2] = { ...chord(above(x.root, 2, 1), minorTarget ? "m7b5" : "m7", minorTarget ? [1] : []), chromatic: true };   // Related II
      prog[i - 1] = { ...chord(above(x.root, 7, 4), "7", [5]), chromatic: true };                                             // V7/x
      i--;
    }
  }
  if (!key.minor) prog.forEach((c, i) => {
    if (c.chromatic || rnd() >= 0.3) return;
    if (c.degree === 4) prog[i] = { ...borrowed(key, chord(c.root, rnd() < 0.5 ? "m7" : "mM7"), "minor"), degree: 4 };   // IVm7 · IVmM7
    else if (c.degree === 6) prog[i] = borrowed(key, chord(above(scale[0], 8, 5), "M7"), "minor");                       // ♭VIM7
    else if (c.degree === 5) prog[i] = borrowed(key, rnd() < 1 / 3 ? chord(above(scale[0], 10, 6), "7sus4", [4])            // ♭VII7sus4 (2026-11-28, ♭VII7의 절반)
      : chord(above(scale[0], 10, 6), "7", [5]), "minor");                                                                // ♭VII7
  });
}

// 코드 하나(1마디 · 개연성 높음)는 끼워 넣을 앞 자리가 없어서, 그 코드를 같은 근음의 세컨더리 도미넌트나
// 모달 인터체인지 코드로 바꿈 (2026-11-25). 도수별 후보 [반음(으뜸음부터), 글자, 종류, 어보이드] —
// 5도(V7은 이미 화성단음계)·6도는 후보가 없어서 makeProgression이 진행을 다시 뽑음
const MINOR_SINGLE = {
  1: [[0, 0, "M7", [5], 1, "major"], [0, 0, "7", [5]]],                              // IM7(피카르디) · I7(V7/iv)
  2: [[2, 1, "m7", [], 1, "dorian"], [2, 1, "7", [5]], [1, 1, "M7", [], 1, "phrygian"]],   // IIm7(도리안) · II7(V7/V) · ♭IIM7(나폴리)
  3: [[3, 2, "7", [5]]],                                                              // III7(V7/VI)
  // 4도의 IV7(도리안)은 2026-11-28부터 다이아토닉이라 뺌 → 4도·6도 코드 하나는 진행을 다시 뽑음
};
// 장조 + 코드 하나: 모달 인터체인지만 나오던 것을 세컨더리 도미넌트·디미니시드(낮게)도 (2026-11-25).
// [반음, 글자, 종류, 어보이드, 비중(없으면 1), 빌려 온 음계(모달만 — MODES)] — 같은 도수 안에서 비중대로. 모달은 예전과 같은 코드
const MAJOR_SINGLE = {
  1: [[0, 0, "7", [5]], [0, 0, "dim7", [], 0.3]],                         // I7(V7/IV) · I°7(공통음 디미니시드)
  2: [[2, 1, "7", [5]]],                                                   // II7(V7/V)
  3: [[4, 2, "7", [5]]],                                                   // III7(V7/vi)
  4: [[5, 3, "m7", [], 1, "minor"], [5, 3, "mM7", [], 1, "minor"]],      // IVm7 · IVmM7 (모달)
  5: [[10, 6, "7", [5], 1, "minor"], [10, 6, "7sus4", [4], 0.5, "minor"], [11, 6, "dim7", [], 0.3]],   // ♭VII7 · ♭VII7sus4(모달) · VII°7(V7(♭9) 대신)
  6: [[9, 5, "7", [5]], [8, 5, "M7", [], 1, "minor"]],                     // VI7(V7/ii) · ♭VIM7(모달)
};
function singleChord(key, tonic, prog, rnd) {
  const c = prog[0], opts = (key.minor ? MINOR_SINGLE : MAJOR_SINGLE)[c.degree];
  if (!opts) return;
  const [semis, letters, type, avoid, , mode] = weighted(opts, opts.map(o => o[4] ?? 1), rnd);
  const ch = chord(above(tonic, semis, letters), type, avoid);
  prog[0] = { ...(mode ? borrowed(key, ch, mode) : { ...ch, chromatic: true }), degree: c.degree };
}
