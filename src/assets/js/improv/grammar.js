// ===== 코드 초견 — 8마디 코드진행 문법 (난이도 0~6, 순수 함수, tests/improv.test.js) =====
// 규칙 초안: docs/chord-progression-rules.md (사용자 검토 2026-11-11). 요약은 chordoven-spec.md "코드 초견".
//
// 만드는 방법 (규칙 기반 확률):
//   1) 조(키)를 고르고, 그 난이도에서 쓸 수 있는 코드를 "역할"(로마숫자)로 펼침 — 다이아토닉, (난이도 2) 세컨더리 도미넌트·II-minor,
//      (3) 디미니시드·SubV7·서브도미넌트 마이너, (4) 모달 인터체인지
//      난이도 (2026-11-12·13 사용자 결정): 0 다이아토닉만·분수코드 없음·V7sus4 없음 / 1 + V7sus4·분수코드 / 2 + 세컨더리·II-minor·단조 IV7·VIm7(♭5)(2026-11-28), add 코드 없음 /
//      3 + dim7(단조 VII°7 포함)·SubV7과 그 Related II·Extended Dominant·서브도미넌트 마이너(장조, ♭VII7sus4 포함)·유사 5도 / 4 + 모달 인터체인지·7alt /
//      5 + 다른 키로 전조(keyPlan — 2026-11-14) / 6 조성 없이 — 화성학적 해석(B)과 음의 움직임(A)을 섞은 점수(attempt6 — 2026-11-14)
//   2) 1마디 첫 코드부터 한 자리씩: 다음 후보마다 점수 = 기능 화성 점수 × 박 위치 × 그 밖의 규칙, 점수를 "온도"로 확률로 바꿔 하나 고름
//   3) 코드 개연성(1~3)에 따라 대중적 패턴을 통째로 끼워 넣음
//   4) 다 만든 뒤 조건 검사(II-V 횟수, 토닉, 반복, 종지 …) — 안 맞으면 처음부터 다시(최대 RETRIES번, 그래도 안 되면 어긴 것이 가장 적은 것)
// 코드 이름은 엔진(core/engine.js rebuild)으로 만들어서 철자·구성음 규칙이 다른 연습과 같음. 기호 표기·긴 코드 자리 등은 progression.js가 이어서 처리.
import { Engine } from "../core/engine.js";

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];
const RETRIES = 60;

// ---------- 조 ----------
// 자주 쓰는 조일수록 자주 (G♭장조·E♭단조는 C♭이 나오는 조라 아주 드물게 — 사용자 결정 "C♭은 아주 드물게")
const MAJOR_KEYS = [["C", 10], ["G", 9], ["F", 9], ["D", 8], ["B♭", 8], ["E♭", 7], ["A", 7], ["E", 5], ["A♭", 5], ["D♭", 3], ["B", 2], ["G♭", 1]];
const MINOR_KEYS = [["A", 10], ["E", 9], ["D", 9], ["G", 8], ["C", 8], ["B", 6], ["F♯", 5], ["F", 5], ["C♯", 4], ["B♭", 2], ["G♯", 2], ["E♭", 1]];
const parseName = n => ({ l: "CDEFGAB".indexOf(n[0]), a: n.includes("♯") ? 1 : n.includes("♭") ? -1 : 0 });

/** 철자 정리: 겹변화표와 E♯·B♯·F♭은 쉬운 이름으로, C♭은 그대로(아주 드문 조에서만 나옴) — 사용자 결정 2026-11-11 */
function tidy(t) {
  const odd = (t.l === 2 || t.l === 6) && t.a === 1 || t.l === 3 && t.a === -1;   // E♯ B♯ F♭
  if (Math.abs(t.a) < 2 && !odd) return t;
  const name = Engine.simpleName(t.pc, t.a);
  return { ...parseName(name), pc: t.pc, name };
}
const spell = (root, semi, deg) => tidy(Engine.spellTone(root, ((semi % 12) + 12) % 12, deg));

// ---------- 역할 (로마숫자) ----------
// 역할: { id, root {l,a,pc,name}, types [[코드 종류 id, 비율]…], kind, fn, target(해결할 근음 pc), targetMinor, sus }
//   kind  "dia" 다이아토닉 | "sec" 세컨더리 도미넌트 | "ii" II-minor | "dim" 디미니시드(asc·desc·aux)
//   fn    "T" 토닉 | "S" 서브도미넌트 | "D" 도미넌트
// 코드 종류 비율: 7화음 위주, 6화음·add·3화음은 조금 (8마디 모드 목표 비율 — progression.js PROG_WEIGHTS와 같은 생각)
const T_MAJ = [["M7", 0.78], ["6", 0.14], ["add9", 0.04], ["maj", 0.04]];
const T_MIN = [["m7", 0.94], ["min", 0.06]];
const DIA_MAJOR = [
  ["I", 1, 0, T_MAJ, "T"], ["II", 2, 0, T_MIN, "S"], ["III", 3, 0, T_MIN, "T"], ["IV", 4, 0, T_MAJ, "S"],
  ["V", 5, 0, [["dom7", 1]], "D"], ["Vsus", 5, 0, [["7sus4", 1]], "D"], ["VI", 6, 0, [["m7", 0.9], ["madd9", 0.04], ["min", 0.06]], "T"],
];
// 단조: 자연단음계 + V7 · VII°7 (사용자 결정 1). ♭VII7은 ♭III로 가는 도미넌트처럼.
// Vm7(v)은 2026-11-13 사용자 결정으로 추가 — 이끔음이 없어 해결 규칙(도미넌트 7)은 따르지 않고 표 점수대로(weak)
const DIA_MINOR = [
  ["i", 1, 0, [["m7", 0.7], ["m6", 0.2], ["madd9", 0.05], ["min", 0.05]], "T"], ["ii", 2, 0, [["m7b5", 1]], "S"],
  ["bIII", 3, 0, [["M7", 0.85], ["6", 0.1], ["maj", 0.05]], "T"], ["iv", 4, 0, [["m7", 0.7], ["m6", 0.25], ["min", 0.05]], "S"],
  ["V", 5, 0, [["dom7", 1]], "D"], ["Vsus", 5, 0, [["7sus4", 1]], "D"], ["v", 5, 0, [["m7", 0.9], ["min", 0.1]], "D"],
  ["bVI", 6, 0, [["M7", 0.85], ["6", 0.1], ["maj", 0.05]], "S"],
  ["bVII", 7, 0, [["dom7", 1]], "D"], ["viio", 7, 1, [["dim7", 1]], "D"],
  // 가락단음계(도리안)의 IV7 · VIm7(♭5) — 난이도 2부터 다이아토닉 (2026-11-28 사용자 결정, 전에는 난이도 4의 모달 인터체인지).
  //   IV7은 도미넌트 해결 규칙을 따르지 않는 서브도미넌트(Am – D7 도리안 반복), 텐션은 전처럼 리디안 도미넌트(9·♯11·13)
  ["IV7", 4, 0, [["dom7", 1]], "S"], ["vi7b5", 6, 1, [["m7b5", 1]], "S"],
];
/** 단조 다이아토닉 중 자연단음계 밖(도리안)의 코드 — 나오는 난이도와 코드스케일 */
const DORIAN_DIA = { IV7: { level: 2, lyd: true, modalDom: true }, vi7b5: { level: 2 } };

// 다이아토닉끼리의 기능 화성 점수 (행 = 지금, 열 = 다음 — docs §2, 2026-11-13 사용자 조정). Vsus는 V와 같은 줄·칸.
// V(·단조 ♭VII) 줄은 도미넌트 규칙(transition)이 대신해서 쓰지 않음 — 반대 조 표로 빌린 코드 점수를 낼 때만 씀
const TABLE_MAJOR = {
  I: { II: 5, III: 3, IV: 7, V: 6, VI: 7 },
  II: { I: 2, III: 4, IV: 3, V: 10, VI: 5 },
  III: { I: 2, II: 4, IV: 5, V: 2, VI: 9 },
  IV: { I: 5, II: 3, III: 4, V: 6, VI: 3 },
  V: { I: 10, II: 1, III: 2, IV: 3, VI: 6 },
  VI: { I: 3, II: 8, III: 5, IV: 7, V: 3 },
};
// IV7 · VIm7(♭5) 줄·칸 (2026-11-28 사용자 결정): IV7은 iv의 3분의 1쯤, VIm7(♭5)는 ♭VI의 4분의 1쯤 나오게.
//   VIm7(♭5)는 베이스가 반음씩 내려가는 Am – F♯m7(♭5) – FM7 – E7을 생각한 점수
const TABLE_MINOR = {
  i: { ii: 4, bIII: 5, iv: 7, V: 6, v: 3, bVI: 6, bVII: 3, viio: 2, IV7: 3, vi7b5: 3 },
  ii: { i: 1, bIII: 4, iv: 3, V: 10, v: 1, bVI: 4, bVII: 3, viio: 2, IV7: 1 },
  bIII: { i: 1, ii: 3, iv: 5, V: 1, v: 3, bVI: 6, bVII: 2, viio: 1, IV7: 1, vi7b5: 2 },
  iv: { i: 4, ii: 3, bIII: 3, V: 7, v: 3, bVI: 4, bVII: 6, viio: 3, vi7b5: 2 },
  V: { i: 10, bIII: 1, iv: 1, bVI: 6, viio: 2 },
  v: { i: 4, ii: 1, bIII: 2, iv: 5, bVI: 5, bVII: 3, IV7: 2 },
  bVI: { i: 3, ii: 5, bIII: 3, iv: 3, V: 6, v: 2, bVII: 5, viio: 2, IV7: 1 },
  bVII: { i: 3, ii: 1, bIII: 9, iv: 1, V: 1, bVI: 2 },
  viio: { i: 9, bIII: 1, V: 2, bVI: 1 },
  IV7: { i: 6, V: 4, bVII: 3, iv: 2, bVI: 1, vi7b5: 2 },
  vi7b5: { bVI: 6, V: 5, i: 3, iv: 2, bVII: 2 },
};
const DEG_ID = { major: [, "I", "II", "III", "IV", "V", "VI"], minor: [, "i", "ii", "bIII", "iv", "V", "bVI", "bVII"] };
/** 도수(1~7)로 표 점수 — 빌린 코드를 반대 조 표로 잴 때 */
const byDeg = (table, a, b) => { const ids = DEG_ID[table === TABLE_MINOR ? "minor" : "major"]; return table[ids[a]]?.[ids[b]]; };

// ---------- 서브도미넌트 마이너 (난이도 3, 장조) · 모달 인터체인지 (난이도 4) — 사용자 결정 2026-11-13 ----------
// [id, 으뜸음에서 반음, 도수, 코드 종류, 코드스케일(같은 으뜸음의 선법), 나오는 점수 배율, 그 밖]
//   나오는 점수 = 배율 × 반대 조 표의 (지금 도수 → 이 코드 도수) 점수. own = 반대 조 대신 이 조의 표, fixed = 앞 코드와 상관없이 고정
//   modalDom = 모달 인터체인지의 도미넌트 7 — "5도 하행 해결" 규칙에서 빼고 아래 ROWS대로 (텐션은 리디안 도미넌트 9·♯11·13)
const SDM_MAJOR = [
  ["iv", 5, 4, [["m7", 0.6], ["m6", 0.3], ["mM7", 0.1]], "aeolian", 0.4],   // IV-M7은 이 4도 자리에서만 단독으로 (사용자 결정)
  ["bVI", 8, 6, [["M7", 0.9], ["6", 0.1]], "aeolian", 0.4],
  ["bVII7", 10, 7, [["dom7", 1]], "aeolian", 0.4, { modalDom: true }],
  // ♭VII7sus4: ♭VII7과 같은 자리, I로 풀림, ♭VII7의 절반 (2026-11-28 사용자 결정). 다음 코드는 ♭VII7과 같고 + ♭VII7(sus4가 풀림)
  ["bVII7sus4", 10, 7, [["7sus4", 1]], "aeolian", 0.2, { modalDom: true }],
  ["bII", 1, 2, [["M7", 1]], "phrygian", 0.4],
  ["ii7b5", 2, 2, [["m7b5", 1]], "aeolian", 0.4],
];
const MODAL_MAJOR = [
  ["im", 0, 1, [["m7", 0.8], ["m6", 0.2]], "aeolian", 0.4],
  ["bIII", 3, 3, [["M7", 0.9], ["6", 0.1]], "aeolian", 0.4],
  ["v", 7, 5, [["m7", 1]], "mixolydian", 0.4],
  ["bVI7", 8, 6, [["dom7", 1]], "locrian", 0.4, { modalDom: true }],
  ["bVIIM7", 10, 7, [["M7", 1]], "mixolydian", 0.4],
  ["bVIIm7", 10, 7, [["m7", 1]], "phrygian", 0.2],   // ♭VIIM7의 절반
  ["#iv7b5", 6, 4, [["m7b5", 1]], "lydian", 0.4],
  ["IV7", 5, 4, [["dom7", 1]], "dorian", 0.4, { modalDom: true }],
  ["vi7b5", 9, 6, [["m7b5", 1]], "dorian", 0.4],
  ["bIIIm7", 3, 3, [["m7", 1]], "locrian", 0.12],   // 드물게: 0.4 × 0.3
  ["bVM7", 6, 5, [["M7", 1]], "locrian", 0, { fixed: 0.3 }],
];
const MODAL_MINOR = [
  ["PicI", 0, 1, [["M7", 0.9], ["6", 0.1]], "ionian", 0.4],
  ["IIm", 2, 2, [["m7", 1]], "ionian", 0.4],
  ["IVM", 5, 4, [["M7", 1]], "ionian", 0.4],
  ["bII", 1, 2, [["M7", 1]], "phrygian", 0.4],
  // IV7 · VIm7(♭5)는 2026-11-28부터 단조 다이아토닉(DIA_MINOR, 난이도 2부터)이라 여기서 뺌
  ["bVIIm7", 10, 7, [["m7", 1]], "phrygian", 0.5, { own: true }],   // ♭VII7의 절반
  ["bIIIm7", 3, 3, [["m7", 1]], "locrian", 0.12],
  ["bVM7", 6, 5, [["M7", 1]], "locrian", 0, { fixed: 0.3 }],
];
const MODES = {
  ionian: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], locrian: [0, 1, 3, 5, 6, 8, 10],
};
// 빌린 코드 다음 점수 (장조 id로 씀 — 단조에서는 ALIAS_MINOR로 바꿔 읽음). 여기 없는 다음 코드는 근음 이동 점수(motion)
const ROWS = {
  iv: { I: 6, V: 4, bVII7: 4 },
  bVI: { bVII7: 5, V: 4, I: 3 },
  bVII7: { I: 8, bIII: 2, iv: 1, bVI: 1 },
  bVII7sus4: { bVII7: 6, I: 8, bIII: 2, iv: 1, bVI: 1 },
  bII: { I: 6, V: 3 },
  ii7b5: { V: 10, "subv/I": 2 },
  IV7: { I: 6, bVII7: 3, iv: 2 },
  bVI7: { I: 4, V: 4, bVII7: 2 },
  vi7b5: { bVI: 6, I: 6, bVII7: 3, iv: 2 },   // IV7(9)로도 보아 IV7의 다음 후보도 (사용자 결정)
  bIIIm7: { bVI7: 6, IV: 4, iv: 4, II: 4, ii7b5: 3, bII: 3, "V/V": 2.5, "subv/I": 2, I: 2, V: 1.5, VI: 0.5 },
  bVM7: { iv: 5, IV: 4, IV7: 2.5, I: 2, V: 2, "V/III": 1.5, bVI7: 1.2, "ii/subv/I": 1.2, bIIIm7: 1 },
};
// ♭VII7 다음 칸에는 ♭VII7sus4를 절반으로 (아래 줄) — 단조에는 ♭VII7sus4가 없음(null)
for (const row of Object.values(ROWS)) if (row.bVII7 != null && row.bVII7sus4 == null) row.bVII7sus4 = row.bVII7 / 2;
const ALIAS_MINOR = { bVII7sus4: null, I: "i", II: "ii", ii7b5: "ii", IV: "IV7", bVI7: "bVI", bVII7: "bVII", im: "i", VI: null, "V/III": null, "subv/I": "subv/i", "ii/subv/I": "ii/subv/i" };
/** 단조용 ROWS (같은 다음 코드가 둘이면 높은 쪽) */
const rowsFor = minor => {
  if (!minor) return ROWS;
  const out = {};
  for (const [id, row] of Object.entries(ROWS)) {
    out[id] = {};
    for (const [k, v] of Object.entries(row)) { const m = k in ALIAS_MINOR ? ALIAS_MINOR[k] : k; if (m) out[id][m] = Math.max(out[id][m] || 0, v); }
  }
  return out;
};
const baseId = id => (id === "Vsus" ? "V" : id);

/** add 코드는 난이도 0·1에서만 (사용자 결정 2026-11-12) — 2부터는 목록에서 빼고 나머지 비율로 */
const withoutAdd = types => types.filter(t => !/add/.test(t[0]));
/** 6th 코드(6·m6)·mM7은 난이도 2부터 (사용자 결정 2026-11-13, mM7은 2026-11-17) — 0·1에서는 목록에서 빼고 나머지 비율로 */
const LATE = ["6", "m6", "mM7"];
const withoutLate = types => types.filter(t => !LATE.includes(t[0]));

/** 조 하나의 역할 목록 (난이도 0~4) */
export function buildRoles(key, level) {
  const sc = key.minor ? MINOR : MAJOR;
  const tonic = { l: key.l, a: key.a };
  const roles = [];
  for (let [id, deg, alt, types, fn] of key.minor ? DIA_MINOR : DIA_MAJOR) {
    if (id === "Vsus" && level < 1) continue;   // V7sus4는 난이도 1부터
    if (id === "viio" && level < 3) continue;   // dim7은 난이도 3부터 (단조 VII°7도)
    const dor = key.minor && DORIAN_DIA[id];
    if (dor && level < dor.level) continue;      // 단조 IV7 · VIm7(♭5)는 난이도 2부터
    types = level >= 2 ? withoutAdd(types) : withoutLate(types);
    roles.push({ id, root: spell(tonic, sc[deg - 1] + alt, deg), types, kind: "dia", fn, sus: id === "Vsus", weak: id === "v",
      ...(dor ? { dorian: true, lyd: !!dor.lyd, modalDom: !!dor.modalDom } : {}) });
  }
  const byId = Object.fromEntries(roles.map(r => [r.id, r]));
  // 도미넌트가 해결할 곳 (다이아토닉 V → I, Vsus → I, ♭VII7 → ♭III, VII°7 → i)
  const tonicId = key.minor ? "i" : "I";
  for (const r of roles) if (r.fn === "D") r.target = (r.id === "bVII" ? byId.bIII : byId[tonicId]).root.pc;
  for (const r of roles) if (r.fn === "D") r.targetMinor = key.minor && r.id !== "bVII";
  if (byId.V) byId.V.targetId = tonicId;
  if (level < 2) return withDeg(roles, key);

  // 세컨더리 도미넌트 5개 (장조 →II III IV V VI, 단조 →♭III iv V ♭VI ♭VII)
  const targets = key.minor ? ["bIII", "iv", "V", "bVI", "bVII"] : ["II", "III", "IV", "V", "VI"];
  const minorish = t => ["II", "III", "VI", "iv"].includes(t);
  for (const t of targets) {
    const tr = byId[t].root;
    roles.push({ id: "V/" + t, root: spell(tr, 7, 5), types: [["dom7", 1]], kind: "sec", fn: "D", target: tr.pc, targetMinor: minorish(t), targetId: t });
  }
  // II-minor: 각 도미넌트(다이아토닉 V·세컨더리)의 완전5도 위. 해결 대상이 마이너면 m7(♭5) 70%, 아니면 m7 90% (사용자 결정)
  // 다이아토닉 코드와 같은 근음·같은 종류면 따로 만들지 않음(그 다이아토닉 코드가 II 역할을 함)
  for (const d of roles.filter(r => r.fn === "D" && !r.sus && (r.kind === "sec" || r.id === "V"))) {
    const root = spell(d.root, 7, 5);
    const types = d.targetMinor ? [["m7b5", 0.7], ["m7", 0.3]] : [["m7", 0.9], ["m7b5", 0.1]];
    const dup = roles.find(r => r.kind === "dia" && r.root.pc === root.pc && r.types[0][0] === types[0][0]);
    if (dup) { (dup.iiOf = dup.iiOf || []).push(d.id); continue; }
    roles.push({ id: "ii/" + d.id, root, types, kind: "ii", fn: "S", dominant: d.id });
  }
  if (level < 3) return withDeg(roles, key);
  // 디미니시드 (사용자 결정 Q1 — 난이도 2부터였다가 2026-11-12 사용자 결정으로 3부터): 어센딩 = 목표의 반음 아래, 디센딩 = 목표의 반음 위, 어그질러리 = I°7·V°7
  const dimTargets = key.minor ? ["ii", "bIII", "iv", "V", "bVI", "bVII"] : ["II", "III", "IV", "V", "VI"];
  for (const t of dimTargets) {
    const tr = byId[t].root;
    const up = spell(tr, 11, 7);   // 반음 아래 (다음 글자 아래: D → C♯)
    if (!roles.some(r => r.root.pc === up.pc && r.types[0][0] === "dim7")) roles.push({ id: "asc/" + t, root: up, types: [["dim7", 1]], kind: "dim", fn: "D", target: tr.pc, dimKind: "asc" });
    roles.push({ id: "desc/" + t, root: spell(tr, 1, 2), types: [["dim7", 1]], kind: "dim", fn: "D", target: tr.pc, dimKind: "desc" });
  }
  roles.push({ id: "aux/I", root: byId[tonicId].root, types: [["dim7", 1]], kind: "dim", fn: "T", target: byId[tonicId].root.pc, dimKind: "aux" });
  roles.push({ id: "aux/V", root: byId.V.root, types: [["dim7", 1]], kind: "dim", fn: "D", target: byId.V.root.pc, dimKind: "aux" });

  // SubV7 (사용자 결정 2026-11-13): 세컨더리 5개의 목표 + 토닉 — 목표의 반음 위 도미넌트 7, 반음 아래로 해결. 텐션은 리디안 도미넌트(9·♯11·13)
  // Related II: SubV7의 완전5도 위 m7 (A♭m7 – D♭7 – C)
  for (const t of [...targets, tonicId]) {
    const tr = byId[t].root;
    const sub = { id: "subv/" + t, root: spell(tr, 1, 2), types: [["dom7", 1]], kind: "subv", fn: "D", target: tr.pc, targetMinor: minorish(t) || (key.minor && t === tonicId), lyd: true };
    roles.push(sub, { id: "ii/" + sub.id, root: spell(sub.root, 7, 5), types: [["m7", 1]], kind: "ii", fn: "S", dominant: sub.id });
  }
  const borrowed = (list, kind) => {
    for (const [id, semi, deg, types, mode, entry, extra = {}] of list) {
      const scale = new Set(MODES[mode].map(x => (Engine.pcOf(key.l, key.a) + x) % 12));
      const entryTbl = extra.own ? TABLE_MINOR : key.minor ? TABLE_MAJOR : TABLE_MINOR;
      roles.push({ id, root: spell(tonic, semi, deg), types, kind, fn: "S", entry, entryTbl, scale, ...extra, lyd: !!extra.modalDom });
    }
  };
  if (!key.minor) borrowed(SDM_MAJOR, "sdm");   // 서브도미넌트 마이너는 장조에서만 (단조에서는 이미 다이아토닉)
  if (level < 4) return withDeg(roles, key);
  borrowed(key.minor ? MODAL_MINOR : MODAL_MAJOR, "modal");
  return withDeg(roles, key);
}

/** 역할마다 도수(1~7, 으뜸음에서 글자 거리)와 코드스케일(다이아토닉은 조의 음계, 단조 IV7 · VIm7(♭5)는 도리안) */
function withDeg(roles, key) {
  const scale = new Set((key.minor ? MINOR : MAJOR).map(x => (Engine.pcOf(key.l, key.a) + x) % 12));
  const dorian = new Set(MODES.dorian.map(x => (Engine.pcOf(key.l, key.a) + x) % 12));
  for (const r of roles) {
    r.deg = ((r.root.l - key.l + 7) % 7) + 1;
    if (r.kind === "dia") r.scale = r.dorian ? dorian : scale;
  }
  return roles;
}

// ---------- 점수 ----------
// 모달 인터체인지의 도미넌트 7(modalDom)과 단조 Vm7(weak)은 도미넌트 해결 규칙에서 뺌 (사용자 결정)
const isDominant = r => r.fn === "D" && r.kind !== "dim" && !(r.kind === "dia" && r.id === "viio") && !r.weak;
const isBorrowed = r => r.kind === "sdm" || r.kind === "modal";
const iv = (a, b) => (((b - a) % 12) + 12) % 12;   // a에서 b까지 위로 반음 수

/**
 * 도미넌트 7 다음의 위종지 점수 (도미넌트 근음 기준 위로 잰 간격 → 점수, G7 기준 — 2026-11-11, 2026-11-13 사용자 조정):
 * Am7 +2 m7 30 · Em7 +9 m7 20 · FM7 +10 M7 15 · A♭M7 +1 M7 10 · D♭M7 +6 M7 7.5 · B♭M7 +3 M7 7.5 · A7 +2 7 7 · E♭M7 +8 M7 5
 * 그 조에 없는 코드는 후보가 아니므로 모달(A♭M7 등)은 난이도 3·4부터
 */
const DECEPTIVE = [[2, "m", 30], [9, "m", 20], [10, "M", 15], [1, "M", 10], [6, "M", 7.5], [3, "M", 7.5], [2, "7", 7], [8, "M", 5]];
const MINORISH = ["min", "m7", "m6", "madd9", "m7b5", "mM7", "m9", "m11", "m69"];
const quality = typeId => (MINORISH.includes(typeId) ? "m" : ["dom7", "7sus4", "dom9", "dom13"].includes(typeId) ? "7" : "M");

/**
 * 근음 이동 점수 (docs §3 — "그 밖"의 고정값 대신, 사용자 결정 2026-11-13 조정 A):
 * 완전5도 하행 2 · 반음·온음 1.6 · 3도 하행 1.2 · 3도 상행 0.8 · 완전5도 상행 0.7 · 증4도 0.5, 다이아토닉 밖 코드는 절반.
 * 어그질러리 디미니시드는 같은 근음 다음에만. 난이도 3부터 증4도는 유사 5도(pseudoFifth) 점수와 큰 쪽
 */
const MOTION = { 0: 1, 5: 2, 1: 1.6, 2: 1.6, 10: 1.6, 11: 1.6, 8: 1.2, 9: 1.2, 3: 0.8, 4: 0.8, 7: 0.7, 6: 0.5 };
function motion(a, b, roles, ctx) {
  if (b.dimKind === "aux" && b.root.pc !== a.root.pc) return 0;
  const s = MOTION[iv(a.root.pc, b.root.pc)] * (b.kind === "dia" ? 1 : 0.5);
  return Math.max(s, pseudoFifth(a, b, roles, ctx));
}

/**
 * 유사 5도 (증4도 근음 진행, 난이도 3부터 — docs 11-6 사용자 결정): 두 코드가 도미넌트 7이 아니고, 도착 코드가 M7·m7, 공통음이 있고,
 * 코드스케일의 다른 음이 3개 이하 → 완전5도 하행 점수의 70%(개연성 1은 30%). 도착이 빌린 코드면 그 코드의 나오는 배율도 곱함
 */
const CHORD = { M7: [0, 4, 7, 11], "6": [0, 4, 7, 9], maj: [0, 4, 7], m7: [0, 3, 7, 10], m6: [0, 3, 7, 9], min: [0, 3, 7], mM7: [0, 3, 7, 11], m7b5: [0, 3, 6, 10], dom7: [0, 4, 7, 10] };
const tonesOf = r => (CHORD[r.types[0][0]] || []).map(x => (r.root.pc + x) % 12);
function pseudoFifth(a, b, roles, ctx) {
  if (ctx.level < 3 || iv(a.root.pc, b.root.pc) !== 6 || !a.scale || !b.scale) return 0;
  if (isDominant(a) || a.modalDom || !["M7", "m7"].includes(b.types[0][0])) return 0;
  if (!tonesOf(a).some(x => tonesOf(b).includes(x)) || [...a.scale].filter(x => !b.scale.has(x)).length > 3) return 0;
  const fifth = roles.find(r => r.kind === "dia" && r.root.pc === (a.root.pc + 5) % 12);
  const f = fifth ? transition(a, fifth, roles, ctx) : MOTION[5];
  return (ctx.chance === 1 ? 0.3 : 0.7) * f * (isBorrowed(b) ? b.entry || 0.3 : 1);
}

/**
 * 지금 역할 a 다음에 역할 b가 올 점수 (박 위치·개연성 보정 전).
 * 도미넌트: 해결 65 · 위종지(DECEPTIVE) · 지연 해결 몫 · 새 II-V의 II · 그 밖 근음 이동 점수 (사용자 결정, docs §4)
 */
function transition(a, b, roles, ctx) {
  // 자기 자신으로: 아주 낮게 (사용자 결정 2026-11-13 — 같은 마디 안에서는 이름이 달라야 함: C → C/G·CM7 → C6은 되고 C → C는 안 됨)
  if (a === b) return SELF;
  const base = ctx.table;
  // 디미니시드 다음: 목표로 85 · 다른 디미니시드 5 · 공통음 3개 도미넌트(근음 -4·-1·+2·+5) 2 (2026-11-13 사용자 조정)
  if (a.kind === "dim") {
    if (a.dimKind === "aux") return b.root.pc === a.root.pc && b.kind === "dia" ? 90 : 1;
    if (b.root.pc === a.target && b.kind === "dia") return 85;
    if (b.kind === "dim") return 5;
    if (isDominant(b) && [8, 11, 2, 5].includes(iv(a.root.pc, b.root.pc))) return 2;
    return motion(a, b, roles, ctx);
  }
  // II-minor 다음: 자기 도미넌트 85 (난이도 3부터는 70 + 그 도미넌트의 SubV7 15 — Dm7 → D♭7)
  if (a.kind === "ii" || a.iiOf) {
    const dom = a.kind === "ii" ? [a.dominant] : a.iiOf;
    const subOf = id => "subv/" + ctx.byId[id]?.targetId;
    if (dom.includes(b.id)) return a.kind === "ii" ? (ctx.byId[subOf(a.dominant)] ? 70 : 85) : Math.max(base[baseId(a.id)]?.[baseId(b.id)] || 0, 10) * 1.5;
    if (b.kind === "subv" && dom.some(id => subOf(id) === b.id)) return a.kind === "ii" ? 15 : 3;
    if (a.kind === "ii") return motion(a, b, roles, ctx);
  }
  // 도미넌트 다음
  if (isDominant(a)) {
    if (a.sus && b.id === "V" && b.root.pc === a.root.pc) return ctx.chance === 1 ? 40 : 6;   // V7sus4 → V7 (개연성 1이면 V7·I만)
    if (a.sus && ctx.chance === 1 && b.root.pc !== a.target) return 0.2;
    // 해결: 목표 근음의 코드끼리 65를 나눔 — 빌린 코드(G7 → Cm7)는 6.5만
    if (b.root.pc === a.target && !b.sus && b.kind !== "dim") return isBorrowed(b) ? 6.5 : 65 / ctx.count(r => r.root.pc === a.target && !r.sus && r.kind !== "dim" && !isBorrowed(r));
    // Extended Dominant를 SubV7로: 목표에서 다시 5도 아래로 갈 도미넌트 대신 그 SubV7 (E7 → E♭7 → D7)
    if (b.kind === "subv" && b.target === (a.target + 5) % 12) return 10;
    const dec = DECEPTIVE.find(([gap, q]) => gap === iv(a.root.pc, b.root.pc) && q === quality(b.types[0][0]) && b.kind !== "dim");
    if (dec) return dec[2];
    if (b.kind === "ii" || b.iiOf) return 5 / 3;
    if (b.kind === "dia" && b.fn !== "D") return 8 / 4;   // 지연 해결 몫 (다음에 원래 목표가 오도록 ctx.pending)
    return motion(a, b, roles, ctx);
  }
  // 빌린 코드(서브도미넌트 마이너·모달) 다음: ROWS에 있으면 그 점수, 없으면 다이아토닉은 근음 이동 점수
  // (ROWS가 없는 빌린 코드는 빌려 온 조의 표 × 1.5 — 원래 조로 돌아가는 쪽에 가산)
  if (isBorrowed(a)) {
    const row = ctx.rows[a.id];
    const v = row?.[baseId(b.id)];
    if (v != null) return v;
    if (b.kind === "dia") return row ? motion(a, b, roles, ctx) : 1.5 * (byDeg(a.entryTbl, a.deg, b.deg) ?? 1);
  } else if (b.kind === "dia") return base[baseId(a.id)]?.[baseId(b.id)] ?? 1;
  return enter(a, b, roles, ctx);
}

/**
 * 토닉·서브도미넌트(빌린 코드 포함) 다음에 다이아토닉 밖 코드가 올 점수 (사용자 결정 2026-11-13 조정 B — 앞 코드에 따라):
 *   세컨더리 0.3 × (지금 → 그 목표) · SubV7 0.15 × (지금 → 그 목표) · II-minor 0.25 × (지금 → 그 II-V가 도착할 코드), SubV7의 Related II는 0.125 ×
 *   디미니시드(어센딩·디센딩) 0.25 × (지금 → 그 목표) · 어그질러리는 같은 근음 다음에만 1.5
 *   빌린 코드: 배율 × 빌려 온 조 표의 (지금 도수 → 그 도수) 점수 (♭VM7은 0.3 고정), 유사 5도면 그 점수와 큰 쪽
 */
function enter(a, b, roles, ctx) {
  const dia = pc => roles.find(r => r.kind === "dia" && r.root.pc === pc && !r.sus);
  const toward = (t, k) => (t ? k * transition(a, t, roles, ctx) : 0);
  if (b.kind === "sec") return toward(dia(b.target), 0.3);
  if (b.kind === "subv") return toward(dia(b.target), 0.15);
  if (b.kind === "ii") { const d = ctx.byId[b.dominant]; return toward(dia(d.target), d.kind === "subv" ? 0.125 : 0.25); }
  if (b.kind === "dim") {
    if (b.dimKind === "aux") return b.root.pc === a.root.pc ? 1.5 : 0;
    return toward(dia(b.target), 0.25);
  }
  if (isBorrowed(b)) return Math.max(b.fixed ?? b.entry * (byDeg(b.entryTbl, a.deg, b.deg) ?? 1), pseudoFifth(a, b, roles, ctx));
  return motion(a, b, roles, ctx);
}

const SELF = 0.5;   // 자기 자신 (2026-11-13 사용자 조정 0.4 → 0.5)
// 난이도 0·1, 분수코드 허용: C – C/E처럼 같은 코드에서 베이스만 바뀌는 진행을 진행의 약 10%에 한 번 (사용자 결정 2026-11-15 — 전에는 1~16%로 들쭉날쭉).
// 진행마다 REPEAT_ODDS로 마디 안 두 번째 이후 자리 하나를 골라 앞 코드를 그대로 두고(베이스 라인 단계가 전위형으로 바꿈), 그 밖의 같은 마디 반복은 막음
const REPEAT_ODDS = 0.1;

// ---------- 패턴 (대중적 진행 — 개연성 1·2에서 통째로) ----------
// 항목: 역할 id, 또는 [역할 id, 코드 종류(없으면 보통대로), 베이스("3"·"5"·"b7"·"7"·"6", 분수코드 허용일 때만)]
const PATTERNS = {
  major: [
    { name: "1-5-6-4", seq: ["I", "V", "VI", "IV"] },
    { name: "6-4-1-5", seq: ["VI", "IV", "I", "V"] },
    { name: "1-6-4-5", seq: ["I", "VI", "IV", "V"] },
    { name: "1-6-2-5", seq: ["I", "VI", "II", "V"] },
    { name: "4-5-3-6", seq: ["IV", "V", "III", "VI"] },
    { name: "2-5-1", seq: ["II", "V", "I"] },
    { name: "3-6-2-5", seq: ["III", "VI", "II", "V"] },
    { name: "4-5-6", seq: ["IV", "V", "VI"] },
    // 캐논·하행 베이스: 분수코드(G/B 등)는 베이스 라인 단계(bassLine)가 경과 베이스로 붙임 — 패턴에 박아 두지 않음 (2026-11-13)
    { name: "canon", seq: ["I", "V", "VI", "III", "IV", "I", "IV", "V"] },
    { name: "desc-bass", seq: ["I", "V", "VI", "I", "IV", "I", "II", "V"] },
    { name: "sec-chain", seq: ["I", "V/VI", "VI", "V/V", "V"], level: 2 },
    // 난이도 3 (2026-11-13): 플라갈 마이너 · 백도어 · Extended · II – SubV – I
    { name: "plagal-minor", seq: ["IV", "iv", "I"], level: 3 },
    { name: "backdoor", seq: [["iv", "m7"], "bVII7", "I"], level: 3, alt: { seq: [["iv", "m7"], "bVII7sus4", "I"], w: 1 / 3 } },   // 가끔 ♭VII7sus4 (2026-11-28)
    { name: "extended", seq: ["V/VI", "V/II", "V/V", "V", "I"], level: 3 },
    { name: "2-subV-1", seq: ["II", "subv/I", "I"], level: 3 },
    // 난이도 4: 믹솔리디안 · 에올리안 종지
    { name: "mixolydian", seq: ["I", "bVIIM7", "IV", "I"], level: 4 },
    { name: "aeolian", seq: ["I", "bVI", "bVII7", "I"], level: 4 },
    // 난이도 0·1의 머니코드 (사용자 결정 2026-11-15) — 위 목록에 없는 것만, 난이도 2부터는 안 씀
    ...["4-3-2-1", "1-5-6-3", "4-1-2-5", "6-2-5-1", "2-5-1-6", "2-4-6-5", "6-3-4-1", "4-2-6-5", "6-4-2-5"].map(n => byDegrees(n, "major")),
  ],
  minor: [
    { name: "andalusian", seq: ["i", "bVII", "bVI", "V"] },
    { name: "minor-2-5-1", seq: ["ii", "V", "i"] },
    { name: "6-7-1", seq: ["bVI", "bVII", "i"] },
    { name: "4-5-1", seq: ["iv", "V", "i"] },
    { name: "minor-2-subV-1", seq: ["ii", "subv/i", "i"], level: 3 },
    { name: "picardy", seq: ["iv", "V", "PicI"], level: 4 },
    // 난이도 1의 단조 머니코드 (사용자 결정 2026-11-15) — "5m"은 Vm7
    ...["1-3-4-5", "1-4-7-1", "6-7-1-5m", "4-7-1-5m"].map(n => byDegrees(n, "minor")),
  ],
};
// 난이도 1: 장조 머니코드(난이도 0·1에 쓰는 장조 패턴 전부)를 단조에서도 같은 도수로 — 1 i · 2 ii · 3 ♭III · 4 iv · 5 V · 6 ♭VI (사용자 결정 2026-11-15)
PATTERNS.minor.push(...PATTERNS.major.filter(p => !p.level).map(p => ({ name: p.name + "(m)", seq: p.seq.map(id => DEG_ID.minor[DEG_ID.major.indexOf(id)]), maxLevel: 1 })));
/** "6-2-5-1" → 머니코드 패턴 (난이도 0·1만) */
function byDegrees(name, mode) {
  return { name, seq: name.split("-").map(d => (d === "5m" ? "v" : DEG_ID[mode][+d])), maxLevel: 1 };
}

// ---------- 라인 클리셰 (사용자 결정 2026-11-13) ----------
// 패턴과 따로: 진행 중에 아래 코드가 뽑히면 그 자리에서 클리셰로 늘어날 수 있음 (마디 첫 박에서 시작).
//   한 마디 안이면 1~7마디 어디서든, 2마디면 1·3·5·7마디, 2마디를 넘으면 1·5마디. 4박 마디의 2박짜리(1박 코드 둘)는 셋째 박에서도.
//   30%는 두 번째 코드(mM7·augM7)부터 시작 — 가장 짧으면 DmM7 – Dm7, m7을 건너뛴 DmM7 – Dm6도. 끝나면 원래 코드(마지막 코드의 역할)의 다음 후보로 이어짐
//   마이너: Im·IVm(단조) · IIm7·VIm7(장조) — 난이도 2부터(2026-11-17 사용자 결정: 난이도 0·1에는 mM7·augM7 없음). m – mM7 – m7 – m6,
//     베이스 하행형(m – mM7/7 – m7/♭7 – m6/6)과 윗성부형 반반. 50%는 m7에서 끝남
//   메이저(윗성부형만): I·IV(장조), ♭III·♭VI(단조) — 난이도 2부터. M7 – augM7 – 6 – 7, 50%는 6에서 끝남.
//     7까지 가면 I7은 V7/IV로, IV7은 모달 인터체인지(난이도 4부터)로 이어짐. IV는 난이도 2·3, ♭III·♭VI는 늘 6에서 끝남
const CLICHE_ODDS = { 1: 0.52, 2: 0.36, 3: 0.19 };   // 클리셰가 될 수 있는 코드가 뽑혔을 때 (개연성별 — 2026-11-13 사용자 결정으로 1.5배쯤 늘림)
const CLICHE_DEG = { i: 1, iv: 0.5, II: 0.6, VI: 0.6, I: 0.25, IV: 0.35, bIII: 0.35, bVI: 0.35 };   // 도수별 배율 — 마이너 총량은 예전(Im만)과 비슷하게, 메이저는 그 절반쯤
const CLICHE_LONG = 0.12;   // 2마디를 넘게 걸치면 (코드 개수 최소 등) ×0.12 — 4마디짜리는 드물게 (2026-11-13 사용자 결정 "최소일 때 비율 낮추기")
const CLICHE_BAR_EACH = 0.25;   // 코드 둘이 한 마디씩 2마디(코드 개수 최소 등)면 ×0.25

/** 이 역할에서 시작하는 라인 클리셰 { name, items: [[역할 id, 코드 종류, 베이스]…] } 또는 null */
function clicheFor(role, key, level, rnd) {
  if (role.kind !== "dia") return null;
  const minorDeg = key.minor ? ["i", "iv"] : ["II", "VI"], majorDeg = key.minor ? ["bIII", "bVI"] : ["I", "IV"];
  if (minorDeg.includes(role.id) && level >= 2) {
    const bass = rnd() < 0.5;
    let seq = bass ? [["min"], ["mM7", "7"], ["m7", "b7"], ["m6", "6"]] : [["min"], ["mM7"], ["m7"], ["m6"]];
    if (rnd() < 0.5) seq.pop();
    if (rnd() < CLICHE_SECOND) {
      seq.shift();   // 두 번째 코드부터 (DmM7 – Dm7 …)
      if (seq.length === 3 && rnd() < 1 / 3) seq.splice(1, 1);   // m7을 건너뛴 DmM7 – Dm6도 (사용자 결정)
    }
    return { name: bass ? "cliche-bass" : "cliche-top", items: seq.map(([t, b]) => [role.id, t, b]) };
  }
  if (majorDeg.includes(role.id) && level >= 2) {
    const items = [[role.id, "M7"], [role.id, "augM7"], [role.id, "6"]];
    const seventh = key.minor ? null : role.id === "I" ? "V/IV" : level >= 4 ? "IV7" : null;
    if (seventh && rnd() >= 0.5) items.push([seventh, "dom7"]);
    if (rnd() < CLICHE_SECOND) items.shift();   // 두 번째 코드부터 (C+M7 – C6 …)
    return { name: "cliche-major", items };
  }
  return null;
}
const CLICHE_SECOND = 0.3;   // 두 번째 코드(mM7·augM7)부터 시작 (사용자 결정 2026-11-13)
const PATTERN_ODDS = { 1: 0.7, 2: 0.4, 3: 0.15 };   // 개연성별로 패턴을 통째로 쓸 확률 (docs §5)
const MONEY_ODDS = { 1: 1, 2: 0.6, 3: 0.3 };   // 난이도 0·1은 머니코드 중심 (사용자 결정 2026-11-15)
const TEMPERATURE = { 1: 0.6, 2: 0.9, 3: 1.3 };

// ---------- 코드 만들기 ----------
const pickBy = (list, w, rnd) => { let x = rnd() * list.reduce((s, e) => s + w(e), 0); for (const e of list) { x -= w(e); if (x < 0) return e; } return list[list.length - 1]; };
const BASS = { "3": null, "5": null, b7: [10, 7], "7": [11, 7], "6": [9, 6] };
/** 코드 종류의 3음·5음 (근음에서 반음 수) — 전위형 베이스를 코드 구성음으로 (m7(♭5)의 5음은 ♭5: Am7(♭5)/E♭, 2026-11-13 버그 수정) */
const thirdOf = typeId => (MINORISH.includes(typeId) || /^dim/.test(typeId) ? 3 : 4);
const fifthOf = typeId => (/^(m7b5|dim)/.test(typeId) ? 6 : /^aug/.test(typeId) ? 8 : 7);

// ---------- 하이브리드 코드 (사용자 결정 2026-11-13) ----------
// 모양: [위 코드 근음이 베이스에서 위로 몇 반음, 도수, 위 코드 종류, 비율] — 베이스 = 그 자리 코드의 근음(무작위 코드 모드 slash.js HYBRIDS와 같은 모양)
// 서스 도미넌트형 (베이스 = 도미넌트 근음): IV/V(F/G) IVM7/V IIm7/V(Dm7/G) IVm/V IIm7(♭5)/V IIm/V(Am/D형)
const SUS_HYBRIDS = [[10, 7, "maj", 3, "IV/V"], [10, 7, "M7", 1.5], [7, 5, "m7", 1], [10, 7, "min", 0.7], [7, 5, "m7b5", 0.25], [7, 5, "min", 0.25]];
// 페달형 (베이스 = 토닉·IV 근음): 리디안 II/I(D/C) · V/I(G/C) · dim7(D°7/C · B°7/C)
const PEDAL_HYBRIDS = [[2, 2, "maj", 2], [7, 5, "maj", 2], [2, 2, "dim7", 0.5], [11, 7, "dim7", 0.5]];
// 화성 모드 (사용자 결정 2026-11-16): 하이브리드로 바꾸는 확률 20% — SDM부터 서스 도미넌트형(V7·세컨더리 자리) · D/C·G/C(토닉·IV 자리),
//   Diminished부터 dim7 페달형(토닉·IV 자리 D°7/C·B°7/C, 장조 IIm7·VIm7 자리 C♯°7/D·E°7/D · G♯°7/A·B°7/A)과
//   도미넌트 7(♭9) 대체(G 위의 dim7 — B°7/G 2 : A♭°7/G 1 : F°7/G 0.5 : D°7/G 0.5, 서스 도미넌트형과 합쳐 그 비율의 절반 몫으로)
const HARMONY_SWAP = 0.2;
const DIM_PEDAL = [[11, 7, "dim7", 2], [2, 2, "dim7", 1]];   // 목표 코드의 이끔음 dim7을 그 근음 위에 (C♯°7/D — 철자만 다른 E°7/D)
const DOM_DIM = [[4, 3, "dim7", 1], [1, 2, "dim7", 0.5], [10, 7, "dim7", 0.25], [7, 5, "dim7", 0.25]];   // G7(♭9) = B°7/G · A♭°7/G · F°7/G · D°7/G
/** V7sus4 자리가 하이브리드가 될 확률과 모양: 1 IV/V만 40% · 2 서스 도미넌트형 6종 30% · 3 20% · 4~6 IV/V를 뺀 5종 20% */
const susHybrids = level => (level <= 1 ? SUS_HYBRIDS.slice(0, 1) : level >= 4 ? SUS_HYBRIDS.slice(1) : SUS_HYBRIDS);
const SUS_HYBRID_ODDS = { 1: 0.4, 2: 0.3, 3: 0.2 };
/** V7·세컨더리 도미넌트 자리(서스 도미넌트형), 토닉·IV 자리(페달형)가 하이브리드로 바뀔 확률: 3 0% · 4 2% · 5~6 5% */
const SWAP_ODDS = { 4: 0.02, 5: 0.05, 6: 0.05 };

/** 하이브리드 코드 하나 — 베이스는 role의 근음 */
function makeHybrid(role, shapes, o, rnd) {
  const [semi, deg, type] = pickBy(shapes, h => h[3], rnd);
  // dim7 모양은 구성음의 겹변화표를 허용 (A♭°7/G = A♭ C♭ E𝄫 G𝄫 — 기호에는 안 보임, 사용자 결정 2026-11-16)
  const q = makeChord({ ...role, root: spell(role.root, semi, deg), sus: false }, type, null, { ...o, tension: "off", loose: type === "dim7" }, rnd);
  return q && Object.assign(q, { bass: role.root.name, bassPc: role.root.pc, slash: "hybrid", why: "hybrid", symbol: q.symbol + "/" + role.root.name });
}

// ---------- 베이스 라인 (분수코드, 사용자 결정 2026-11-13) ----------
// 화성(역할·코드 종류)을 다 정한 뒤 베이스 라인을 따로 다듬음 — "몇 %가 분수코드" 같은 목표는 없음.
// 용법이 있는 전위형(난이도 1부터, 2전위 포함): 경과(앞·뒤 베이스와 같은 방향으로 순차) · 같은 코드 안의 전위(C – C/G) · 종지 6/4(C/G – G7) · 페달(앞 베이스 유지: C – F/C)
//   개연성에 따라 그 자리에서 쓸 확률 높음 70% · 중간 50% · 낮음 35%
// 용법이 없는 전위형(낯선 소리): 난이도 2부터 코드마다 3% · 6% · 8% · 10% · 12%
// 지켜야 할 해결: 7음 베이스는 다음 베이스가 반음·온음 아래(페달로 그대로도 됨), 도미넌트의 3음(이끔음) 베이스는 다음 베이스가 반음 위
const USE_ODDS = { 1: 0.7, 2: 0.5, 3: 0.35, 4: 0.7 };   // 4 = 개연성 랜덤의 난이도 0 (그 밖의 랜덤은 RANDOM_INV) — 2026-11-17 사용자 결정, 빠져 있어서 0%였음
const FREE_ODDS = { 2: 0.03, 3: 0.06, 4: 0.08, 5: 0.1, 6: 0.12 };
const RANDOM_INV = 0.2;   // 개연성 랜덤: 용법·해결과 상관없이 코드마다 20%
// 화성 모드 [더보기]의 분수코드 비중 높이기(o.slashUp, 사용자 결정 2026-11-16): 용법 있는 전위형 95% · 용법 없는 전위형 25%(세컨더리부터) · 하이브리드로 바꾸는 확률 60%(SDM부터)
const UP_USE = 0.95, UP_FREE = 0.25, UP_SWAP = 0.6;
const hasMinor7 = typeId => /^(dom7|dom9|dom13|m7|m9|m11|m7b5|7sus4)$/.test(typeId);

// 텐션 (사용자 결정 2026-11-13) — 출제 설정의 텐션 옵션을 켰을 때만, 코드 진행 난이도에 따라:
//   텐션이 붙는 비율(붙일 수 있는 코드 중): 0·1·2 10% · 3 15% · 4 20% · 5 40% · 6 60% (난이도 0의 "8마디에 하나까지"는 2026-11-17에 없앰)
//   괄호 안 텐션 2개: 옵션이 '최대 2개'·HARD이면 어느 난이도든 (2026-11-17 사용자 결정 — 예전엔 3부터) — 텐션이 붙는 코드 중 0~3 10% · 4 20% · 5 30% · 6 47%
//     m7(♭5)는 ♭5가 이미 괄호에 있어서 텐션을 붙이면 괄호 안 2개 → '2개'가 뽑혔을 때만 m7(♭5,9)·m7(♭5,11)·m7(♭5,♭13)
//   난이도 0·1은 조의 음계 음(단조는 자연단음계)인 텐션만 — G7(9)·G7(13)은 되고 G7(♭9)는 안 됨, 7alt는 난이도 4부터(아래)
//   텐션 코드(HARD — M9·13·m11 …): 어느 난이도든(2026-11-17, 예전엔 3부터), 텐션이 붙는 코드 중 0~3 5% · 4 10% · 5 20% · 6 50%. 괄호 텐션은 '2개'가 뽑혔을 때만 하나 더(CM9(13))
const TEN_ODDS = { 0: 0.1, 1: 0.1, 2: 0.1, 3: 0.15, 4: 0.2, 5: 0.4, 6: 0.6 };
const TWO_ODDS = { 0: 0.1, 1: 0.1, 2: 0.1, 3: 0.1, 4: 0.2, 5: 0.3, 6: 0.47 };
const HARD_ODDS = { 0: 0.05, 1: 0.05, 2: 0.05, 3: 0.05, 4: 0.1, 5: 0.2, 6: 0.5 };
const ALT_ODDS = { 4: 0.1, 5: 0.3, 6: 0.5 };
const AUG7_ODDS = 0.3;    // 7(♭13) → aug7
const FLAT5_ODDS = 0.3;   // HARD: ♭13 → ♯5, ♯11 → ♭5
// 화성 모드(무작위 코드 모드, o.stage)는 화성 범위와 상관없이 (사용자 결정 2026-11-16 — 무작위 코드라 8마디보다 자주):
//   텐션이 붙는 비율 35% · 그중 괄호 안 2개 40%('최대 2개'·HARD) · HARD 텐션 코드 25%(다이아토닉부터)
//   HARD 7alt(SubV7부터): 마이너로 해결하는 도미넌트 7(SubV7·모달 도미넌트 제외)은 텐션 대신 바로 25%, 그 밖에는 alt 조건이 맞으면 35%
//   다이아토닉 범위(난이도 1)는 지금처럼 조의 음계 음인 텐션만
//   [더보기]의 텐션 비중 높이기(o.tenUp): 텐션 75% · HARD 텐션 코드 35% · 마이너로 해결하는 도미넌트 7의 7alt 50% (2개·그 밖 7alt는 같음)
const H_TEN = 0.35, H_TWO = 0.4, H_HARD = 0.25, H_ALT = 0.35, H_ALT_MINOR = 0.25;
const UP_TEN = 0.75, UP_HARD = 0.35, UP_ALT_MINOR = 0.5;

/**
 * 역할 + 코드 종류 → 엔진 코드 (q). 텐션은 위 규칙대로, 베이스("3" 등)가 있으면 분수코드.
 * o.scale = 조의 음계 pc 집합(난이도 0·1의 텐션 거르기용)
 * @returns q 또는 null(엔진이 쓰지 않는 철자)
 */
function makeChord(role, typeId, bass, o, rnd) {
  let type = Engine.BY_ID[typeId];
  let tens = [], alt = false;
  const level = o.level ?? 6;
  // 텐션 (7화음만). 마이너로 해결하는 도미넌트는 ♭9·♯9·♭13, 메이저로 해결하면 9·13·♯11·♭9
  const H = o.stage != null;   // 화성 모드 (위 H_TEN 등)
  const twoOk = o.tension === "2" || o.tension === "hard";
  const must = o.must;   // 8마디 보장(ensureTension)이 다시 만들 때: "1" 텐션 · "2" 괄호 안 2개 · "hard" 텐션 코드
  const two = twoOk && (must === "2" || rnd() < (H ? H_TWO : TWO_ODDS[level] || 0));   // 이 코드는 괄호 안 2개까지
  const canTen = type.seventh && !role.sus && typeId !== "dim7" && typeId !== "mM7" && (typeId !== "m7b5" || two);
  // 화성 모드 HARD: 마이너로 해결하는 도미넌트 7은 텐션 대신 바로 7alt (위 H_ALT_MINOR)
  if (H && o.tension === "hard" && o.stage >= 2 && typeId === "dom7" && !role.sus && !role.lyd && role.targetMinor && rnd() < (o.tenUp ? UP_ALT_MINOR : H_ALT_MINOR)) alt = true;
  else if (o.tension !== "off" && canTen && (must || rnd() < (H ? (o.tenUp ? UP_TEN : H_TEN) : TEN_ODDS[level] ?? 0.6))) {
    {
      let pool = type.ten.slice();
      // SubV7·모달 도미넌트 7은 리디안 도미넌트(9·♯11·13)
      if (typeId === "dom7") pool = pool.filter(t => (role.lyd ? ["9", "#11", "13"] : role.targetMinor ? ["b9", "#9", "b13"] : ["9", "13", "#11", "b9"]).includes(t));
      if (level <= 1 && o.scale) pool = pool.filter(t => o.scale.has((role.root.pc + Engine.TEN[t][0]) % 12));
      const n = two && type.maxTen !== 1 ? 2 : 1;   // m7(♭5)는 텐션 1개 = 괄호 안 2개
      while (tens.length < n && pool.length) {
        const t = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
        if (tens.every(u => Engine.TEN[u][1] !== Engine.TEN[t][1])) tens.push(t);
      }
      tens.sort((p, q) => Engine.TEN_ORDER.indexOf(p) - Engine.TEN_ORDER.indexOf(q));
      // HARD: 9·13·11을 텐션 코드 이름으로 (M7+9 → M9, 7+13 → 13, m7+11 → m11 …), 텐션 코드는 추가 텐션 1개까지 (사용자 결정)
      if (o.tension === "hard" && (must === "hard" || rnd() < (H ? (o.tenUp ? UP_HARD : H_HARD) : HARD_ODDS[level] || 0))) {
        const conv = { M7: [["13", "M13"], ["9", "M9"]], m7: [["11", "m11"], ["9", "m9"]], dom7: [["13", "dom13"], ["9", "dom9"]] }[typeId] || [];
        const hit = conv.find(([t]) => tens.includes(t));
        if (hit) { type = Engine.BY_ID[hit[1]]; tens = tens.filter(t => t !== hit[0] && (hit[0] !== "13" || t !== "9")).slice(0, 1); }
      }
      // 7alt (2026-11-13 사용자 결정): 난이도 4부터, 텐션이 alt 조건(♭9·♯9·♭13 중 하나 이상, 9·13 없음)이면 4 10% · 5 30% · 6 50% (HARD면 +10%)
      const altOk = type.id === "dom7" && tens.some(t => ["b9", "#9", "b13"].includes(t)) && !tens.some(t => ["9", "13"].includes(t));
      if (altOk && (H && o.tension === "hard" ? o.stage >= 2 && rnd() < H_ALT : level >= 4 && rnd() < ALT_ODDS[Math.min(level, 6)] + (o.tension === "hard" ? 0.1 : 0))) { alt = true; tens = []; }
      // aug7 (2026-11-15 사용자 결정): 도미넌트 7에 ♭13 하나만 붙었으면 30%로 aug7(진행의 기호 표기에 따라 aug7 또는 +7) — 텐션 옵션이 켜져 있으면 난이도 상관없이
      if (!alt && type.id === "dom7" && tens.length === 1 && tens[0] === "b13" && rnd() < AUG7_ODDS) { type = Engine.BY_ID.aug7; tens = []; }
      // HARD에서만 ♯5·♭5 표기 (2026-11-15 사용자 결정): 도미넌트 계열(7·9·13)에 ♭13·♯11 중 하나만 있으면 30%로 ♭13 → ♯5, ♯11 → ♭5 (둘 다 있으면 그대로)
      if (!alt && o.tension === "hard" && type.dominant) {
        const swaps = [["b13", "#5"], ["#11", "b5"]].filter(([a]) => tens.includes(a));
        if (swaps.length === 1 && rnd() < FLAT5_ODDS) {
          tens = tens.map(t => (t === swaps[0][0] ? swaps[0][1] : t));
          tens.sort((p, q) => Engine.TEN_ORDER.indexOf(p) - Engine.TEN_ORDER.indexOf(q));
        }
      }
    }
  }
  const m = type.std[0].match(/^(.*)\((.*)\)$/);
  const head = alt ? "7alt" : m ? m[1] : type.std[0];
  const items = alt ? [] : (m ? m[2].split(",") : []).concat(tens.map(Engine.tenText));
  const q = Engine.rebuild({ l: role.root.l, a: role.root.a, type: type.id, tens, alt, head, items }, { optE: true, loose: !!o.loose });
  if (!q) return null;
  q.rootName = role.root.name; q.symbol = q.rootName + q.label;   // 철자 정리(tidy)한 근음 이름으로
  q.bassPc = q.rootPc;
  if (bass && o.slash) {
    const [semi, deg] = bass === "3" ? [thirdOf(type.id), 3] : bass === "5" ? [fifthOf(type.id), 5] : BASS[bass];
    const b = spell(role.root, semi, deg);
    // 베이스가 실제 구성음일 때만 (7alt는 완전5도가 없어 G7alt/D가 되면 틀린 코드 — 그때는 기본형으로)
    if (q.tones.some(t => t.pc === b.pc)) Object.assign(q, { bass: b.name, bassPc: b.pc, slash: "inv", symbol: q.symbol + "/" + b.name });
  }
  return q;
}

/**
 * 역할을 코드로 (기본형): 코드 종류를 비율대로. 분수코드 허용이면 V7sus4 자리·(난이도 4부터) 도미넌트·토닉·IV 자리를 가끔 하이브리드로.
 * 전위형은 여기서 붙이지 않음 — bassLine이 진행을 다 만든 뒤에. forced = 패턴이 정한 { type, bass }(라인 클리셰)
 */
function realize(role, o, rnd, forced) {
  const typeId = forced?.type || pickBy(role.types, t => t[1], rnd)[0];
  const h = forced ? null : hybridFor(role, o, rnd);
  if (h !== null) return h || null;
  const q = makeChord(role, typeId, forced?.bass || null, o, rnd);
  if (q?.bass) q.why = "pattern";
  return q;
}

/** 이 역할 자리를 하이브리드로 바꿀지 — 하이브리드 q(철자가 안 되면 undefined/false) 또는 null(바꾸지 않음) */
function hybridFor(role, o, rnd) {
  if (!o.slash) return null;
  const hyb = (...a) => makeHybrid(...a) || false;   // 철자가 안 되는 하이브리드는 false — realize가 null을 돌려 다시 뽑게(예전 그대로)
  if (role.sus && rnd() < (SUS_HYBRID_ODDS[o.level] ?? 0.2)) return hyb(role, susHybrids(o.level), o, rnd);
  const harmony = o.stage != null, dims = harmony && o.stage >= STAGE_DIM;   // 화성 모드 (위 HARMONY_SWAP)
  const swap = harmony ? (o.stage >= 3 ? (o.slashUp ? UP_SWAP : HARMONY_SWAP) : 0) : SWAP_ODDS[o.level] || 0;
  if (swap && rnd() < swap) {
    if (isDominant(role) && !role.sus && (role.id === "V" || role.kind === "sec")) return hyb(role, dims ? [...susHybrids(o.level), ...DOM_DIM] : susHybrids(o.level), o, rnd);
    if (role.kind === "dia" && ["I", "i", "IV", "iv"].includes(role.id)) return hyb(role, harmony && !dims ? PEDAL_HYBRIDS.filter(h => h[2] !== "dim7") : PEDAL_HYBRIDS, o, rnd);
    if (dims && role.kind === "dia" && ["II", "VI"].includes(role.id)) return hyb(role, DIM_PEDAL, o, rnd);
  }
  return null;
}

const step = (a, b) => { const d = iv(a, b); return d === 1 || d === 2 ? 1 : d === 10 || d === 11 ? -1 : 0; };   // 순차 상행 1 · 하행 -1 · 아니면 0

/** 전위형 후보: [베이스 종류, 근음에서 반음, 도수] — sus는 3음 없음, M7의 7음 베이스(CM7/B)·6음 베이스는 부딪혀서 안 씀, dim7·aug는 전위 안 함 */
function inversionsOf(q) {
  const t = q.type;
  if (q.alt || /^(dim7|aug)/.test(t)) return [];
  const list = [];
  if (!/sus/.test(t)) list.push(["3", thirdOf(t), 3]);
  list.push(["5", fifthOf(t), 5]);
  if (hasMinor7(t)) list.push(["b7", 10, 7]);
  return list;
}

/** 이 베이스(전위형)가 다음 베이스에 요구하는 해결 — 지키면 true */
function resolves(kind, role, bass, next) {
  if (kind === "b7") return next === bass || step(bass, next) === -1;          // 7음 베이스: 아래로 순차 (페달이면 그대로)
  if (kind === "3" && role && isDominant(role)) return iv(bass, next) === 1;    // 도미넌트의 이끔음 베이스: 반음 위로
  return true;
}

/**
 * 베이스 라인 단계: 기본형으로 만든 진행에 전위형을 붙임 (위 설명 참고). 같은 마디의 같은 이름 코드(C – C)는 반드시 전위형으로 바꿈.
 * @param chords  [q] 진행 순서대로 (q.roleObj = 역할), 이 함수가 q를 바꿈
 * @param flat    자리 목록 { bar, idx, len … }
 * @param keys    자리마다 그 키 (페달의 토닉·도미넌트)
 * @param random  개연성 랜덤 — 용법·해결 없이 코드마다 RANDOM_INV
 */
function bassLine(chords, flat, o, rnd, fits, keys, random = false) {
  if (!o.slash) return;
  const n = chords.length;
  const upper = c => c.rootName + c.label;   // 베이스를 뺀 코드 이름
  for (let i = 0; i < n; i++) {
    const tonic = keyPc(keys[i]), dominant = (tonic + 7) % 12;
    // 화성 모드(o.stream): 첫 코드의 앞은 앞 묶음의 마지막 코드, 마지막 코드의 뒤는 아직 모름(한 바퀴 돌지 않음)
    const q = chords[i], role = q.roleObj, prev = i ? chords[i - 1] : o.stream?.before || undefined, nextQ = o.stream && i === n - 1 ? { bassPc: NaN } : chords[(i + 1) % n];
    const sameBarPrev = i && flat[i - 1].bar === flat[i].bar ? prev : null;
    const must = !!(sameBarPrev && sameBarPrev.symbol === q.symbol);   // C – C (같은 마디) → 이름이 달라지게
    if (q.bass || !role || /^cliche/.test(q.pattern || "")) continue;   // 하이브리드·라인 클리셰는 그대로
    const prevBass = prev ? prev.bassPc : null, next = nextQ.bassPc;
    // 앞 코드의 전위가 이 코드의 베이스에 기대고 있으면(7음·이끔음 해결, 경과 베이스의 방향) 그걸 깨는 전위는 안 됨
    const before2 = i >= 2 ? chords[i - 2] : null;
    const prevNeeds = b => !prev || prev.slash !== "inv" || random ||
      (resolves(prev.invKind, prev.roleObj, prev.bassPc, b) && (prev.why !== "passing" || (before2 && step(before2.bassPc, prev.bassPc) === step(prev.bassPc, b))));
    const opts = inversionsOf(q).map(([kind, semi, deg]) => ({ kind, semi, deg, pc: (q.rootPc + semi) % 12 }))
      .filter(x => q.tones.some(t => t.pc === x.pc) && prevNeeds(x.pc) && (random || resolves(x.kind, role, x.pc, next)));
    let pick = null;
    if (random) {
      if (opts.length && (must || rnd() < RANDOM_INV)) pick = { ...opts[Math.floor(rnd() * opts.length)], why: "random" };
    } else {
      const uses = [];
      for (const x of opts) {
        if (prevBass != null && step(prevBass, x.pc) && step(prevBass, x.pc) === step(x.pc, next)) uses.push({ ...x, why: "passing" });
        else if (prev && upper(prev) === upper(q)) uses.push({ ...x, why: "same" });   // 같은 코드 안의 전위 (C – C/G)
        else if (o.level === 0) continue;   // 난이도 0: 순차 베이스와 같은 코드 안의 전위만 (2026-11-15)
        else if (x.kind === "5" && /^(I|i)$/.test(q.role) && isDominant(nextQ.roleObj || {}) && nextQ.rootPc === x.pc) uses.push({ ...x, why: "cad64" });
        // 페달: 토닉 베이스를 유지(C – F/C), 또는 도미넌트 베이스를 유지하고 다음도 그 베이스(G – C/G – G7)
        else if (prevBass === x.pc && (x.pc === tonic || (x.pc === dominant && next === dominant))) uses.push({ ...x, why: "pedal" });
      }
      if (must && opts.length) pick = (uses.length ? uses : opts.map(x => ({ ...x, why: "same" })))[Math.floor(rnd() * (uses.length || opts.length))];
      else if (uses.length && rnd() < (o.slashUp ? UP_USE : USE_ODDS[o.chance] || 0)) pick = uses[Math.floor(rnd() * uses.length)];
      else if (opts.length && rnd() < (o.slashUp && o.stage >= 1 ? UP_FREE : FREE_ODDS[o.level] || 0)) pick = { ...opts[Math.floor(rnd() * opts.length)], why: "free" };
    }
    if (!pick) continue;
    const b = spell(role.root, pick.semi, pick.deg);
    const inv = { ...q, bass: b.name, bassPc: b.pc, slash: "inv", invKind: pick.kind, why: pick.why, symbol: q.symbol + "/" + b.name };
    // 긴 코드 자리 규칙: 이 마디의 다른 코드(앞·뒤 모두 — 화성은 이미 다 정해짐)와 함께 검사
    const barOthers = chords.filter((_, k) => k !== i && flat[k].bar === flat[i].bar);
    if (!fits(inv, flat[i], barOthers)) continue;
    if (sameBarPrev && sameBarPrev.symbol === inv.symbol) continue;
    Object.assign(q, inv);
  }
}

/** 개연성 3의 "뜬금없는" 코드: 아무 근음의 dim7(어센딩처럼) 또는 도미넌트 7(완전5도 아래로 가려 함) */
function surprise(rnd, level) {
  const r0 = Math.floor(rnd() * 12);
  const root = tidy(Engine.spellTone({ l: 0, a: 0 }, r0, [1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 7, 7][r0]));   // C D♭ D E♭ E F G♭ G A♭ A B♭ B
  return level >= 3 && rnd() < 0.5   // dim7은 난이도 3부터
    ? { id: "surprise", root, types: [["dim7", 1]], kind: "surprise", fn: "D", target: (r0 + 1) % 12, dimKind: "asc" }
    : { id: "surprise", root, types: [["dom7", 1]], kind: "surprise", fn: "D", target: (r0 + 5) % 12 };
}

// ---------- 박 위치 ----------
/** 마디 안 자리의 강약 (사용자 결정): 2+2 강약 · 2+1+1 강강약 · 1+1+2 강약강 · 1+1+1+1 강약강약 · 3+1·1+3 강약. 한 마디 하나면 짝수 마디가 약 */
export function strong(lens, i, bar) {
  if (lens.length === 1) return bar % 2 === 0;
  const k = lens.join("+");
  if (k === "2+1+1") return i < 2;
  if (k === "1+1+2") return i !== 1;
  return i % 2 === 0;
}

// ---------- 난이도 5: 다른 키로 전조 (사용자 결정 2026-11-14) ----------
// 1마디는 처음 키 X, 2~7마디는 다른 키 Y만 또는 Y → Z, 8마디는 다시 X(X 문법으로 1마디에 이어짐). 키가 바뀌는 자리는 정해 두지 않음(keyPlan).
// 다른 키 고르기: 지금 키 으뜸음에서 위로 잰 반음 → 키 하나의 가중치 — 미디언트(장3도·단3도 위아래) 13 · 완전5도 위아래 11 · 장2도 7 · 단2도 5 · 증4도 4.
//   장·단조는 같은 조 80% · 반대 조 20% (반대 조가 나란한조면 그 몫도 같은 조로 — 구성음이 같아 전조로 안 들려서).
//   Z는 Y에서 같은 규칙으로(X·Y와 같은 키는 빼고). Z → X 복귀는 도착 키가 정해져 있어 이 확률을 쓰지 않음
const KEY_STEP = { 3: 13, 4: 13, 8: 13, 9: 13, 5: 11, 7: 11, 2: 7, 10: 7, 1: 5, 11: 5, 6: 4 };
const OTHER_MODE = 0.2;
const TWO_KEYS = 0.5;   // 다른 키가 둘(Y → Z)일 비율
const keyPc = k => Engine.pcOf(k.l, k.a);
const sameKey = (a, b) => keyPc(a) === keyPc(b) && a.minor === b.minor;
/** 으뜸음 pc의 키 — 철자는 조 목록(MAJOR_KEYS·MINOR_KEYS)의 이름 (G♭장조·F♯단조 등) */
function keyOfPc(pc, minor) {
  const [name] = (minor ? MINOR_KEYS : MAJOR_KEYS).find(([n]) => { const p = parseName(n); return Engine.pcOf(p.l, p.a) === pc; });
  return { ...parseName(name), minor, name: name + (minor ? "m" : "") };
}
function nextKey(from, avoid, rnd) {
  const list = [];
  for (const [step, w] of Object.entries(KEY_STEP)) {
    const pc = (keyPc(from) + +step) % 12;
    const relative = +step === (from.minor ? 3 : 9);
    list.push([keyOfPc(pc, from.minor), w * (relative ? 1 : 1 - OTHER_MODE)]);
    if (!relative) list.push([keyOfPc(pc, !from.minor), w * OTHER_MODE]);
  }
  return pickBy(list.filter(([k]) => !avoid.some(a => sameKey(a, k))), x => x[1], rnd)[0];
}

// 키가 바뀌는 자리: 2마디 첫 박 ~ 8마디 첫 박 사이의 코드 자리(마디 첫 박은 ×2). 첫 전조는 4마디 첫 박까지, X로 돌아오는 건 6마디 첫 박부터(다른 키가 2마디 이상 들리게).
// 전조 사이 최소 간격(docs §10.4): 개연성 1 2마디 · 2 1마디 · 3 반 마디 — 그리고 코드 2개 이상
const MIN_GAP = { 1: 2, 2: 1, 3: 0.5 };
/** 자리마다 쓸 키: { keys: [X, Y, (Z)], at: [자리마다 keys의 번호] }. 난이도 4까지는 모두 X (난수를 쓰지 않음 — 예전 진행과 똑같이) */
function keyPlan(X, flat, slots, o, rnd) {
  const keys = [X];
  if (o.level < 5) return { keys, at: flat.map(() => 0) };
  keys.push(nextKey(X, keys, rnd));
  if (rnd() < TWO_KEYS) keys.push(nextKey(keys[1], keys, rnd));
  const order = [...keys.keys(), 0];   // X → Y (→ Z) → X
  const m = order.length - 1;
  const pos = n => flat[n].bar + flat[n].start / slots[flat[n].bar].reduce((a, s) => a + s.len, 0);
  const cands = flat.map((_, n) => n).filter(n => pos(n) >= 1 && pos(n) <= 7);
  const gap = MIN_GAP[o.chance] || 0.5;
  let pts = null;
  for (let t = 0; t < 300 && !pts; t++) {
    const p = Array.from({ length: m }, () => pickBy(cands, n => (flat[n].idx === 0 ? 2 : 1), rnd)).sort((a, b) => a - b);
    if (pos(p[0]) <= 3 && pos(p[m - 1]) >= 5 && p.every((x, i) => !i || (x - p[i - 1] >= 2 && pos(x) - pos(p[i - 1]) >= gap))) pts = p;
  }
  pts = pts || (m === 2 ? [1, 6] : [1, 4, 7]).map(b => flat.findIndex(s => s.bar === b));
  return { keys, at: flat.map((_, n) => order[pts.filter(p => p <= n).length]) };
}

// 키가 바뀌는 자리의 코드 (사용자 결정 2026-11-14 "셋 다"): 피벗 · 새 키의 V7이나 II로 들어가기 · 직접 이동(새 키 토닉) 비율 — 개연성 3은 직접 이동을 더 자주
//   피벗: 앞 키의 문법으로 고른 코드가 새 키에도 있는 코드(근음·코드 종류가 같음)면 새 키의 그 기능으로 다시 읽음 — 점수 × 새 키에서의 기능 흔함(COMMON, docs §10.2)
//   피벗이 될 코드가 없으면 V7·II로
const MOD_HOW = { 1: [0.5, 0.4, 0.1], 2: [0.45, 0.35, 0.2], 3: [0.35, 0.3, 0.35] };
const COMMON = { dia: 1, sec: 0.8, ii: 0.7, sdm: 0.6, subv: 0.5, modal: 0.4, dim: 0.4 };
// 새 키 확인(docs §10.4): 바뀐 코드부터 3코드 안에 새 키의 토닉·V7(sus)·V7의 II가 나오도록 점수 ×4 — 개연성 1은 반드시(못 하면 다시 만듦) · 2 70% · 3 30%
const CONFIRM = { 1: 1, 2: 0.7, 3: 0.3 };
/** 앞 키의 역할 r을 새 키에서 다시 읽기 → [새 키의 역할, 같은 코드 종류, 흔함] (가장 흔한 기능 하나), 없으면 null */
function reread(r, roles) {
  let best = null;
  for (const x of roles) {
    const t = x.root.pc === r.root.pc && r.types.find(([id]) => x.types.some(([j]) => j === id));
    const w = x.kind === "ii" && x.dominant.startsWith("subv") ? COMMON.subv * COMMON.ii : COMMON[x.kind] || 0;   // SubV7의 Related II는 0.35
    if (t && w > (best?.[2] || 0)) best = [x, t[0], w];
  }
  return best;
}
/** 키 하나에서 쓸 것들: 역할·표·패턴 */
function makeEnv(key, o) {
  const roles = stageRoles(buildRoles(key, o.level), o.stage, key);
  const byId = Object.fromEntries(roles.map(r => [r.id, r]));
  const ctx = { table: key.minor ? TABLE_MINOR : TABLE_MAJOR, rows: rowsFor(key.minor), byId, level: o.level, chance: o.chance, count: f => roles.filter(f).length || 1 };
  const tonic = byId[key.minor ? "i" : "I"];
  const iiV = roles.find(r => (r.iiOf || []).includes("V") || (r.kind === "ii" && r.dominant === "V"));
  return { key, roles, byId, ctx, tonic, iiV, confirms: r => r === tonic || r === byId.V || r === byId.Vsus || r === iiV };
}

// ---------- 무작위 코드 모드의 화성 모드 (사용자 결정 2026-11-16) ----------
// 코드 생성 방식 [화성]: 코드 종류·베이스를 고르지 않고 키·기능 문법(난이도 1~4)으로 끝없이.
// 화성 범위(누적) 0 다이아토닉 · 1 세컨더리 도미넌트 · 2 SubV7 · 3 SDM · 4 Diminished · 5 모달 인터체인지 (처음 3)
//   다이아토닉 = 난이도 1(장·단조, V7sus4, 머니코드) · 세컨더리 = 2(+ Related II, Extended) · SubV7·SDM·Diminished = 난이도 3을 셋으로 나눔 · 모달 = 4(+ 7alt)
// 코드 8개를 한 묶음으로 만들고(4번째 반종지 · 8번째 종지 — 개연성 1), 다음 묶음은 앞 묶음의 마지막 코드에서 이어짐. 강약은 코드 순서대로 번갈아.
// 키 고정 Off: 어느 코드에서나 전조할 수 있음 — 한 키에 최소 MOD_MIN코드 머문 뒤, 코드마다 MOD_ODDS (평균 약 8코드마다 한 번 — 측정해서 맞춘 값).
//   키 고르기·넘어가는 방법·새 키 확인은 난이도 5와 같음(nextKey · MOD_HOW · CONFIRM). 묶음의 첫 코드에서는 바뀌지 않음(앞 묶음과 이어지는 자리라서)
export const STAGES = ["dia", "sec", "subv", "sdm", "dim", "modal"];
const STAGE_LEVEL = [1, 2, 3, 3, 3, 4];
const STAGE_DIM = 4;
const MOD_MIN = 2;
const MOD_ODDS = 0.16;
// 다이아토닉 연속 줄이기 (사용자 결정 2026-11-16, 화성 범위가 세컨더리 이상일 때): 다이아토닉이 2개 이어진 뒤부터 다음 다이아토닉 점수를 하나마다 ×0.4
//   (3번째 ×0.4 · 4번째 ×0.16 · 5번째 ×0.064 …). 묶음을 넘어서도 이어서 셈.
//   패턴도: 패턴 안에서 가장 길게 이어지는 다이아토닉 L개(묶음 첫 자리면 앞에서 이어진 수까지 더함)마다 0.4^(L−2)의 확률로만 넣음 — 1-6-2-5 16% · 2-5-1 40% · 하행 베이스 0.4%
const DIA_DECAY = 0.4;
/** 화성 모드에서 다이아토닉으로 세는 코드: 역할이 다이아토닉이고, 코드 구성음과 베이스가 모두 그 키의 음계 안(단조는 이끔음도) — 텐션 음은 보지 않음.
 *  Dm7/G·FM7/G는 다이아토닉, D/C·Fm/G·B°7/C는 아님 (사용자 결정 2026-11-16) */
export function diatonicIn(q, key) {
  if (q.kind !== "dia" || !key) return false;
  const sc = scaleOf(key);
  if (key.minor) sc.add((keyPc(key) + 11) % 12);
  return q.tones.every(t => t.role !== "chord" || sc.has(t.pc)) && (q.bassPc == null || sc.has(q.bassPc));
}
// 디미니시드·SubV7 비중 (사용자 결정 2026-11-16 — 목표 SubV7 약 7.5% · 디미니시드 약 5%, 개연성마다 같게): 패턴이 정하지 않은 자리마다 아래 확률로
//   그 자리에 올 수 있는(점수가 있는) 디미니시드 / SubV7 중에서 점수 비율대로 고름. 저절로 나오는 몫을 빼고 측정해서 맞춘 값. 화성 범위에 들어 있을 때만
const PICK_ODDS = { dim: { 1: 0.155, 2: 0.065, 3: 0.025 }, subv: { 1: 0.045, 2: 0.035, 3: 0.045 } };
/** 화성 범위로 역할 거르기 (SubV7 단계는 SDM·디미니시드 없이, SDM 단계는 디미니시드 없이) */
function stageRoles(roles, stage, key) {
  if (stage == null) return roles;
  if (stage === 2) roles = roles.filter(r => r.kind !== "dim" && r.id !== "viio" && r.kind !== "sdm");
  if (stage === 3) roles = roles.filter(r => r.kind !== "dim" && r.id !== "viio");
  // SDM부터 mM7·augM7을 원형 코드 자리의 드문 코드 종류로 (아래 LINE_TYPE)
  if (stage >= 3) roles = roles.map(r => (lineType(r, key) && !r.types.some(t => t[0] === lineType(r, key)) ? { ...r, types: [...r.types, [lineType(r, key), LINE_W]] } : r));
  return roles;
}
// ---------- 화성 모드의 mM7·augM7 (사용자 결정 2026-11-16) ----------
// 라인 클리셰 대신: SDM 범위부터 아래 자리의 코드 종류로 드물게(LINE_W), 그리고 같은 근음의 원형 코드와 이웃할 확률을 높임 —
//   앞: 원형 코드(Am7·Am6·Am, CM7·C6·C) 다음 자리가 LINE_FWD로 같은 근음의 mM7·augM7 (Am7 – AmM7)
//   뒤: mM7·augM7 다음 자리가 LINE_BACK으로 같은 근음의 원형 코드 (AmM7 – Am7)
// 자리: mM7 = 장조 IIm7·IIIm7·VIm7 · SDM IVm, 단조 Im·IVm / augM7 = 장조 I·IV, 단조 ♭III·♭VI. 비율은 측정해서 맞춘 값
const LINE_TYPE = { major: { II: "mM7", III: "mM7", VI: "mM7", I: "augM7", IV: "augM7" }, minor: { i: "mM7", iv: "mM7", bIII: "augM7", bVI: "augM7" } };
const LINE_W = 0.012, LINE_FWD = 0.022, LINE_BACK = 0.5;
/** 그 역할 자리에 쓸 mM7·augM7 (없으면 null) */
function lineType(role, key) {
  if (role.kind === "dia") return LINE_TYPE[key.minor ? "minor" : "major"][role.id] || null;
  return role.kind === "sdm" && role.id === "iv" && !key.minor ? "mM7" : null;
}
/** 바로 앞 코드 q(역할 role)를 보고 이번 자리를 같은 근음의 mM7·augM7 / 원형 코드로 할지 — 코드 종류 id 또는 null */
function lineNeighbor(q, role, key, rnd) {
  const lt = role && q && q.slash !== "hybrid" && lineType(role, key);
  if (!lt) return null;
  const plain = role.types.filter(t => t[0] !== lt);
  if (q.type === lt) return rnd() < LINE_BACK ? pickBy(plain, t => t[1], rnd)[0] : null;
  return plain.some(t => t[0] === q.type) && rnd() < LINE_FWD ? lt : null;
}
const STREAM_ENVS = new Map();
/** 화성 모드의 키 env — 묶음이 바뀌어도 같은 역할 객체를 쓰게(앞 묶음의 마지막 코드에서 이어 가려고) 캐시 */
function streamEnv(key, o) {
  const id = key.name + "|" + o.stage + "|" + o.chance;
  if (!STREAM_ENVS.has(id)) STREAM_ENVS.set(id, makeEnv(key, o));
  return STREAM_ENVS.get(id);
}
/** 키 이름(MAJOR_KEYS·MINOR_KEYS의 철자)으로 키 */
export function keyNamed(name, minor) {
  return { ...parseName(name), minor, name: name + (minor ? "m" : "") };
}
export const KEY_NAMES = { major: MAJOR_KEYS.map(k => k[0]), minor: MINOR_KEYS.map(k => k[0]) };

/**
 * 화성 모드의 코드 8개 (한 묶음).
 * @param h      { stage 0~5, chance 1~3, tension, slash, tenUp·slashUp(비중 높이기), key: 고정 키(없으면 키 고정 Off) }
 * @param state  이어 가기 상태 { key, since(이 키에서 지난 코드 수), before(앞 묶음의 마지막 코드), count(지금까지 낸 코드 수) } — 이 함수가 바꿈. 처음엔 {}
 * @returns [q × 8]
 */
export function harmonyPhrase(h, state, rnd = Math.random) {
  const N = 8;
  if (h.key) state.key = h.key;
  if (!state.key || (h.key && !sameKey(state.key, h.key))) { state.key = h.key || chooseKey(rnd, 1); state.since = 0; state.before = null; }
  const keys = [state.key], at = [];
  let since = state.since || 0;
  for (let n = 0; n < N; n++) {
    if (!h.key && n > 0 && since >= MOD_MIN && rnd() < MOD_ODDS) { keys.push(nextKey(keys.at(-1), [keys.at(-1)], rnd)); since = 0; }
    at.push(keys.length - 1); since++;
  }
  const count = state.count || 0;
  const slots = Array.from({ length: N }, (_, n) => [{ len: 4, start: 0, strong: (count + n) % 2 === 0 }]);
  const o = { tension: h.tension, slash: h.slash, tenUp: !!h.tenUp, slashUp: !!h.slashUp, level: STAGE_LEVEL[h.stage], stage: h.stage, chance: h.chance, stream: { keys, at, before: state.before || null, diaRun: state.diaRun || 0 } };
  const g = generateGrammar(o, slots, rnd);
  const chords = g.chords.flat();
  let diaRun = state.diaRun || 0;
  chords.forEach((q, n) => { diaRun = diatonicIn(q, keys[at[n]]) ? diaRun + 1 : 0; });
  Object.assign(state, { key: keys[at[N - 1]], since, before: chords[N - 1], count: count + N, diaRun });
  return chords;
}

// ---------- 한 진행 만들기 ----------
/**
 * 난이도 1·2 코드진행.
 * @param o       { tension, slash, level(0~3), chance(1~3) }
 * @param slots   [[{ len, start, strong, longOk }] × 8] — 마디 나누기(progression.js가 정함)
 * @param rnd     난수
 * @param fits    (q, slot) => boolean — 그 자리에 그 코드를 써도 되는지(긴 코드 자리 규칙 등, progression.js가 줌)
 * @returns { key, chords: [[q × 마디의 자리 수] × 8], violations }
 */
export function generateGrammar(o, slots, rnd, fits = () => true) {
  let best = null;
  for (let t = 0; t < RETRIES; t++) {
    const r = (o.level >= 6 ? attempt6 : attempt)(o, slots, rnd, fits);
    if (!best || r.violations.length < best.violations.length) best = r;
    if (!r.violations.length) break;
  }
  if (!o.stream) ensureTension(best, o, slots, rnd, fits);
  return best;
}

// ---------- 텐션 옵션 보장 (사용자 결정 2026-11-17) ----------
// 8마디 하나에 옵션대로 최소 하나: 1개 → 텐션이 붙은 코드 · 최대 2개 → 괄호 안이 2개인 코드(m7(♭5,9)도) · HARD → 텐션 코드(M9·m11·13 …) 또는 7alt
// 없으면 코드 하나를 같은 역할·같은 종류로 다시 만들어 텐션을 붙임 (진행은 그대로). 기존 확률은 그대로라 그만큼 텐션 비율이 올라감
// 붙일 수 없는 코드는 건너뜀: 하이브리드 · 라인 클리셰 · 3화음·sus·dim7·mM7 · 이미 텐션 코드인 것, 긴 코드 자리 규칙·조건 검사를 새로 어기는 경우
const TEN_CHORD = /^(M9|M13|m9|m11|dom9|dom13)$/;
const MUST = {
  1: q => q.tens.length > 0 || q.alt || TEN_CHORD.test(q.type),
  2: q => q.items.length >= 2,
  hard: q => q.alt || TEN_CHORD.test(q.type),
};
function ensureTension(g, o, slots, rnd, fits) {
  const ok = MUST[o.tension];
  const flat = slots.flatMap((bar, b) => bar.map((s, i) => ({ ...s, bar: b, idx: i })));
  const all = g.chords.flat();
  if (!ok || all.some(ok)) return;
  const base = check(o, g.key, flat, all, []).length;
  const order = all.map((q, n) => [n, rnd()]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  for (const n of order) {
    const q = all[n], role = q.roleObj;
    if (!role || q.slash === "hybrid" || /^cliche/.test(q.pattern || "") || !role.types.some(t => t[0] === q.type)) continue;
    const key = ALL_KEYS.find(k => k.name === q.keyName) || g.key;
    const others = all.filter((_, k) => k !== n && flat[k].bar === flat[n].bar);
    for (let t = 0; t < 12; t++) {
      const c = makeChord(role, q.type, null, { ...o, scale: scaleOf(key), must: o.tension }, rnd);
      if (!c || !ok(c)) continue;
      if (q.bass) {   // 전위형은 같은 베이스로 (새 코드의 구성음일 때만)
        if (!c.tones.some(x => x.pc === q.bassPc)) continue;
        Object.assign(c, { bass: q.bass, bassPc: q.bassPc, slash: q.slash, symbol: c.symbol + "/" + q.bass });
      }
      if (!fits(c, flat[n], others)) continue;
      const before = { ...q };
      Object.assign(q, c);
      if (check(o, g.key, flat, all, []).length <= base) { q.ensured = true; return; }   // 비율 측정에서 뺄 수 있게
      for (const k of Object.keys(q)) if (!(k in before)) delete q[k];
      Object.assign(q, before);
    }
  }
}

/**
 * 코드 개연성 4 — 완전 무작위 (비추천, 사용자 결정 Q7): 그 난이도의 코드 목록 안에서 같은 비율로 아무거나. 진행 규칙 없음.
 * 바로 앞과 같은 맨 아래 음만 피하고, 긴 코드 자리(fits)는 지킴. 인자와 돌려주는 값은 generateGrammar와 같음
 */
const RANDOM_LINE = 0.04;   // 개연성 랜덤: mM7·augM7 자리에서 그 코드 종류로 바꿀 확률 (측정해서 맞춘 값)
export function generateRandom(o, slots, rnd, fits = () => true) {
  const key = chooseKey(rnd, o.level);
  o = { ...o, scale: scaleOf(key) };
  const flat = slots.flatMap((bar, b) => bar.map((sl, i) => ({ ...sl, bar: b, idx: i })));
  // 난이도 5부터 자리마다 키가 다름 (keyPlan) — 그 자리 키의 코드 목록 안에서 무작위. 6은 코드마다 아무 키
  const plan = keyPlan(key, flat, slots, o, rnd);
  const roleLists = plan.keys.map(k => buildRoles(k, o.level));
  const chords = [];
  let prevBass = null, n = 0;
  for (const bar of slots) {
    const out = [];
    for (const slot of bar) {
      // 난이도 6: 코드마다 24개 키 중 아무 키
      const six = o.level >= 6 && allEnvs(o)[Math.floor(rnd() * ALL_KEYS.length)];
      const roles = six ? six.roles : roleLists[plan.at[n]], k0 = six ? six.key : plan.keys[plan.at[n]];
      n++;
      let q = null;
      for (let k = 0; k < 40 && !q; k++) {
        // 종류별 비율: 디미니시드는 역할 수가 많아서 하나하나를 낮게(전체에서 가끔만) — 다이아토닉·세컨더리 1, II-minor 0.7, 디미니시드 0.25,
        // SubV7·서브도미넌트 마이너 0.6, 모달 인터체인지 0.4
        const role = pickBy(roles, r => ({ dia: 1, sec: 1, ii: 0.7, dim: 0.25, subv: 0.6, sdm: 0.6, modal: 0.4 })[r.kind] || 1, rnd);
        let c = realize(role, k < 30 ? o : { ...o, tension: "off", slash: false }, rnd);
        // mM7·augM7: 라인 클리셰가 없는 랜덤이라 그 자리(위 LINE_TYPE)의 코드 종류로 드물게 (난이도 2부터, 2026-11-17 사용자 결정)
        const lt = o.level >= 2 && c && !c.bass && lineType(role, k0);
        if (lt && rnd() < RANDOM_LINE) c = makeChord(role, lt, null, k < 30 ? o : { ...o, tension: "off" }, rnd);
        // 난이도 1부터: 5마디 첫 코드는 1마디 첫 코드와 다른 코드(이름 전체로 비교, 2026-11-13)
        const sameAsBar1 = o.level >= 1 && chords.length === 4 && !out.length && c && c.symbol === chords[0][0].symbol;
        if (c && !sameAsBar1 && c.bassPc !== prevBass && fits(c, slot, out)) q = tag(c, role, null, k0);
      }
      q = q || tag(makeChord(roles[0], k0.minor ? "min" : "maj", null, { ...o, tension: "off" }, rnd), roles[0], null, k0);
      out.push(q); prevBass = q.bassPc;
    }
    chords.push(out);
  }
  // 분수코드: 용법과 상관없이 코드마다 RANDOM_INV (하이브리드는 realize가 난이도별로)
  bassLine(chords.flat(), flat, o, rnd, fits, chords.flat().map(q => ALL_KEYS.find(k => k.name === q.keyName)), o.level > 0);   // 난이도 0은 랜덤에서도 용법대로
  const g = { key, keys: plan.keys, chords, violations: [] };
  ensureTension(g, o, slots, rnd, fits);
  return g;
}

/** 조의 음계 pc 집합 (단조는 자연단음계) — 난이도 0·1의 텐션 거르기용 */
const scaleOf = key => new Set((key.minor ? MINOR : MAJOR).map(x => (Engine.pcOf(key.l, key.a) + x) % 12));

/** 코드에 역할 정보를 붙임 (roleObj는 베이스 라인 단계용, keyName은 그 코드를 읽는 키(난이도 5부터 자리마다 다름) — 화면에 안 보이게 열거 안 됨) */
function tag(q, role, pattern, key) {
  Object.defineProperty(q, "roleObj", { value: role, enumerable: false, writable: true });
  if (key) Object.defineProperty(q, "keyName", { value: key.name, enumerable: false, writable: true });
  return Object.assign(q, { role: role.id, kind: role.kind, fn: role.fn, pattern });
}

function chooseKey(rnd, level) {
  const minor = level >= 1 && rnd() < 0.5;   // 장·단조 반반 (사용자 결정 19) — 난이도 0은 장조만 (2026-11-15)
  const [name] = pickBy(minor ? MINOR_KEYS : MAJOR_KEYS, k => k[1], rnd);
  return { ...parseName(name), minor, name: name + (minor ? "m" : "") };
}

function attempt(o, slots, rnd, fits) {
  const X = o.stream ? o.stream.keys[0] : chooseKey(rnd, o.level);
  o = { ...o, scale: scaleOf(X) };
  const T = TEMPERATURE[o.chance] || 1;
  const flat = slots.flatMap((bar, b) => bar.map((s, i) => ({ ...s, bar: b, idx: i })));
  // 키 계획 (난이도 5부터 다른 키 — 위 keyPlan). envs[plan.at[n]] = n번째 자리의 키
  const plan = o.stream || keyPlan(X, flat, slots, o, rnd);
  const envs = plan.keys.map(k => (o.stream ? streamEnv(k, o) : makeEnv(k, o)));
  const envAt = n => envs[plan.at[n]];
  const boundaryAt = n => n > 0 && plan.at[n] !== plan.at[n - 1];
  const out = flat.map(() => null);
  const used = [];   // 쓴 패턴 이름

  // 패턴 끼워 넣기: 1마디(그리고 개연성 1·2면 5마디)에서 확률로 — 패턴 전체가 한 키 안에 있고 키가 바뀌는 자리를 지나지 않을 때만.
  // 난이도 0·1(머니코드 중심, 2026-11-15): 도미넌트가 모두 약박에 오도록 시작 자리를 그 마디 첫 박부터 다음 마디 첫 박까지 옮겨 봄 — 맞는 자리가 없으면 그 패턴은 안 씀
  const low = o.level <= 1;
  const patOdds = (low ? MONEY_ODDS : PATTERN_ODDS)[o.chance] || 0;
  for (const startBar of [0, 4]) {
    if (rnd() >= patOdds) continue;
    const first = flat.findIndex(s => s.bar === startBar);
    const e = envAt(first);
    const firstId = it => (Array.isArray(it) ? it[0] : it);
    // 화성 모드(무작위 코드 모드, o.stage)는 그 범위에 있는 코드만으로 된 패턴 (Extended는 세컨더리부터, 백도어·플라갈 마이너는 SDM부터)
    const pats = (e.key.minor ? PATTERNS.minor : PATTERNS.major).filter(p => o.level <= (p.maxLevel ?? 6) &&
      (o.stage == null ? (p.level || 0) <= o.level : p.seq.every(it => e.byId[firstId(it)])));
    const starts = low ? flat.map((_, i) => i).filter(i => i >= first && (flat[i].bar === startBar || (flat[i].bar === startBar + 1 && flat[i].idx === 0))) : [first];
    const fitsAt = (p, start) => start + p.seq.length <= flat.length && p.seq.every((it, j) => !out[start + j] && plan.at[start + j] === plan.at[start] && !boundaryAt(start + j) &&
      !(low && flat[start + j].strong && e.byId[firstId(it)] && isDominant(e.byId[firstId(it)])));
    const pool = pats.filter(p => o.chance === 1 || !used.includes(p.name)).map(p => [p, starts.find(st => fitsAt(p, st))]).filter(([, st]) => st !== undefined)
      // 난이도 1부터: 5마디 패턴이 1마디 패턴과 같은 코드(같은 역할·종류·베이스)로 시작하지 않게 — 종류·베이스를 정하지 않은 같은 역할이면 아직 같을 수 있어 뺌
      .filter(([p, st]) => !(o.level >= 1 && startBar === 4 && st === first && out[0] && plan.at[st] === 0 && firstId(p.seq[0]) === out[0].item[0] && !Array.isArray(p.seq[0]) && out[0].item.length === 1));
    if (!pool.length) continue;
    const [p, start] = pool[Math.floor(rnd() * pool.length)];
    if (o.stream && o.stage >= 1) {   // 화성 모드: 다이아토닉 연속 줄이기 (위 DIA_DECAY)
      let run = start === 0 ? o.stream.diaRun || 0 : 0, longest = 0;
      for (const it of p.seq) { run = e.byId[firstId(it)]?.kind === "dia" ? run + 1 : 0; longest = Math.max(longest, run); }
      if (longest > 2 && rnd() >= DIA_DECAY ** (longest - 2)) continue;
    }
    used.push(p.name);
    const seq = p.alt && rnd() < p.alt.w ? p.alt.seq : p.seq;   // 같은 패턴의 다른 모양 (백도어의 ♭VII7sus4)
    seq.forEach((it, j) => { out[start + j] = { pattern: p.name, item: Array.isArray(it) ? it : [it] }; });
  }

  // 같은 코드 반복 자리 (위 REPEAT_ODDS) — 패턴이 정하지 않은 자리 중에서
  const repeatOk = o.slash && o.level <= 1;
  const spots = repeatOk ? flat.map((_, i) => i).filter(i => flat[i].idx > 0 && !out[i]) : [];
  const repeatAt = spots.length && rnd() < REPEAT_ODDS ? spots[Math.floor(rnd() * spots.length)] : -1;

  // 한 자리씩
  const chords = [];
  // 화성 모드: 앞 묶음의 마지막 코드에서 이어짐 (첫 코드 규칙 대신 그 코드에서의 점수로)
  let prev = (o.stream?.before && envAt(0).byId[o.stream.before.role]) || null, pending = null, confirm = null, unconfirmed = 0;
  let diaRun = o.stream?.diaRun || 0;   // 화성 모드: 지금까지 이어진 다이아토닉 수 (DIA_DECAY)
  const barOf = n => chords.filter((_, i) => flat[i].bar === flat[n].bar);   // 이 마디에서 이미 고른 코드들
  for (let n = 0; n < flat.length; n++) {
    const slot = flat[n], env = envAt(n), boundary = boundaryAt(n);
    const { roles, byId } = env;
    let forced = null, cand, how = null;
    const pivots = new Map();   // 피벗 후보: 앞 키의 역할 → [새 키의 역할, 코드 종류, 흔함]
    if (boundary) pending = null;
    if (out[n] && byId[out[n].item[0]]) {
      // 패턴 자리: 정해진 역할 (코드 종류·베이스가 정해져 있으면 그대로)
      const [id, type, bass] = out[n].item;
      const role = byId[id];
      if (type || bass) forced = { type: type || pickBy(role.types, t => t[1], rnd)[0], bass: bass && o.slash ? bass : null };
      cand = [[role, 1]];
    } else if (!prev) {
      // 첫 코드: 토닉 60 · II(ii) 15 · IV(iv) 15 · VI(♭VI) 10 (docs §7)
      const firsts = env.key.minor ? [["i", 60], ["ii", 15], ["iv", 15], ["bVI", 10]] : [["I", 60], ["II", 15], ["IV", 15], ["VI", 10]];
      cand = firsts.map(([id, w]) => [byId[id], w]);
    } else if (boundary) {
      // 키가 바뀌는 자리 (위 MOD_HOW): 0 피벗 · 1 새 키의 V7·II로 · 2 직접 이동
      how = pickBy([0, 1, 2], i => MOD_HOW[o.chance][i], rnd);
      if (how === 0) {
        const old = envAt(n - 1);
        for (const r of old.roles) { const x = reread(r, roles); if (x) pivots.set(r, x); }
        cand = [...pivots].map(([r, x]) => [r, Math.pow(score(r, slot, n, old), 1 / T) * x[2] * beat(r, slot)]).filter(c => c[1] > 0);
      }
      if (how === 2) cand = [[env.tonic, 1]];
      if (!cand?.length) cand = [[byId.V, beat(byId.V, slot)], [env.iiV, 1]].filter(c => c[0]);
    } else {
      // 온도는 화성 점수에만 — 박 위치(도미넌트 약박 80%)는 온도와 상관없이 같은 힘으로 (개연성이 낮아도 박 규칙은 지킴)
      cand = roles.map(r => [r, score(r, slot, n, env)]).filter(c => c[1] > 0).map(([r, s]) => [r, Math.pow(s, 1 / T) * beat(r, slot)]);
    }
    if (o.stream && !out[n] && prev && !boundary) {   // 화성 모드: 디미니시드·SubV7을 확률로 (위 PICK_ODDS)
      const pick = kind => {
        if (rnd() >= (PICK_ODDS[kind][o.chance] || 0)) return false;
        const c = roles.filter(r => r.kind === kind).map(r => [r, score(r, slot, n, env)]).filter(x => x[1] > 0).map(([r, sc]) => [r, Math.pow(sc, 1 / T) * beat(r, slot)]).filter(x => x[1] > 0);
        if (c.length) cand = c;
        return c.length > 0;
      };
      if (!(o.stage >= STAGE_DIM && pick("dim")) && o.stage >= 2) pick("subv");
    }
    if (o.stream && o.stage >= 3 && !out[n] && prev && !boundary) {   // 화성 모드: mM7·augM7과 원형 코드 이웃 (위 LINE_FWD·LINE_BACK)
      const t = lineNeighbor(chords[n - 1] || o.stream.before, prev, env.key, rnd);
      if (t && byId[prev.id] === prev) { cand = [[prev, 1]]; forced = { type: t, bass: null }; }
    }
    if (o.stream && o.stage >= 1 && !out[n] && diaRun >= 2 && !forced) cand = cand.map(([r, w]) => [r, r.kind === "dia" ? w * DIA_DECAY ** (diaRun - 1) : w]);
    // 개연성 3: 코드마다 10%로 "뜬금없는" 디미니시드·도미넌트 7 (사용자 결정) — 8마디는 난이도 3부터(2026-11-17 사용자 결정, 전엔 1부터), 화성 모드는 다이아토닉 범위 밖에서
    if (o.chance === 3 && (o.stage != null ? o.level > 0 : o.level >= 3) && !out[n] && prev && !boundary && !forced && rnd() < 0.1) cand = [[surprise(rnd, o.stage != null && o.stage < STAGE_DIM ? 2 : o.level), 1]];

    // 역할을 고르고 코드로 — 그 자리에 맞지 않으면(긴 코드 자리 등) 텐션·분수코드를 빼 보고, 그래도 안 되면 다른 역할로
    let role = null, q = null;
    const last = chords[n - 1];
    const repeat = n === repeatAt && last && !boundary && !last.bass && !/^cliche/.test(last.pattern || "") && inversionsOf(last).length > 0;
    if (repeat) { role = prev; q = { ...last }; }
    for (let k = 0; k < 8 && !q && cand.length; k++) {
      role = pickBy(cand, c => c[1], rnd)[0];
      // 피벗은 두 키에 같이 있는 코드 종류로, 철자는 새 키를 따라 (다음 코드와 같은 철자 — docs §10.5)
      const f = pivots.has(role) ? { type: pivots.get(role)[1], bass: null } : forced;
      const as = pivots.has(role) ? pivots.get(role)[0] : role;
      for (const opt of [o, o, { ...o, tension: "off" }, { ...o, tension: "off", slash: false }]) {
        const c = realize(as, opt, rnd, f && opt.slash === false ? { ...f, bass: null } : f);
        // 같은 마디에서 바로 앞과 같은 이름(C – C)은 베이스 라인 단계에서 전위형으로 바꿀 수 있을 때만
        const before = barOf(n).at(-1);
        if (c && before && before.symbol === c.symbol && !(o.slash && inversionsOf(c).length)) continue;
        if (c && fits(c, slot, barOf(n))) { q = c; break; }
      }
      if (!q) cand = cand.filter(c => c[0] !== role);
    }
    let way = null;
    if (q && pivots.has(role)) { role = pivots.get(role)[0]; way = "pivot"; }   // 피벗: 이제부터 새 키의 기능으로
    if (!q) {   // 마지막 수단: 이 키의 토닉 3화음 (짧아서 어디든 맞음)
      role = env.tonic;
      q = makeChord(role, env.key.minor ? "min" : "maj", null, { ...o, tension: "off" }, rnd);
    }
    // 라인 클리셰로 늘이기 (위 clicheFor) — 첫 코드도 클리셰의 첫 코드로 바꿈. 키가 바뀌는 자리에서는 시작하지 않고, 클리셰 전체가 한 키 안에
    const barPulses = slots[slot.bar].reduce((a, sl) => a + sl.len, 0);
    if (!o.stream && !out[n] && !boundary && !repeat && (slot.idx === 0 || (barPulses === 4 && slot.start === 2)) && o.chance <= 3 && CLICHE_DEG[role.id] && rnd() < (CLICHE_ODDS[o.chance] || 0) * CLICHE_DEG[role.id]) {
      const cl = clicheFor(role, env.key, o.level, rnd);
      const end = cl && n + cl.items.length - 1;
      const span = cl && end < flat.length ? flat[end].bar - slot.bar + 1 : 99;
      // 시작 자리: 한 마디 안이면 1~7마디 어디서든, 2마디면 1·3·5·7마디, 그보다 길면 1·5마디 — 마디 첫 박에서.
      // 4박 마디에서 2박짜리(1박 코드 둘)는 셋째 박에서도 (사용자 결정 2026-11-13)
      const pulses = cl ? cl.items.reduce((a, _, j) => a + (flat[n + j]?.len || 99), 0) : 99;
      const startOk = slot.idx === 0 ? (span === 1 ? slot.bar <= 6 : span === 2 ? [0, 2, 4, 6].includes(slot.bar) : span <= 4 && [0, 4].includes(slot.bar))
        : span === 1 && pulses === 2 && slot.bar <= 6;
      const oneKey = cl && cl.items.every((_, j) => n + j < flat.length && plan.at[n + j] === plan.at[n] && (!j || !boundaryAt(n + j)));
      if (cl && startOk && oneKey && cl.items.every((_, j) => !out[n + j]) && rnd() < (span > 2 ? CLICHE_LONG : span === 2 && cl.items.length === 2 ? CLICHE_BAR_EACH : 1)) {
        // 미리 만들어 긴 코드 자리 규칙에 맞는지 (텐션 없이)
        const pre = [];
        const ok = cl.items.every(([id, t, b], j) => {
          const c = byId[id] && makeChord(byId[id], t, b, { ...o, tension: "off" }, rnd);
          const bar = [...barOf(n + j), ...pre.filter((_, i) => flat[n + i].bar === flat[n + j].bar)];
          if (!c || !fits(c, flat[n + j], j ? bar : barOf(n))) return false;
          pre.push(c); return true;
        });
        if (ok) {
          cl.items.forEach((it, j) => { out[n + j] = { pattern: cl.name, item: it }; });
          used.push(cl.name);
          q = pre[0];
          if (q.bass) q.why = "pattern";   // 두 번째 코드부터면 첫 코드가 mM7/7
        }
      }
    }
    tag(q, role, out[n]?.pattern || null, env.key);
    // 키가 바뀐 자리: 실제로 넘어간 방법 (측정·테스트용, 화면에 안 보임)
    if (boundary) Object.defineProperty(q, "modulation", { value: way || (how === 2 && role === env.tonic ? "direct" : "dominant"), enumerable: false });
    chords.push(q);
    // 새 키 확인 (위 CONFIRM): 바뀐 코드부터 3코드 안에 새 키의 토닉·V7·II가 나왔는지
    if (boundary) {
      if (confirm?.need) unconfirmed++;   // 앞 키를 확인하기 전에 또 바뀜
      confirm = { env, left: 3, need: rnd() < (CONFIRM[o.chance] ?? 0) };
    }
    if (confirm) {
      const ok = confirm.env === env && env.confirms(role);
      if (ok || --confirm.left <= 0) { if (!ok && confirm.need) unconfirmed++; confirm = null; }
    }
    // 지연 해결 기억: 도미넌트 다음에 해결이 아닌 다이아토닉이 왔으면 다음 2코드 안에 원래 목표가 오도록 점수를 올림
    if (prev && isDominant(prev) && role.root.pc !== prev.target && role.kind === "dia" && role.fn !== "D") pending = { pc: prev.target, left: 2 };
    else if (pending && (role.root.pc === pending.pc || --pending.left <= 0)) pending = null;
    prev = role;
    diaRun = diatonicIn(q, env.key) ? diaRun + 1 : 0;
  }

  // X로 돌아온 키를 아직 확인 못 했으면 1마디로 이어지는 코드까지 봄 (8마디 → 1마디)
  if (confirm?.need && !chords.slice(0, confirm.left).some(q => confirm.env.confirms(q.roleObj))) unconfirmed++;

  /** 박 위치 점수: 도미넌트 7은 강박에서 ×0.12 (약박 80% 목표 — 측정해서 맞춘 값), 디미니시드는 ×0.5 */
  function beat(r, slot) {
    if (!slot.strong) return 1;
    return isDominant(r) ? 0.12 : r.kind === "dim" ? 0.5 : 1;
  }

  /** 다음 역할 r의 점수 (지금 = prev, e = r이 속한 키) — 기능 화성 × 새 키 확인 × 개연성 1의 악절·종지 규칙 (박 위치는 beat) */
  function score(r, slot, n, e) {
    let s = transition(prev, r, e.roles, e.ctx);
    if (s <= 0) return 0;
    if (pending && r.root.pc === pending.pc) s *= 5;
    if (r === prev && slot.idx > 0 && repeatOk) return 0;   // 같은 마디의 같은 코드는 아래 repeatAt 자리에서만
    if (confirm && confirm.need && confirm.env === e && e.confirms(r)) s *= 4;
    if (o.chance === 1 && slot.bar === 4 && slot.idx === 0 && chords[0]) {
      // 평행 악절: 5마디 첫 코드 = 1마디 첫 코드(×4, 난이도 0만) 또는 3도 위아래 대리화음(×2)
      const d = iv(chords[0].rootPc, r.root.pc);
      if (d === 0) s *= 4; else if ([3, 4, 8, 9].includes(d) && r.kind === "dia") s *= 2;
    }
    if (o.chance === 1 && slot.bar === 3 && slot.idx === slots[3].length - 1) s *= isDominant(r) ? 6 : 0.2;   // 4마디 끝 반종지
    if (o.chance === 1 && n === flat.length - 1 && chords[0]) {
      // 8마디 끝 종지: 1마디 첫 코드(C1)의 도미넌트(완전종지), C1의 IV(변격), C1으로 가지 않는 도미넌트(위종지) 모두 가능
      const c1 = chords[0].rootPc;
      const ok = isDominant(r) || iv(r.root.pc, c1) === 7 || (iv(r.root.pc, c1) === 5 && r.fn === "S");
      s *= ok ? 6 : 0.15;
    }
    return s;
  }

  // 베이스 라인: 화성을 다 정한 뒤 전위형 (위 bassLine) — 페달은 자리마다 그 키의 토닉·도미넌트
  bassLine(chords, flat, o, rnd, fits, flat.map((_, n) => envAt(n).key));

  // 마디별로 다시 묶기
  const bars = slots.map(() => []);
  flat.forEach((s, n) => bars[s.bar].push(chords[n]));
  return { key: X, keys: plan.keys, chords: bars, violations: check(o, X, flat, chords, used, unconfirmed) };
}

// ---------- 난이도 6: 조성 없이 (사용자 결정 2026-11-14) ----------
// 다음 코드의 점수를 두 가지로 따로 내서 섞음 — 키 배치는 정하지 않음, 코드마다 새로 읽음
//   B (화성학적 해석): 24개 키 × 모든 기능에서 지금 코드와 다음 코드를 함께 읽어 보고, 그 키 문법의 점수(transition) × 두 코드의 기능 흔함(COMMON)
//      × 키 가까움(지금 코드를 읽은 키에서 — 같은 키 1, 다른 키는 난이도 5의 간격 가중치 / 13 × KEY_MOVE, 반대 조 ×0.25)이 가장 큰 해석
//   A (음의 움직임, 키·기능 없음): 근음 이동(MOTION) × (0.3 + 보이스리딩) × 경향음(도미넌트 7의 3음 반음 위·7음 반음 아래로 가면 ×2) × 코드 종류 비율(TYPE_PRIOR)
//      보이스리딩 = 지금 코드의 음마다 다음 코드의 가장 가까운 음까지 — 같은 음 1 · 반음 0.8 · 온음 0.4 — 의 평균
//   확률 = (1 − λ) × B의 확률 + λ × A의 확률 (둘 다 온도 TEMPERATURE를 거친 뒤), λ = 개연성 1 0.15 · 2 0.35 · 3 0.95 (개연성 3은 거의 A — 사용자 결정)
//   고른 코드의 철자·텐션·역할은 B에서 가장 좋은 해석의 키로 (B 해석이 없으면 지금 키에서 가장 가까운 키의 그 코드)
const MIX_A = { 1: 0.15, 2: 0.35, 3: 0.95 };
const KEY_MOVE = { 1: 0.25, 2: 0.5, 3: 1 };
const TYPE_PRIOR = { M7: 1, m7: 1, dom7: 1, "6": 0.12, m6: 0.12, m7b5: 0.3, "7sus4": 0.3, dim7: 0.15, maj: 0.04, min: 0.04, mM7: 0.03 };
const TONE_SET = { ...CHORD, "7sus4": [0, 5, 7, 10], dim7: [0, 3, 6, 9] };
const ALL_KEYS = [...MAJOR_KEYS.map(([n]) => [n, false]), ...MINOR_KEYS.map(([n]) => [n, true])].map(([n, minor]) => ({ ...parseName(n), minor, name: n + (minor ? "m" : "") }));
const ENV_CACHE = new Map();
/** 24개 키의 env (난이도·개연성마다 한 번만 만듦) + 코드("근음pc:종류")별로 그 코드가 되는 역할 목록 */
function allEnvs(o) {
  const id = o.level + "|" + o.chance;
  if (!ENV_CACHE.has(id)) ENV_CACHE.set(id, ALL_KEYS.map(k => {
    const e = makeEnv(k, o);
    e.byChord = new Map();
    for (const r of e.roles) for (const [t, w] of r.types) {
      if (!TONE_SET[t]) continue;
      const c = r.root.pc + ":" + t;
      if (!e.byChord.has(c)) e.byChord.set(c, []);
      e.byChord.get(c).push([r, w]);
    }
    return e;
  }));
  return ENV_CACHE.get(id);
}
const oddRoot = r => r.root.name === "C♭" || r.root.name === "F♭";
const commonOf = r => (r.kind === "ii" && r.dominant.startsWith("subv") ? COMMON.subv * COMMON.ii : COMMON[r.kind] || 0);
/** 키 가까움: 지금 코드를 읽은 키 from → 키 to */
function closeness(from, to, chance) {
  if (sameKey(from, to)) return 1;
  const d = iv(keyPc(from), keyPc(to));
  return ((KEY_STEP[d] || 6) / 13) * (KEY_MOVE[chance] || 0.5) * (from.minor === to.minor ? 1 : 0.25);
}
/** A: 음의 움직임만으로 (p, c = { pc, type }) */
function aScore(p, c) {
  if (p.pc === c.pc && p.type === c.type) return 0.05;
  const at = TONE_SET[p.type].map(x => (p.pc + x) % 12), bt = TONE_SET[c.type].map(x => (c.pc + x) % 12);
  const W = [1, 0.8, 0.4];
  const vl = at.reduce((s, x) => s + (W[Math.min(...bt.map(y => Math.min(iv(x, y), iv(y, x))))] || 0), 0) / at.length;
  let s = MOTION[iv(p.pc, c.pc)] * (0.3 + vl);
  if (p.type === "dom7" && bt.includes((p.pc + 5) % 12) && bt.includes((p.pc + 9) % 12)) s *= 2;   // 3음 → 반음 위, 7음 → 반음 아래
  return s * (TYPE_PRIOR[c.type] ?? 0.1);
}

/** 난이도 6의 진행 하나 (attempt와 같은 모양을 돌려줌) */
function attempt6(o, slots, rnd, fits) {
  const envs = allEnvs(o);
  const X = chooseKey(rnd, o.level);
  o = { ...o, scale: scaleOf(X) };
  const T = TEMPERATURE[o.chance] || 1, lambda = MIX_A[o.chance] ?? 0.35;
  const flat = slots.flatMap((bar, b) => bar.map((s, i) => ({ ...s, bar: b, idx: i })));
  const chords = [];
  const barOf = n => chords.filter((_, i) => flat[i].bar === flat[n].bar);
  let prev = null;   // { role, env, pc, type }
  const cands = [...new Set(envs.flatMap(e => [...e.byChord.keys()]))].map(c => { const [pc, type] = c.split(":"); return { id: c, pc: +pc, type }; });
  for (let n = 0; n < flat.length; n++) {
    const slot = flat[n];
    let pick = null;
    if (!prev) {
      // 첫 코드: 처음 키의 토닉 60 · II 15 · IV 15 · VI 10 (다른 난이도와 같음)
      const e = envs.find(x => sameKey(x.key, X));
      const firsts = X.minor ? [["i", 60], ["ii", 15], ["iv", 15], ["bVI", 10]] : [["I", 60], ["II", 15], ["IV", 15], ["VI", 10]];
      const r = pickBy(firsts, f => f[1], rnd)[0];
      const role = e.byId[r];
      pick = { role, env: e, type: pickBy(role.types, t => t[1], rnd)[0] };
    } else {
      // 후보마다 B(가장 좋은 해석)와 A
      const scored = cands.map(c => {
        let best = null;
        for (const e of envs) {
          const near = closeness(prev.env.key, e.key, o.chance);
          const rs = e.byChord.get(c.id);
          if (!rs) continue;
          // 지금 코드를 이 키에서 읽기: 같은 키면 지금 역할 그대로, 아니면 이 키의 같은 코드 중 가장 흔한 기능
          const from = e === prev.env ? [prev.role, 1] : (e.byChord.get(prev.pc + ":" + prev.type) || []).map(([r]) => [r, commonOf(r)]).sort((a, b) => b[1] - a[1])[0];
          if (!from) continue;
          for (const [r, w] of rs) {
            const v = transition(from[0], r, e.roles, e.ctx) * from[1] * commonOf(r) * w * near;
            // 점수는 가장 좋은 해석의 값, 철자를 정할 해석은 C♭·F♭ 근음을 ×0.02로 덜 고름 (C♭은 아주 드물게 — 사용자 결정)
            const pv = v * (oddRoot(r) ? 0.02 : 1);
            if (v > 0 && (!best || pv > best.pv)) best = { v: Math.max(v, best?.v || 0), pv, role: r, env: e };
            else if (best && v > best.v) best.v = v;
          }
        }
        return { c, best, b: best ? best.v : 0, a: aScore(prev, c) };
      });
      // 개연성 1: 4마디 끝 반종지(도미넌트 7 ×6, 나머지 ×0.2). 8마디 끝은 1마디 첫 코드로 매끄럽게 가는 코드 쪽으로 (A 점수로)
      const last = n === flat.length - 1, halfCad = o.chance === 1 && slot.bar === 3 && slot.idx === slots[3].length - 1;
      const first = { pc: chords[0].rootPc, type: chords[0].type0 };
      const sumB = scored.reduce((t, x) => t + Math.pow(x.b, 1 / T), 0) || 1, sumA = scored.reduce((t, x) => t + Math.pow(x.a, 1 / T), 0) || 1;
      const weighted = scored.map(x => {
        let w = (1 - lambda) * Math.pow(x.b, 1 / T) / sumB + lambda * Math.pow(x.a, 1 / T) / sumA;
        const dom = x.c.type === "dom7" || x.c.type === "7sus4";
        if (slot.strong) w *= dom ? 0.12 : x.c.type === "dim7" ? 0.5 : 1;   // 박 위치 (다른 난이도와 같음)
        if (halfCad) w *= dom ? 6 : 0.2;
        if (last) w *= 0.2 + aScore(x.c, first);
        return [x, w];
      }).filter(([, w]) => w > 0);
      // 같은 마디의 바로 앞과 같은 코드는 빼고, 긴 코드 자리에 맞는 것으로 (안 맞으면 다른 후보)
      for (let k = 0; k < 8 && !pick && weighted.length; k++) {
        const [x] = pickBy(weighted, y => y[1], rnd);
        weighted.splice(weighted.findIndex(y => y[0] === x), 1);
        // 철자·역할: B의 해석, 없으면 지금 키에서 가장 가까운 키의 그 코드
        const at = x.best || envs.filter(e => e.byChord.has(x.c.id)).map(e => { const role = e.byChord.get(x.c.id)[0][0]; return { env: e, role, v: closeness(prev.env.key, e.key, o.chance) * (oddRoot(role) ? 0.02 : 1) }; }).sort((a, b) => b.v - a.v)[0];
        pick = { role: at.role, env: at.env, type: x.c.type, why: x.best && (1 - lambda) * x.b / sumB >= lambda * x.a / sumA ? "B" : "A" };
        // 하이브리드도 다른 난이도처럼 (2026-11-17 사용자 결정 — 전엔 첫 코드만 realize를 거쳐 개연성 1~3에서 0%)
        const c = hybridFor(pick.role, o, rnd) || makeChord(pick.role, pick.type, null, o, rnd);
        const before = barOf(n).at(-1);
        if (!c || !fits(c, slot, barOf(n)) || (before && before.rootPc === c.rootPc && before.type === c.type)) {
          const plain = c && makeChord(pick.role, pick.type, null, { ...o, tension: "off" }, rnd);
          if (plain && fits(plain, slot, barOf(n)) && !(before && before.rootPc === plain.rootPc && before.type === plain.type)) pick.q = plain;
          else pick = null;
        } else pick.q = c;
      }
    }
    if (!pick) {   // 마지막 수단: 지금 키의 토닉 3화음
      const e = prev ? prev.env : envs.find(x => sameKey(x.key, X));
      pick = { role: e.tonic, env: e, type: e.key.minor ? "min" : "maj" };
      pick.q = makeChord(e.tonic, pick.type, null, { ...o, tension: "off" }, rnd);
    }
    // 첫 코드는 하이브리드도 되게 realize로 (종류가 하나인 역할만 — 여러 종류면 고른 종류 그대로)
    const q = pick.q || realize(pick.role, o, rnd, pick.role.types.length > 1 ? { type: pick.type, bass: null } : null);
    Object.defineProperty(q, "type0", { value: pick.type, enumerable: false });
    if (pick.why) Object.defineProperty(q, "scoredBy", { value: pick.why, enumerable: false });
    tag(q, pick.role, null, pick.env.key);
    chords.push(q);
    prev = { role: pick.role, env: pick.env, pc: pick.role.root.pc, type: pick.type };
  }
  bassLine(chords, flat, o, rnd, fits, chords.map(q => ALL_KEYS.find(k => k.name === q.keyName)));
  const bars = slots.map(() => []);
  flat.forEach((s, n) => bars[s.bar].push(chords[n]));
  return { key: X, keys: [X], chords: bars, violations: check(o, X, flat, chords, []) };
}

// ---------- 조건 검사 (docs §11, 사용자 결정 2026-11-11) ----------
/** II-V 개수: II-minor(m7·m7(♭5) 계열) 바로 뒤에 그 완전5도 아래 도미넌트 7(sus 포함) */
export function countIIV(chords) {
  let n = 0;
  for (let i = 1; i < chords.length; i++) {
    const a = chords[i - 1], b = chords[i];
    if (/^(m7|m7b5|m9|m11)$/.test(a.type) && /^(dom7|7sus4|dom9|dom13|aug7)$/.test(b.type) && !b.bass && iv(b.rootPc, a.rootPc) === 7) n++;
  }
  return n;
}

function check(o, key, flat, chords, used, unconfirmed = 0) {
  const v = [];
  const tonicPc = Engine.pcOf(key.l, key.a);
  // 토닉이 한 번은 (조가 들리게) — 난이도 4까지. 5부터는 대신 개연성 1에서 바뀐 키마다 확인(CONFIRM)
  if (o.level < 5 && !(o.stream && o.stream.keys.length > 1) && !chords.some(c => c.rootPc === tonicPc && (c.role === "I" || c.role === "i"))) v.push("no tonic");
  if (o.chance === 1 && unconfirmed) v.push("key not confirmed");
  // II-V 최소: 개연성 1 → 2번, 2 → 1번. 라인 클리셰가 2마디 이상을 차지하면 하나 줄임 (남은 마디가 적어서 — 사용자 결정 2026-11-13, 4마디 → 2마디는 클리셰 비율을 맞추며 Claude가 바꿈)
  const clicheBars = new Set(flat.filter((s, n) => /^cliche/.test(chords[n].pattern || "")).map(s => s.bar)).size;
  const need = Math.max(0, ({ 1: 2, 2: 1 }[o.chance] || 0) - (clicheBars >= 2 ? 1 : 0));
  if (countIIV(chords) < need) v.push("II-V " + countIIV(chords) + "/" + need);
  // 같은 2코드 묶음 3번 이상 (패턴 밖)
  const pairs = {};
  for (let i = 1; i < chords.length; i++) if (!chords[i].pattern) { const k = chords[i - 1].symbol + ">" + chords[i].symbol; pairs[k] = (pairs[k] || 0) + 1; }
  if (Object.values(pairs).some(n => n >= 3)) v.push("repeat pair");
  // 1–4마디와 5–8마디가 완전히 같음 (개연성 1도 금지)
  const half = (a, b) => flat.map((s, n) => (s.bar >= a && s.bar < b ? chords[n].symbol : null)).filter(Boolean).join(" ");
  if (half(0, 4) === half(4, 8)) v.push("halves identical");
  // 같은 마디 안에서 같은 이름이 연달아 (C – C) — 전위형으로 못 바꾼 경우
  if (chords.some((c, i) => i && flat[i].bar === flat[i - 1].bar && c.symbol === chords[i - 1].symbol)) v.push("same chord in a bar");
  // 난이도 1부터: 1마디 첫 코드와 5마디 첫 코드가 같은 코드면 안 됨 — 코드 이름 전체로 비교(CM7 → C6·C/E는 다른 코드, 사용자 결정 2026-11-13)
  const bar5 = flat.findIndex(s => s.bar === 4);
  if (o.level >= 1 && chords[0].symbol === chords[bar5].symbol) v.push("bar 5 = bar 1");
  // 개연성 2부터: 같은 패턴 두 번 이상 금지
  if (o.chance >= 2 && new Set(used).size !== used.length) v.push("pattern twice");
  // 다이아토닉 밖 코드 연속: 난이도 2는 최대 2개, 3부터 4개 (Extended Dominant 사슬 최대 4개 — docs §1)
  let run = 0, maxRun = 0;
  for (const c of chords) { run = c.kind === "dia" || c.kind === "surprise" ? 0 : run + 1; maxRun = Math.max(maxRun, run); }
  const runMax = o.stage != null ? (o.stage ? 4 : 0) : o.level < 2 ? 0 : o.level < 3 ? 2 : 4;   // 화성 모드는 세컨더리부터 Extended(4개)
  if (o.level < 6 && maxRun > runMax) v.push("non-diatonic run " + maxRun);
  return v;
}
