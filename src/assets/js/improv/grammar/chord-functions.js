// ===== 코드 초견 코드진행 문법 — 조와 화성 기능 (순수 함수) =====
// 1) 조: 키 목록(자주 쓰는 조일수록 자주)·키 고르기·음계, 철자 정리(tidy·spell)
// 2) 역할(로마숫자)과 화성 기능 표: 다이아토닉(장·단조), 역할 사이 기본 점수 표(TABLE_MAJOR·TABLE_MINOR),
//    서브도미넌트 마이너(난이도 3)·모달 인터체인지(난이도 4), 난이도별로 쓸 수 있는 역할 펼치기(buildRoles)
// 다른 파일이 많이 쓰는 아래층 파일 — 여기서는 util.js 말고는 import하지 않음(순서 오류 방지, improv/grammar.js 설명 참고).
// MAJOR·MINOR = 장음계·자연단음계(으뜸음에서 반음 수)
import { Engine } from "../../core/engine.js";
import { pickBy } from "./util.js";

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10];

// ---------- 조 ----------
// 자주 쓰는 조일수록 자주 (G♭장조·E♭단조는 C♭이 나오는 조라 아주 드물게)
export const MAJOR_KEYS = [["C", 10], ["G", 9], ["F", 9], ["D", 8], ["B♭", 8], ["E♭", 7], ["A", 7], ["E", 5], ["A♭", 5], ["D♭", 3], ["B", 2], ["G♭", 1]];
export const MINOR_KEYS = [["A", 10], ["E", 9], ["D", 9], ["G", 8], ["C", 8], ["B", 6], ["F♯", 5], ["F", 5], ["C♯", 4], ["B♭", 2], ["G♯", 2], ["E♭", 1]];
export const parseName = n => ({ l: "CDEFGAB".indexOf(n[0]), a: n.includes("♯") ? 1 : n.includes("♭") ? -1 : 0 });

/** 철자 정리: 겹변화표와 E♯·B♯·F♭은 쉬운 이름으로, C♭은 그대로(아주 드문 조에서만 나옴) — 2026-11-11 */
export function tidy(t) {
  const odd = (t.l === 2 || t.l === 6) && t.a === 1 || t.l === 3 && t.a === -1;   // E♯ B♯ F♭
  if (Math.abs(t.a) < 2 && !odd) return t;
  const name = Engine.simpleName(t.pc, t.a);
  return { ...parseName(name), pc: t.pc, name };
}
export const spell = (root, semi, deg) => tidy(Engine.spellTone(root, ((semi % 12) + 12) % 12, deg));

export const keyPc = k => Engine.pcOf(k.l, k.a);
export const sameKey = (a, b) => keyPc(a) === keyPc(b) && a.minor === b.minor;

/** 조의 음계 pc 집합 (단조는 자연단음계) — 난이도 0·1의 텐션 거르기용 */
export const scaleOf = key => new Set((key.minor ? MINOR : MAJOR).map(x => (Engine.pcOf(key.l, key.a) + x) % 12));

export function chooseKey(rnd, level) {
  const minor = level >= 1 && rnd() < 0.5;   // 장·단조 반반 (규칙 초안 19) — 난이도 0은 장조만 (2026-11-15)
  const [name] = pickBy(minor ? MINOR_KEYS : MAJOR_KEYS, k => k[1], rnd);
  return { ...parseName(name), minor, name: name + (minor ? "m" : "") };
}

/** 키 이름(MAJOR_KEYS·MINOR_KEYS의 철자)으로 키 */
export function keyNamed(name, minor) {
  return { ...parseName(name), minor, name: name + (minor ? "m" : "") };
}
export const KEY_NAMES = { major: MAJOR_KEYS.map(k => k[0]), minor: MINOR_KEYS.map(k => k[0]) };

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
// 단조: 자연단음계 + V7 · VII°7 (규칙 초안 1). ♭VII7은 ♭III로 가는 도미넌트처럼.
// Vm7(v)은 2026-11-13 추가 — 이끔음이 없어 해결 규칙(도미넌트 7)은 따르지 않고 표 점수대로(weak)
const DIA_MINOR = [
  ["i", 1, 0, [["m7", 0.7], ["m6", 0.2], ["madd9", 0.05], ["min", 0.05]], "T"], ["ii", 2, 0, [["m7b5", 1]], "S"],
  ["bIII", 3, 0, [["M7", 0.85], ["6", 0.1], ["maj", 0.05]], "T"], ["iv", 4, 0, [["m7", 0.7], ["m6", 0.25], ["min", 0.05]], "S"],
  ["V", 5, 0, [["dom7", 1]], "D"], ["Vsus", 5, 0, [["7sus4", 1]], "D"], ["v", 5, 0, [["m7", 0.9], ["min", 0.1]], "D"],
  ["bVI", 6, 0, [["M7", 0.85], ["6", 0.1], ["maj", 0.05]], "S"],
  ["bVII", 7, 0, [["dom7", 1]], "D"], ["viio", 7, 1, [["dim7", 1]], "D"],
  // 가락단음계(도리안)의 IV7 · VIm7(♭5) — 난이도 2부터 다이아토닉 (2026-11-28, 전에는 난이도 4의 모달 인터체인지).
  //   IV7은 도미넌트 해결 규칙을 따르지 않는 서브도미넌트(Am – D7 도리안 반복), 텐션은 전처럼 리디안 도미넌트(9·♯11·13)
  ["IV7", 4, 0, [["dom7", 1]], "S"], ["vi7b5", 6, 1, [["m7b5", 1]], "S"],
];
/** 단조 다이아토닉 중 자연단음계 밖(도리안)의 코드 — 나오는 난이도와 코드스케일 */
const DORIAN_DIA = { IV7: { level: 2, lyd: true, modalDom: true }, vi7b5: { level: 2 } };

// 다이아토닉끼리의 기능 화성 점수 (행 = 지금, 열 = 다음 — docs §2, 2026-11-13). Vsus는 V와 같은 줄·칸.
// V(·단조 ♭VII) 줄은 도미넌트 규칙(transition)이 대신해서 쓰지 않음 — 반대 조 표로 빌린 코드 점수를 낼 때만 씀
export const TABLE_MAJOR = {
  I: { II: 5, III: 3, IV: 7, V: 6, VI: 7 },
  II: { I: 2, III: 4, IV: 3, V: 10, VI: 5 },
  III: { I: 2, II: 4, IV: 5, V: 2, VI: 9 },
  IV: { I: 5, II: 3, III: 4, V: 6, VI: 3 },
  V: { I: 10, II: 1, III: 2, IV: 3, VI: 6 },
  VI: { I: 3, II: 8, III: 5, IV: 7, V: 3 },
};
// IV7 · VIm7(♭5) 줄·칸 (2026-11-28): IV7은 iv의 3분의 1쯤, VIm7(♭5)는 ♭VI의 4분의 1쯤 나오게.
//   VIm7(♭5)는 베이스가 반음씩 내려가는 Am – F♯m7(♭5) – FM7 – E7을 생각한 점수
export const TABLE_MINOR = {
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
export const DEG_ID = { major: [, "I", "II", "III", "IV", "V", "VI"], minor: [, "i", "ii", "bIII", "iv", "V", "bVI", "bVII"] };
/** 도수(1~7)로 표 점수 — 빌린 코드를 반대 조 표로 잴 때 */
export const byDeg = (table, a, b) => { const ids = DEG_ID[table === TABLE_MINOR ? "minor" : "major"]; return table[ids[a]]?.[ids[b]]; };

// ---------- 서브도미넌트 마이너 (난이도 3, 장조) · 모달 인터체인지 (난이도 4) — 2026-11-13 ----------
// [id, 으뜸음에서 반음, 도수, 코드 종류, 코드스케일(같은 으뜸음의 선법), 나오는 점수 배율, 그 밖]
//   나오는 점수 = 배율 × 반대 조 표의 (지금 도수 → 이 코드 도수) 점수. own = 반대 조 대신 이 조의 표, fixed = 앞 코드와 상관없이 고정
//   modalDom = 모달 인터체인지의 도미넌트 7 — "5도 하행 해결" 규칙에서 빼고 아래 ROWS대로 (텐션은 리디안 도미넌트 9·♯11·13)
const SDM_MAJOR = [
  ["iv", 5, 4, [["m7", 0.6], ["m6", 0.3], ["mM7", 0.1]], "aeolian", 0.4],   // IV-M7은 이 4도 자리에서만 단독으로
  ["bVI", 8, 6, [["M7", 0.9], ["6", 0.1]], "aeolian", 0.4],
  ["bVII7", 10, 7, [["dom7", 1]], "aeolian", 0.4, { modalDom: true }],
  // ♭VII7sus4: ♭VII7과 같은 자리, I로 풀림, ♭VII7의 절반 (2026-11-28). 다음 코드는 ♭VII7과 같고 + ♭VII7(sus4가 풀림)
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
  vi7b5: { bVI: 6, I: 6, bVII7: 3, iv: 2 },   // IV7(9)로도 보아 IV7의 다음 후보도
  bIIIm7: { bVI7: 6, IV: 4, iv: 4, II: 4, ii7b5: 3, bII: 3, "V/V": 2.5, "subv/I": 2, I: 2, V: 1.5, VI: 0.5 },
  bVM7: { iv: 5, IV: 4, IV7: 2.5, I: 2, V: 2, "V/III": 1.5, bVI7: 1.2, "ii/subv/I": 1.2, bIIIm7: 1 },
};
// ♭VII7 다음 칸에는 ♭VII7sus4를 절반으로 (아래 줄) — 단조에는 ♭VII7sus4가 없음(null)
for (const row of Object.values(ROWS)) if (row.bVII7 != null && row.bVII7sus4 == null) row.bVII7sus4 = row.bVII7 / 2;
const ALIAS_MINOR = { bVII7sus4: null, I: "i", II: "ii", ii7b5: "ii", IV: "IV7", bVI7: "bVI", bVII7: "bVII", im: "i", VI: null, "V/III": null, "subv/I": "subv/i", "ii/subv/I": "ii/subv/i" };
/** 단조용 ROWS (같은 다음 코드가 둘이면 높은 쪽) */
export const rowsFor = minor => {
  if (!minor) return ROWS;
  const out = {};
  for (const [id, row] of Object.entries(ROWS)) {
    out[id] = {};
    for (const [k, v] of Object.entries(row)) { const m = k in ALIAS_MINOR ? ALIAS_MINOR[k] : k; if (m) out[id][m] = Math.max(out[id][m] || 0, v); }
  }
  return out;
};
export const baseId = id => (id === "Vsus" ? "V" : id);

/** add 코드는 난이도 0·1에서만 (2026-11-12) — 2부터는 목록에서 빼고 나머지 비율로 */
const withoutAdd = types => types.filter(t => !/add/.test(t[0]));
/** 6th 코드(6·m6)·mM7은 난이도 2부터 (2026-11-13, mM7은 2026-11-17) — 0·1에서는 목록에서 빼고 나머지 비율로 */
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
  // II-minor: 각 도미넌트(다이아토닉 V·세컨더리)의 완전5도 위. 해결 대상이 마이너면 m7(♭5) 70%, 아니면 m7 90%
  // 다이아토닉 코드와 같은 근음·같은 종류면 따로 만들지 않음(그 다이아토닉 코드가 II 역할을 함)
  for (const d of roles.filter(r => r.fn === "D" && !r.sus && (r.kind === "sec" || r.id === "V"))) {
    const root = spell(d.root, 7, 5);
    const types = d.targetMinor ? [["m7b5", 0.7], ["m7", 0.3]] : [["m7", 0.9], ["m7b5", 0.1]];
    const dup = roles.find(r => r.kind === "dia" && r.root.pc === root.pc && r.types[0][0] === types[0][0]);
    if (dup) { (dup.iiOf = dup.iiOf || []).push(d.id); continue; }
    roles.push({ id: "ii/" + d.id, root, types, kind: "ii", fn: "S", dominant: d.id });
  }
  if (level < 3) return withDeg(roles, key);
  // 디미니시드 (규칙 초안 Q1 — 난이도 2부터였다가 2026-11-12 3부터): 어센딩 = 목표의 반음 아래, 디센딩 = 목표의 반음 위, 어그질러리 = I°7·V°7
  const dimTargets = key.minor ? ["ii", "bIII", "iv", "V", "bVI", "bVII"] : ["II", "III", "IV", "V", "VI"];
  for (const t of dimTargets) {
    const tr = byId[t].root;
    const up = spell(tr, 11, 7);   // 반음 아래 (다음 글자 아래: D → C♯)
    if (!roles.some(r => r.root.pc === up.pc && r.types[0][0] === "dim7")) roles.push({ id: "asc/" + t, root: up, types: [["dim7", 1]], kind: "dim", fn: "D", target: tr.pc, dimKind: "asc" });
    roles.push({ id: "desc/" + t, root: spell(tr, 1, 2), types: [["dim7", 1]], kind: "dim", fn: "D", target: tr.pc, dimKind: "desc" });
  }
  roles.push({ id: "aux/I", root: byId[tonicId].root, types: [["dim7", 1]], kind: "dim", fn: "T", target: byId[tonicId].root.pc, dimKind: "aux" });
  roles.push({ id: "aux/V", root: byId.V.root, types: [["dim7", 1]], kind: "dim", fn: "D", target: byId.V.root.pc, dimKind: "aux" });

  // SubV7 (2026-11-13): 세컨더리 5개의 목표 + 토닉 — 목표의 반음 위 도미넌트 7, 반음 아래로 해결. 텐션은 리디안 도미넌트(9·♯11·13)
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
