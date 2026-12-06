// 청음 연습 코드 ② 조 안의 코드 — ear/diatonic.js (출제·답 읽기·채점·기준 소리)
import { test } from "node:test";
import assert from "node:assert/strict";
import { chordsOf, pickDiatonic, readAnswer, judgeDiatonic, answerLabel, degsFor, shapeDiff, scalePairs, cadenceChords, ascendingChords } from "../src/assets/js/ear/diatonic.js";

const C = { root: "C", minor: false }, Cm = { root: "C", minor: true };
const find = (key, romanName) => chordsOf(key).find(x => x.romanName === romanName);
const msgKeys = r => (r.msgs || []).map(m => m.key);

test("diatonic: table — major 7ths, minor 7ths with the chosen extras, 6th chords per degree", () => {
  assert.deepEqual(chordsOf(C).filter(x => x.cat === "7").map(answerLabel),
    ["CM7 (IM7)", "Dm7 (IIm7)", "Em7 (IIIm7)", "FM7 (IVM7)", "G7 (V7)", "Am7 (VIm7)", "Bm7(♭5) (VIIm7(♭5))", "G7sus4 (V7sus4)"]);
  assert.deepEqual(chordsOf(Cm).filter(x => x.cat === "7").map(x => x.romanName),
    ["Im7", "IIm7(♭5)", "♭IIIM7", "IVm7", "IV7", "V7", "Vm7", "♭VIM7", "VIm7(♭5)", "♭VII7", "VIIdim7", "V7sus4"]);
  assert.deepEqual(chordsOf(C).filter(x => x.cat === "6").map(x => x.romanName), ["I6", "IIm6", "IV6"]);   // V6 없음
  assert.deepEqual(chordsOf(Cm).filter(x => x.cat === "6").map(x => x.romanName), ["Im6", "♭III6", "IVm6", "IV6", "♭VI6"]);   // ♭VII6 없음
  assert.deepEqual(degsFor(C, ["6"]), [1, 2, 4]);
  assert.deepEqual(degsFor(Cm, ["6"]), [1, 3, 4, 6]);
  // add9 (2026-11-28): 장조 I·IIm·IV·V·VIm, 단조 Im·♭III·IVm·♭VI
  assert.deepEqual(chordsOf(C).filter(x => x.cat === "add9").map(x => x.romanName), ["I(add9)", "IIm(add9)", "IV(add9)", "V(add9)", "VIm(add9)"]);
  assert.deepEqual(chordsOf(Cm).filter(x => x.cat === "add9").map(x => x.romanName), ["Im(add9)", "♭III(add9)", "IVm(add9)", "♭VI(add9)"]);
  assert.deepEqual(degsFor(Cm, ["add9"]), [1, 3, 4, 6]);
  // 철자는 조를 따르되 읽기 어려운 근음만 쉬운 이름 (2026-11-29): F♯장조 VII = Fm7(♭5)(E♯m7(♭5)도 정답), E♭단조 ♭VI = BM7
  const Fs = { root: "F♯", minor: false }, vii = find(Fs, "VIIm7(♭5)");
  assert.equal(vii.name, "Fm7(♭5)");
  for (const a of ["Fm7(♭5)", "E♯m7(♭5)", "E#m7b5", "VIIm7(♭5)"]) assert.equal(judgeDiatonic(a, vii, Fs).correct, true, a);
  assert.equal(find({ root: "E♭", minor: true }, "♭VIM7").name, "BM7");
  assert.equal(find(Cm, "♭IIIM7").name, "E♭M7");   // 그 밖은 그대로
});

test("diatonic: pick — only chosen shapes and degree chips, never the same chip twice in a row; minor 6 chip gives ♭VI and VI", () => {
  let x = 7; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  let prev = null; const seen = new Set();
  for (let i = 0; i < 3000; i++) {
    const q = pickDiatonic(Cm, { cats: ["7"], degs: [2, 6] }, prev, rnd);
    assert.ok(q.cat === "7" && [2, 6].includes(q.deg));
    if (prev) assert.notEqual(q.deg, prev.deg);
    seen.add(q.romanName); prev = q;
  }
  assert.deepEqual([...seen].sort(), ["IIm7(♭5)", "VIm7(♭5)", "♭VIM7"].sort());
  assert.equal(pickDiatonic(C, { cats: ["6"], degs: [3, 5] }), null);   // 6화음이 없는 칩만 → 낼 수 없음
});

test("diatonic: reading answers — roman or letter, accidental before the roman numeral", () => {
  assert.deepEqual(readAnswer("♭VIIM7", Cm).chord.root, { l: 6, a: -1 });
  assert.deepEqual(readAnswer("bIII", Cm).chord.root, { l: 2, a: -1 });
  assert.equal(readAnswer("IVm7", C).chord.type, "m7");
  assert.equal(readAnswer("VIIm7(♭5)", C).chord.type, "m7b5");
  assert.equal(readAnswer("I", C).chord.type, "maj");
  assert.equal(readAnswer("Dm7", C).roman, false);
  assert.equal(readAnswer("dm7", C).error, "lowerRoot");
  assert.equal(readAnswer("IIII", C).error, "unknown");
});

test("diatonic: judging — spelling must fit the key (dim7 any), roman and letter both", () => {
  const q = find(Cm, "♭IIIM7");
  for (const a of ["♭IIIM7", "bIIIM7", "E♭M7", "EbM7"]) assert.equal(judgeDiatonic(a, q, Cm).correct, true, a);
  for (const a of ["#IIM7", "D#M7"]) {
    const r = judgeDiatonic(a, q, Cm);
    assert.equal(r.correct, false, a);
    assert.equal(r.spelling, true, a);
    assert.deepEqual(r.msgs[0], { key: "earC2Spell", vars: { name: "E♭M7", roman: "♭IIIM7" } });
  }
  const d = find(Cm, "VIIdim7");
  for (const a of ["VIIdim7", "Bdim7", "C♭dim7", "♭Idim7"]) assert.equal(judgeDiatonic(a, d, Cm).correct, true, a);
  // 근음이 다른 dim7은 오답이지만 다이아토닉이 아니라고 하지는 않음 (같은 소리)
  assert.deepEqual(msgKeys(judgeDiatonic("Ddim7", d, Cm)), ["earCRootLower"]);
});

test("diatonic: wrong-answer messages — root right / higher / lower, shape, not diatonic", () => {
  const q = find(C, "IIm7");   // Dm7
  assert.deepEqual(msgKeys(judgeDiatonic("Dm", q, C)), ["earCRootOk7"]);
  assert.deepEqual(msgKeys(judgeDiatonic("D7", q, C)), ["earCRootOkType", "earCNotDia"]);
  assert.deepEqual(msgKeys(judgeDiatonic("Em7", q, C)), ["earCRootLower"]);
  assert.deepEqual(msgKeys(judgeDiatonic("Cm7", q, C)), ["earCRootHigher", "earCNotDia"]);
  assert.deepEqual(msgKeys(judgeDiatonic("Abm7", q, C)), ["earCRootDiff", "earCNotDia"]);   // 증4도
  assert.deepEqual(msgKeys(judgeDiatonic("Dm6", find(C, "IIm"), C)), ["earCRootOk3"]);
  // add9: (add9)·add9·add2 모두 정답, 9가 빠지면 "비화성음이 달라요"
  const add = find(Cm, "♭III(add9)");
  for (const x of ["♭III(add9)", "bIIIadd9", "♭IIIadd2", "E♭(add9)", "Ebadd2"]) assert.equal(judgeDiatonic(x, add, Cm).correct, true, x);
  assert.deepEqual(msgKeys(judgeDiatonic("E♭", add, Cm)), ["earCRootOkAdd"]);
  // 코드 ①에서도 쓰는 모양 비교
  assert.equal(shapeDiff({ type: "m6", tens: [] }, { type: "m69", tens: [] }), "tension");
  assert.equal(shapeDiff({ type: "dom7", tens: ["9"] }, { type: "dom7", tens: [] }), "tension");
  assert.equal(shapeDiff({ type: "maj", tens: [] }, { type: "M7", tens: [] }), "7");
  assert.equal(shapeDiff({ type: "M7", tens: [] }, { type: "6", tens: [] }), "6");
  assert.equal(shapeDiff({ type: "min", tens: [] }, { type: "M7", tens: [] }), null);
});

test("diatonic: reference sounds — scale two octaves apart, cadence keeps the top voice close", () => {
  assert.deepEqual(scalePairs(C)[0], [36, 60]);
  assert.deepEqual(scalePairs({ root: "A", minor: true })[0], [33, 57]);
  assert.deepEqual(scalePairs({ root: "A", minor: true }, 40)[0], [45, 57]);   // 합창·기타는 아래 줄만 한 옥타브 위
  for (const key of [C, Cm, { root: "F♯", minor: false }, { root: "B♭", minor: true }]) {
    const cad = cadenceChords(key);
    assert.equal(cad.length, 5);
    for (let i = 1; i < 5; i++) assert.ok(Math.abs(cad[i].upper.at(-1) - cad[i - 1].upper.at(-1)) <= 2, JSON.stringify(cad));
    for (const c of cad) assert.ok(c.upper[0] - c.bass >= 3 && c.upper.at(-1) - c.upper[0] < 12);
    assert.equal(ascendingChords(key).length, 8);
  }
});

// ---------- 화성 범위 (2026-11-29, ear/nondiatonic.js) ----------
import { nonDiatonic, rangeItems, pickInRange, resolveVoicing } from "../src/assets/js/ear/nondiatonic.js";

test("range: chords per stage — secondary / SubV7(♯11) / SDM / dim (ascending first) / modal, spelled by degree", () => {
  const L = nonDiatonic(C), names = st => L.filter(x => x.stage === st).map(x => `${x.name} (${x.romanName})`);
  assert.deepEqual(names(1), ["A7 (V7/II)", "B7 (V7/III)", "C7 (V7/IV)", "D7 (V7/V)", "E7 (V7/VI)"]);
  // ♯11은 들려주기만 하고 정답 표시에는 쓰지 않음 (텐션 허용이 꺼져 있을 때)
  assert.ok(names(2).includes("D♭7 (SubV7/I)") && L.filter(x => x.stage === 2).every(x => x.tens.join() === "#11" && x.optTens));
  for (const n of ["Fm7 (IVm7)", "FmM7 (IVmM7)", "A♭M7 (♭VIM7)", "B♭7sus4 (♭VII7sus4)", "D♭M7 (♭IIM7)", "CaugM7 (IaugM7)", "FaugM7 (IVaugM7)"]) assert.ok(names(3).includes(n), n);
  assert.ok(names(4).includes("F♯dim7 (♯IVdim7)") && !names(4).includes("G♭dim7 (♭Vdim7)"), "어센딩이 먼저");
  assert.ok(!names(5).some(n => /m7 \(♭IIIm7\)|♭VM7/.test(n)), "♭IIIm7 · ♭VM7은 없음");
  // 목적 코드: V7/V → G7, Vdim7 → G7, Idim7 → 없음
  const by = n => L.find(x => x.romanName === n);
  assert.equal(by("V7/V").target.name, "G7");
  assert.equal(by("Vdim7").target.name, "G7");
  assert.equal(by("Idim7").target, null);
  // 단조: mM7·augM7은 ImM7 · ♭IIIaugM7, SDM 칸은 그것뿐
  assert.deepEqual(nonDiatonic(Cm).filter(x => x.stage === 3).map(x => x.romanName), ["ImM7", "♭IIIaugM7"]);
  // 철자는 도수대로, 읽기 어려운 근음(F♭ C♭ E♯ B♯ · 겹변화표)만 쉬운 이름 (E♭장조 ♭IIM7 = EM7, D♭장조 ♭VIM7 = AM7, 그 밖은 그대로)
  const Eb = { root: "E♭", minor: false }, n2 = nonDiatonic(Eb).find(x => x.romanName === "♭IIM7");
  assert.equal(n2.name, "EM7");
  for (const a of ["EM7", "F♭M7", "♭IIM7"]) assert.ok(judgeDiatonic(a, n2, Eb, rangeItems(Eb, 5)).correct, a);
  assert.equal(nonDiatonic(Eb).find(x => x.romanName === "♭VIM7").name, "BM7");
  assert.equal(nonDiatonic(Eb).find(x => x.romanName === "♭VII7").name, "D♭7");
  assert.equal(nonDiatonic({ root: "D♭", minor: false }).find(x => x.romanName === "♭VIM7").name, "AM7");
});

test("range: answers — V7/V = II7 = D7, SubV7/I with or without ♯11, VIIdim7/V, out-of-range message", () => {
  const L = nonDiatonic(C), by = n => L.find(x => x.romanName === n), extra = rangeItems(C, 5);
  const ok = (a, q) => judgeDiatonic(a, q, C, extra).correct;
  for (const a of ["V7/V", "II7", "D7"]) assert.ok(ok(a, by("V7/V")), a);
  for (const a of ["SubV7/I", "subV7", "SubV7(♯11)/I", "D♭7", "D♭7(#11)", "♭II7"]) assert.ok(ok(a, by("SubV7/I")), a);
  assert.deepEqual(msgKeys(judgeDiatonic("C♯7", by("SubV7/I"), C, extra)), ["earC2Spell"]);
  for (const a of ["VIIdim7/V", "♯IVdim7", "G♭dim7"]) assert.ok(ok(a, by("♯IVdim7")), a);
  assert.deepEqual(msgKeys(judgeDiatonic("A7", by("V7/V"), C, extra)), ["earCRootHigher"]);                 // A7은 범위 안(V7/II)
  assert.deepEqual(msgKeys(judgeDiatonic("A7", by("V7/V"), C, rangeItems(C, 0))), ["earCRootHigher", "earCNotDia"]);
  assert.deepEqual(readAnswer("V7/V", C).chord.root, { l: 1, a: 0 });
  assert.equal(readAnswer("SubII7", C).error, "unknown");
});

test("range: picking — diatonic about 40%, every chosen stage appears, add9 only on diatonic, 7th chords as the base shape", () => {
  let x = 11; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const s = { range: 5, cats: ["7", "add9"], degs: [1, 2, 3, 4, 5, 6, 7] };
  const count = {}; let prev = null;
  for (let i = 0; i < 4000; i++) {
    const q = pickInRange(C, s, prev, rnd);
    assert.ok(q && q.cat === "7", JSON.stringify(q));
    const k = q.stage ?? 0; count[k] = (count[k] || 0) + 1;
    if (prev) assert.notEqual(q.deg, prev.deg);
    prev = q;
  }
  assert.ok(count[0] > 1400 && count[0] < 1800, JSON.stringify(count));
  for (const st of [1, 2, 3, 4, 5]) assert.ok(count[st] > 300, st + " " + JSON.stringify(count));
  // 범위 0이면 예전과 같이 다이아토닉만(add9도)
  const zero = Array.from({ length: 300 }, () => pickInRange(C, { range: 0, cats: ["add9"], degs: [1, 2, 4] }, null, rnd));
  assert.ok(zero.every(q => q.cat === "add9" && q.stage == null));
});

test("range: resolution voicing — target bass near the question bass, close upper chord that moves little", () => {
  const q = { bass: { midi: 38 }, upper: [54, 57, 60, 62].map(midi => ({ midi })) };   // D7: F♯3 A3 C4 D4
  const v = resolveVoicing(q, { rootPc: 7, type: "dom7" });                          // → G7
  assert.equal(v.bass, 43);
  assert.equal(v.upper.length, 4);
  assert.ok(v.upper.at(-1) - v.upper[0] < 12 && v.upper[0] >= 53);
  assert.ok(v.upper.every((m, i) => Math.abs(m - q.upper[i].midi) <= 3), JSON.stringify(v));
});

// ---------- 텐션 (2026-11-29) ----------
import { allowedTens, withTens } from "../src/assets/js/ear/nondiatonic.js";
import { makeChordOf } from "../src/assets/js/ear/chords.js";

test("tensions: allowed per chord — key scale without avoid notes, dominants by target, SubV7 and modal dominants lydian", () => {
  const ten = (key, list, name) => allowedTens(list.find(x => x.romanName === name), key).join("·");
  const dc = chordsOf(C), dm = chordsOf(Cm);
  assert.deepEqual(["IM7", "IIm7", "IIIm7", "IVM7", "V7", "VIm7", "VIIm7(♭5)", "V7sus4"].map(n => ten(C, dc, n)),
    ["9·13", "9·11", "11", "9·#11·13", "9·13", "9·11", "11·b13", "9·13"]);
  assert.deepEqual(["Im7", "IIm7(♭5)", "♭IIIM7", "IVm7", "IV7", "V7", "Vm7", "♭VIM7", "VIm7(♭5)", "♭VII7", "VIIdim7"].map(n => ten(Cm, dm, n)),
    ["9·11", "11·b13", "9·13", "9·11", "9·13", "b9·#9·b13", "11", "9·#11·13", "11·b13", "9·13", ""]);
  const L = nonDiatonic(C);
  assert.deepEqual(["V7/V", "V7/II", "SubV7/I", "♭VII7", "IVm7", "♭IIM7", "IIm7(♭5)"].map(n => ten(C, L, n)),
    ["9·13", "b9·#9·b13", "9·#11·13", "9·#11·13", "9·11", "9·#11·13", "11·b13"]);
});

test("tensions: voicing keeps to the allowed list and the must-have ♯11; names show the tensions in both forms", () => {
  let x = 5; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (const inv of [false, true]) for (let i = 0; i < 300; i++) {
    const q = makeChordOf({ inv, tens: true, tenMax: 2, allowTens: ["9", "13"] }, "dom7", { l: 4, a: 0 }, rnd);
    assert.ok(q && q.tens.every(t => ["9", "13"].includes(t)), JSON.stringify(q?.tens));
    const s = makeChordOf({ inv, tens: true, tenMax: 1, allowTens: ["9", "#11", "13"], mustTens: ["#11"] }, "dom7", { l: 1, a: -1 }, rnd);
    assert.deepEqual(s.tens, ["#11"]);
  }
  const L = nonDiatonic(C), sub = L.find(x => x.romanName === "SubV7/I"), sec = L.find(x => x.romanName === "V7/II");
  const a = withTens(sub, ["9", "#11"]);
  assert.equal(`${a.name} (${a.romanName})`, "D♭7(9,♯11) (SubV7(9,♯11)/I)");
  assert.equal(judgeDiatonic("D♭7", a, C, rangeItems(C, 5)).correct, false, "텐션 허용이면 ♯11까지 써야 정답");
  assert.equal(judgeDiatonic("SubV7(9,#11)/I", a, C, rangeItems(C, 5)).correct, true);
  assert.equal(withTens(sec, ["b9"]).romanName, "V7(♭9)/II");
  const vii = withTens(find(C, "VIIm7(♭5)"), ["11"]);
  assert.equal(`${vii.name} (${vii.romanName})`, "Bm7(♭5,11) (VIIm7(♭5,11))");
  assert.equal(judgeDiatonic("Bm7(♭5)", vii, C).msgs[0].key, "earCRootOkTen");
});

// ---------- 분수코드 · 텐션 생략 · 7alt (2026-12-02) ----------
import { inversionOf, hybridItems } from "../src/assets/js/ear/nondiatonic.js";
import { altOk, altPlayTens } from "../src/assets/js/ear/diatonic.js";
import { judgeChord, makeChord } from "../src/assets/js/ear/chords.js";
import { Engine as E } from "../src/assets/js/core/engine.js";

test("slash: reading — chord name + / + note is a slash chord; roman + / + note/number/roman is an inversion (except V · VII · Sub secondaries)", () => {
  assert.deepEqual(readAnswer("C/E", C).chord.bass, { l: 2, a: 0 });
  assert.deepEqual(readAnswer("D7/F#", C).chord.bass, { l: 3, a: 1 });
  for (const a of ["I/E", "I/3", "I/III", "V7/V/F♯", "IVm/A♭"]) assert.equal(readAnswer(a, C).error, "romanSlash", a);
  for (const a of ["V7/V", "VIIdim7/V", "SubV7/I"]) assert.equal(readAnswer(a, C).error, undefined, a);
  for (const a of ["C/3", "C/H", "XYZ/E", "I/H"]) assert.equal(readAnswer(a, C).error, "unknown", a);
  assert.equal(readAnswer("G7alt", C).chord.alt, true);
});

test("slash: inversions per chord — diatonic bass in the key, secondary 3·5·7, SDM IVm 3rd; hybrids with or without a function name", () => {
  const basses = (item, key) => { const s = new Set(); for (let i = 0; i < 200; i++) { const x = inversionOf(item, key); if (x) s.add(x.name); } return [...s].sort(); };
  assert.deepEqual(basses(find(C, "I"), C), ["C/E", "C/G"]);              // C/B♭ 없음 (B♭은 조 밖)
  assert.deepEqual(basses(find(C, "V"), C), ["G/B", "G/D", "G/F"].sort());
  const L = nonDiatonic(C);
  assert.deepEqual(basses(L.find(x => x.romanName === "V7/V"), C), ["D7/A", "D7/C", "D7/F♯"]);
  assert.deepEqual(basses(L.find(x => x.romanName === "IVm6"), C), ["Fm6/A♭"]);
  assert.deepEqual(basses(L.find(x => x.romanName === "SubV7/I"), C), []);
  assert.equal(inversionOf(L.find(x => x.romanName === "V7/V"), C).romanName, "V7/V");   // 도수 이름에는 베이스를 쓰지 않음
  assert.deepEqual(hybridItems(C, 0).map(h => h.name), ["F/G", "FM7/G", "Dm7/G", "G/C"]);
  assert.deepEqual(hybridItems(C, 5).map(h => h.name), ["F/G", "FM7/G", "Dm7/G", "G/C", "D/C", "Bdim7/C"]);
  assert.deepEqual(hybridItems(Cm, 5).map(h => `${h.name} (${h.romanName})`), ["Fm7/G (V7sus4(♭9,♭13))", "B♭/C (I7sus4(9))"]);
});

test("slash: judging — bass and notes, root position by option, hybrids by function, name-only hybrids, messages", () => {
  const L = nonDiatonic(C), extra = rangeItems(C, 5);
  const inv = { ...find(C, "IM7"), name: "CM7/E", slash: { bass: { l: 2, a: 0 }, bassPc: 4, deg: 3, hybrid: false, func: null } };
  const j = (a, q, opt = {}) => judgeDiatonic(a, q, C, extra, opt);
  assert.equal(j("CM7/E", inv).correct, true);
  assert.equal(j("Em(♭6)/E", inv).correct, false);
  assert.deepEqual(msgKeys(j("CM7/G", inv)), ["earC2SlashBass"]);
  assert.equal(j("CM7", inv, { slashRoot: true }).correct, true);
  assert.deepEqual(msgKeys(j("CM7", inv, { slashRoot: false })), ["earC2SlashMissing"]);
  assert.equal(j("IM7", inv, { slashRoot: false }).correct, true, "도수는 늘 기능만");
  assert.deepEqual(msgKeys(j("CM7/E", find(C, "IM7"))), ["earC2NotSlash"]);
  // 같은 소리 · 같은 베이스면 다른 이름도 정답 (Fm6/A♭ = Dm7(♭5)/A♭)
  const fm6 = inversionOf(L.find(x => x.romanName === "IVm6"), C);
  assert.equal(j("Dm7(b5)/Ab", fm6).correct, true);
  // 하이브리드: 기본형은 기능 이름으로, 기능 이름이 없으면 분수코드로만
  const [fg, fm7g, , gc] = hybridItems(C, 5), dc = hybridItems(C, 5)[4];
  assert.equal(j("FM7/G", fm7g).correct, true);
  assert.equal(j("G7sus4(9,13)", fm7g, { slashRoot: true }).correct, true);
  assert.equal(j("FM7", fm7g, { slashRoot: true }).correct, false);
  assert.equal(j("V7sus4(9,13)", fm7g).correct, true);
  assert.equal(j("G7sus4", fm7g, { slashRoot: true, tenOmit: true }).correct, true);
  assert.equal(j("D7", dc, { slashRoot: true }).correct, true);
  assert.equal(j("G/C", gc).correct, true);
  assert.deepEqual(msgKeys(j("G", gc, { slashRoot: true })), ["earC2SlashMissing"]);
  assert.equal(j("V", gc).error, "nameOnly");
  assert.equal(j("F/G", fg).correct, true);
});

test("tension omission and 7alt — chord ② and chord ①", () => {
  const extra = rangeItems(C, 5);
  const g = withTens(find(C, "V7"), ["9", "13"]);
  assert.equal(judgeDiatonic("G7", g, C, extra).correct, false);
  assert.equal(judgeDiatonic("G7", g, C, extra, { tenOmit: true }).correct, true);
  assert.equal(judgeDiatonic("G7(9)", g, C, extra, { tenOmit: true }).correct, true);
  assert.equal(judgeDiatonic("G7(b9)", g, C, extra, { tenOmit: true }).correct, false, "쓴 텐션이 틀리면 오답");
  const e7 = withTens(find(Cm, "V7"), ["b9", "b13"]);
  assert.equal(judgeDiatonic("G7alt", e7, Cm, []).correct, true);
  assert.equal(judgeDiatonic("G7alt", g, C, extra).correct, false);
  assert.deepEqual(msgKeys(judgeDiatonic("G7alt", g, C, extra)), ["earCRootOkTen"]);
  assert.equal(altOk(["#11"]), false);
  assert.equal(altOk(["b9", "#11"]), true);
  assert.deepEqual(altPlayTens([]), ["b9", "b13"]);
  assert.deepEqual(altPlayTens(["9", "13"]), ["b9", "b13"]);
  assert.deepEqual(altPlayTens(["b9", "#9", "#11"]), ["b9", "#9", "#11"]);
  // 코드 ①
  const q = makeChordOf({ inv: false, fixTens: ["b9", "b13"] }, "dom7", { l: 4, a: 0 });
  assert.equal(judgeChord("7alt", q).correct, true);
  assert.equal(judgeChord("7", q).correct, false);
  assert.equal(judgeChord("7", q, { tenOmit: true }).correct, true);
  assert.equal(judgeChord("7(b9)", q, { tenOmit: true }).correct, true);
  assert.equal(judgeChord("7(9)", q, { tenOmit: true }).correct, false);
});

test("6(9)·m6(9) accept 6·m6 when tensions may be omitted (2026-12-06)", () => {
  const q = makeChordOf({ inv: false }, "69", { l: 0, a: 0 });   // C6(9)
  assert.equal(judgeChord("6(9)", q).correct, true);
  assert.equal(judgeChord("6", q).correct, false, "옵션이 꺼져 있으면 6은 오답");
  assert.equal(judgeChord("6", q, { tenOmit: true }).correct, true);
  assert.equal(judgeChord("", q, { tenOmit: true }).correct, false, "6까지 빼면 오답");
  assert.equal(judgeChord("m6", q, { tenOmit: true }).correct, false);
  const m = makeChordOf({ inv: false }, "m69", { l: 0, a: 0 });   // Cm6(9)
  assert.equal(judgeChord("m6", m).correct, false);
  assert.equal(judgeChord("m6", m, { tenOmit: true }).correct, true);
  assert.equal(judgeChord("6", m, { tenOmit: true }).correct, false);
});

test("symmetric chords and SubV7 ♯11 voicing (2026-12-02)", () => {
  // dim7 · aug: 맞는 자리바꿈을 맞게 쓰면 분수코드 옵션과 상관없이 정답
  const d = find(Cm, "VIIdim7");   // Bdim7
  for (const a of ["Ddim7/B", "Fdim7/B", "A♭dim7/B", "Bdim7"]) assert.equal(judgeDiatonic(a, d, Cm).correct, true, a);
  assert.deepEqual(msgKeys(judgeDiatonic("Ddim7/F", d, Cm)), ["earC2NotSlash"]);
  const aug = { ...find(C, "I"), type: "aug", name: "Caug" };
  assert.equal(judgeDiatonic("Eaug/C", aug, C).correct, true);
  assert.deepEqual(msgKeys(judgeDiatonic("C/E", find(C, "I"), C)), ["earC2NotSlash"]);
  // 텐션 허용이 꺼진 SubV7: 5음이 ♯11의 반음 위(단2도·단9도)에 오지 않음 — 그럴 땐 5음을 뺌
  let x = 9; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (const inv of [false, true]) for (let i = 0; i < 500; i++) {
    const q = makeChordOf({ inv, fixTens: ["#11"] }, "dom7", { l: 1, a: -1 }, rnd);
    const g = q.upper.filter(n => n.midi % 12 === 7), ab = q.upper.filter(n => n.midi % 12 === 8);
    assert.ok(g.length && ab.every(a => g.every(n => !(a.midi > n.midi && (a.midi - n.midi) % 12 === 1))), JSON.stringify(q.upper.map(n => n.midi)));
  }
});

test("roman: accidental after the numeral gets its own message — no valid answer has one there (2026-12-02)", () => {
  for (const a of ["VIb", "VI♭", "IV#", "V♭9", "Vb9", "VII♭M7", "V7/IIb", "SubV7/IIb", "VIb/E"]) assert.equal(readAnswer(a, C).error, "romanAcc", a);
  for (const a of ["♭VI", "bVIM7", "IVm7b5", "VIIm7(♭5)", "V7/♭VI", "SubV7/I"]) assert.equal(readAnswer(a, Cm).error, undefined, a);
});

test("slash: when both the chord and the bass are wrong, both messages show (2026-12-03)", () => {
  const f6 = { ...find(C, "IV6"), name: "F6/A", slash: { bass: { l: 5, a: 0 }, bassPc: 9, deg: 3, hybrid: false, func: null } };
  assert.deepEqual(msgKeys(judgeDiatonic("Dm7/F", f6, C)), ["earCRootHigher", "earC2SlashBass"]);
  assert.deepEqual(msgKeys(judgeDiatonic("F6/C", f6, C)), ["earC2SlashBass"]);                        // 위 코드는 맞음
  assert.deepEqual(msgKeys(judgeDiatonic("Dm/A", f6, C)), ["earCRootHigher"]);                         // 베이스는 맞음
  assert.deepEqual(msgKeys(judgeDiatonic("Dm7", f6, C, [], { slashRoot: false })), ["earCRootHigher", "earC2SlashMissing"]);
  assert.deepEqual(msgKeys(judgeDiatonic("Dm7/F", find(C, "IIm7"), C)), ["earC2NotSlash"]);           // 위 코드는 맞음
  assert.deepEqual(msgKeys(judgeDiatonic("Em7/G", find(C, "IIm7"), C)), ["earCRootLower", "earC2NotSlash"]);
});

test("range message ignores the answer's tensions — C7(13) in C major with the modal range is in range (2026-12-03)", () => {
  const q = withTens(nonDiatonic(C).find(x => x.romanName === "V7/IV"), ["9"]);
  for (const a of ["C7(13)", "C7(b9)", "C7(#11)", "C9"]) assert.ok(!msgKeys(judgeDiatonic(a, q, C, rangeItems(C, 5))).includes("earCNotDia"), a);
  assert.ok(msgKeys(judgeDiatonic("C7(13)", q, C, rangeItems(C, 0))).includes("earCNotDia"), "다이아토닉 범위에서는 C7이 없음");
  assert.ok(!msgKeys(judgeDiatonic("Dm7(11)", find(C, "IIm7"), C)).includes("earCNotDia"));
});

test("secondary answers with the wrong target say which way the resolution chord is (2026-12-03)", () => {
  const L = nonDiatonic(C), extra = rangeItems(C, 5), by = n => L.find(x => x.romanName === n);
  assert.deepEqual(msgKeys(judgeDiatonic("V7/III", by("V7/II"), C, extra)), ["earC2TargetLower"]);    // 해결: Dm(문제) vs Em(답)
  assert.deepEqual(msgKeys(judgeDiatonic("V7/VI", by("V7/V"), C, extra)), ["earC2TargetLower"]);
  assert.deepEqual(msgKeys(judgeDiatonic("V7/IV", by("V7/V"), C, extra)), ["earC2TargetHigher"]);
  assert.deepEqual(msgKeys(judgeDiatonic("V7/III", by("V7/V"), C, extra)), ["earC2TargetHigher"]);   // D7(V7/V)에 V7/III: 해결 G(문제) vs E(답)
  assert.deepEqual(msgKeys(judgeDiatonic("B7", by("V7/V"), C, extra)), ["earCRootHigher"]);            // 코드 이름(B7)은 지금처럼 근음 방향
  assert.deepEqual(msgKeys(judgeDiatonic("E7", by("V7/II"), C, extra)), ["earCRootHigher"]);
  assert.deepEqual(msgKeys(judgeDiatonic("SubV7/II", by("V7/II"), C, extra)), ["earCRootDiff"]);      // 해결 코드가 같으면 근음 방향(증4도)
  assert.deepEqual(msgKeys(judgeDiatonic("V7/III", find(C, "IIm7"), C, extra)), ["earCRootHigher"]);  // 문제에 해결 코드가 없으면 근음 방향
});

test("no out-of-range message when the harmonic range is the widest (modal) (2026-12-03)", () => {
  const q = nonDiatonic(C).find(x => x.romanName === "V7/V");
  assert.deepEqual(msgKeys(judgeDiatonic("C♯m7", q, C, rangeItems(C, 5))), ["earCRootHigher", "earCNotDia"]);
  assert.deepEqual(msgKeys(judgeDiatonic("C♯m7", q, C, rangeItems(C, 5), { fullRange: true })), ["earCRootHigher"]);
});

test("chord ①: answers without tensions are right on every voicing, even when the 5th was dropped for two tensions (2026-12-03)", () => {
  let x = 21; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const base = { dom7: "7", M7: "M7", m7: "m7", m7b5: "m7(b5)", "7sus4": "7sus4", mM7: "mM7" };
  for (const inv of [false, true]) for (let i = 0; i < 600; i++) {
    const q = makeChord({ types: Object.keys(base), inv, tens: true, tenMax: 2 }, rnd);
    if (!q.tens.length || q.slash) continue;
    assert.equal(judgeChord(base[q.type], q, { tenOmit: true }).correct, true, q.name);
    assert.equal(judgeChord(base[q.type], q).correct, false, q.name);
    // 일부만 맞게 쓰면 정답, 문제에 없는 텐션을 하나라도 쓰면 오답
    const part = `${base[q.type].replace(/\(b5\)$/, "")}(${[...(q.type === "m7b5" ? ["b5"] : []), q.tens[0]].join(",")})`;
    if (q.tens.length === 2) assert.equal(judgeChord(part, q, { tenOmit: true }).correct, true, part + " " + q.name);
    const wrong = ["9", "b9", "#9", "11", "#11", "13", "b13"].find(t => !q.tens.includes(t) && (E.BY_ID[q.type].ten || []).includes(t) && !q.tens.some(o => E.TEN[o][1] === E.TEN[t][1]));
    if (wrong) assert.equal(judgeChord(`${base[q.type].replace(/\(b5\)$/, "")}(${[...(q.type === "m7b5" ? ["b5"] : []), q.tens[0], wrong].join(",")})`, q, { tenOmit: true }).correct, false, wrong + " " + q.name);
  }
  // 코드 ②도 같은 규칙
  const g = withTens(find(C, "V7"), ["9", "13"]);
  for (const [a, ok] of [["G7(9)", true], ["G7(13)", true], ["G7(9,13)", true], ["G7(b9)", false], ["G7(9,b13)", false], ["G7(13,#11)", false]])
    assert.equal(judgeDiatonic(a, g, C, [], { tenOmit: true }).correct, ok, a);
});

// ---------- 코드 ③ 빈칸 맞히기 (ear/blanks.js, 2026-12-04) ----------
import { makeBlanks, pickBlanks, barsFor, familyOf, relatedII, isRelated, relatedName, readRelated, markRelated, shownRoman } from "../src/assets/js/ear/blanks.js";

test("chord 3 blanks: two bars, always 4 chords (2+2) even with 2 blanks, blanks never the first chord", () => {
  for (const count of [1, 2]) for (let i = 0; i < 300; i++) {
    const key = { root: ["C", "A", "E♭", "F♯"][i % 4], minor: i % 4 === 1 || i % 4 === 3 };
    const r = makeBlanks(key, { range: i % 6, cats: ["7"], count });
    assert.ok(r);
    assert.strictEqual(r.bars.length, 2);
    r.bars.forEach(b => assert.strictEqual(b.reduce((a, x) => a + x, 0), 4));
    assert.strictEqual(r.chords.length, 4);
    assert.deepStrictEqual(r.bars, [[2, 2], [2, 2]]);
    assert.strictEqual(r.blanks.length, count);
    assert.ok(r.blanks.every(b => b > 0 && r.chords[b].blank && r.chords[b].item), "빈칸은 첫 코드가 아니고 코드 ②의 표에 있는 코드");
    assert.ok(r.chords.every(c => (c.item || c.plain).type));
  }
});

test("chord 3 blanks: blank positions follow the weights (20 · 35 · 45 — 2 blanks are two of the last three, later ones more often)", () => {
  const n = 6000, one = [0, 0, 0, 0], two = [0, 0, 0, 0];
  let x = 1;
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { for (const b of pickBlanks(1, k => k > 0, rnd)) one[b]++; for (const b of pickBlanks(2, k => k > 0, rnd)) two[b]++; }
  assert.ok(Math.abs(one[1] / n - 0.2) < 0.03 && Math.abs(one[2] / n - 0.35) < 0.03 && Math.abs(one[3] / n - 0.45) < 0.03, one.join());
  assert.ok(two[0] === 0 && two[1] < two[2] && two[2] < two[3], two.join());
  assert.deepStrictEqual(barsFor(), [[2, 2], [2, 2]]);
});

test("chord 3 blanks: chord shapes apply to the whole progression (triads only → triads, 6 alone can't build one)", () => {
  for (let i = 0; i < 200; i++) {
    const r = makeBlanks({ root: "C", minor: false }, { range: 0, cats: ["3"], count: 1 });
    assert.ok(r.chords.every(c => (c.item || c.plain).type.length <= 4 && ["maj", "min", "dim", "aug", "sus4"].includes((c.item || c.plain).type)),
      r.chords.map(c => (c.item || c.plain).name).join(" "));
  }
  assert.strictEqual(makeBlanks({ root: "C", minor: false }, { range: 0, cats: ["6"], count: 1 }), null);
  assert.strictEqual(familyOf("m7b5"), "dim");
  assert.strictEqual(familyOf("dom7"), "maj");
});

test("chord 3 blanks: Related II can be a blank (range ≥ secondary), named by its plain degree in the key", () => {
  const C = { root: "C", minor: false };
  let found = 0;
  for (let i = 0; i < 1500; i++) {
    const r = makeBlanks(C, { range: 1 + (i % 5), cats: ["7"], count: 1 });
    if (r.blanks.some(b => r.chords[b].item.kind === "ii")) found++;
  }
  assert.ok(found > 0, "Related II 빈칸이 나옴");
  for (let i = 0; i < 300; i++) {   // 다이아토닉 범위에서는 안 나옴
    const r = makeBlanks(C, { range: 0, cats: ["7"], count: 1 });
    assert.ok(r.chords.every(c => c.item?.kind !== "ii"));
  }
  const cases = [[{ l: 4, a: 0 }, "m7", "Gm7", "Vm7"], [{ l: 5, a: -1 }, "m7", "A♭m7", "♭VIm7"], [{ l: 6, a: 0 }, "m7b5", "Bm7(♭5)", "VIIm7(♭5)"]];
  for (const [root, type, name, roman] of cases) {
    const it = relatedII(C, root, type, 1);
    assert.strictEqual(it.name, name); assert.strictEqual(it.romanName, roman);
    assert.ok(judgeDiatonic(roman, it, C, [], {}).correct, roman);
    assert.ok(judgeDiatonic(name, it, C, [], {}).correct, name);
  }
});

test("chord 3 Related answer: only when the next chord is its V7; 'Related' alone asks for the type; odd forms are unknown", () => {
  const C = { root: "C", minor: false };
  const gm = relatedII(C, { l: 4, a: 0 }, "m7", 1);
  const c7 = { type: "dom7", rootPc: 0 }, f = { type: "maj7", rootPc: 5 };
  assert.ok(isRelated([{ item: gm }, { item: c7 }], 0, C));
  assert.ok(!isRelated([{ item: gm }, { plain: f }], 0, C));
  assert.ok(!isRelated([{ item: gm }], 0, C), "마지막 코드는 아님");
  const dm = relatedII(C, { l: 1, a: 0 }, "m7", 1), g7 = { type: "dom7", rootPc: 7 };
  assert.ok(!isRelated([{ item: dm }, { item: g7 }], 0, C), "C장조 Dm7 – G7은 그냥 IIm7");
  const em = relatedII(C, { l: 2, a: 0 }, "m7", 1), a7 = { type: "dom7", rootPc: 9 };
  assert.ok(isRelated([{ item: em }, { item: a7 }], 0, C), "Em7 – A7은 Related");
  const rel = { ...gm, related: true };
  assert.strictEqual(relatedName(rel), "Related IIm7");
  for (const a of ["Related IIm7", "RelatedIIm7", "Vm7", "Gm7"]) {
    const r = readRelated(a, rel, C);
    assert.ok(judgeDiatonic(r ? r.text : a, rel, C, [], {}).correct, a);
  }
  assert.ok(!judgeDiatonic(readRelated("Related IIm7(♭5)", rel, C).text, rel, C, [], {}).correct);
  for (const a of ["Related", "Related II", "RelatedI"]) assert.deepStrictEqual(readRelated(a, rel, C), { error: "relatedType" }, a);
  for (const a of ["A Related", "Related Dm7", "Related III", "Related IIM7", "Related II7", "Related V7"]) assert.deepStrictEqual(readRelated(a, rel, C), { error: "unknown" }, a);
  assert.deepStrictEqual(readRelated("Related IIm7", gm, C), { notRelated: true }, "다음 코드가 V7이 아니면 오답");
  assert.strictEqual(readRelated("Gm7", rel, C), null);
});

// ---------- 코드 ④ 코드 진행 (ear/prog4.js, 2026-12-04) ----------
import { makeProg4, LEVEL_OF_RANGE } from "../src/assets/js/ear/prog4.js";

/** 같은 씨앗이면 같은 수열 (mulberry32) */
function seeded(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

test("chord 4 progression: 4 bars of 4/4, chords per bar follow the option, every chord is a blank", () => {
  const rnd = seeded(4);
  for (let i = 0; i < 120; i++) {
    const s = { range: i % 6, split: ["one", "mid", "two"][i % 3] };
    const r = makeProg4({ root: "C", minor: false }, s, rnd);
    assert.strictEqual(r.bars.length, 4);
    for (const bar of r.bars) {
      assert.strictEqual(bar.reduce((a, b) => a + b, 0), 4);
      if (s.split === "one") assert.deepStrictEqual(bar, [4]);
      if (s.split === "two") assert.deepStrictEqual(bar, [2, 2]);
    }
    assert.strictEqual(r.chords.length, r.bars.flat().length);
    assert.deepStrictEqual(r.chords.map(c => c.beats), r.bars.flat());
    assert.deepStrictEqual(r.blanks, r.chords.map((_, j) => j), "첫 코드도 빈칸");
    assert.ok(r.chords.every(c => c.blank && c.item));
  }
  assert.deepStrictEqual(LEVEL_OF_RANGE, [1, 2, 3, 3, 3, 4]);
});

test("chord 4 progression: every chord grades correct by its own name and degree name (tensions, slash chords, minor keys)", () => {
  const rnd = seeded(44);
  for (let i = 0; i < 240; i++) {
    const key = { root: ["C", "A", "E♭", "F♯"][i % 4], minor: i % 2 === 1 };
    const s = { range: i % 6, split: ["one", "mid", "two"][i % 3], tens: i % 4 === 0, tenMax: 2, slash: i % 3 === 0 };
    for (const c of makeProg4(key, s, rnd).chords) {
      assert.ok(judgeDiatonic(c.item.name, c.item, key, [], { fullRange: true }).correct, `${key.root} ${c.item.name}`);
      assert.ok(!(c.item.slash && c.item.type === "m7b5"), `m7(♭5) 분수코드는 기본형으로: ${c.item.name}`);
      if (c.item.romanName) assert.ok(judgeDiatonic(c.item.romanName, c.item, key, [], { fullRange: true }).correct, `${key.root} ${c.item.romanName}`);
    }
  }
});

test("chord 4 progression: stays in the chosen key (all chords diatonic at range 0); without a key there are no degree names", () => {
  const rnd = seeded(7);
  for (let i = 0; i < 60; i++) {
    const key = { root: ["D", "B♭"][i % 2], minor: false };
    const r = makeProg4(key, { range: 0, split: "one" }, rnd);
    const names = r.chords.map(c => c.item.name).join(" ");
    const dia = chordsOf(key);
    assert.ok(r.chords.every(c => dia.some(x => x.rootPc === c.item.rootPc)), `${key.root}: ${names}`);
    const a = makeProg4(key, { range: 0, split: "mid", atonal: true, slash: true }, rnd);
    assert.ok(a.chords.every(c => c.item.romanName == null), "조성 없이는 도수 이름 없음");
    assert.ok(a.chords.every(c => judgeDiatonic(c.item.name, c.item, key, [], { fullRange: true }).correct));
  }
});

test("chord 4 without a key: any spelling of the same root is right (anySpell), with a key the spelling hint stays", () => {
  const C = { root: "C", minor: false };
  const ab = nonDiatonic(C).find(x => x.name === "A♭M7");
  assert.ok(ab, "A♭M7 in C");
  const keyed = judgeDiatonic("G♯M7", ab, C, [], {});
  assert.ok(!keyed.correct && keyed.spelling, "조가 있으면 철자 안내");
  assert.ok(judgeDiatonic("G♯M7", ab, C, [], { anySpell: true }).correct, "조성 없이는 정답");
  assert.ok(!judgeDiatonic("GM7", ab, C, [], { anySpell: true }).correct, "다른 음은 오답");
});

test("chord 3 Related label: a diatonic chord keeps its degree name, otherwise only 'Related IIm7'", () => {
  const C = { root: "C", minor: false };
  const em = markRelated(relatedII(C, { l: 2, a: 0 }, "m7", 1), C), gm = markRelated(relatedII(C, { l: 4, a: 0 }, "m7", 1), C);
  assert.strictEqual(shownRoman(em), "IIIm7", "C장조 Em7은 다이아토닉 — 도수 그대로");
  assert.strictEqual(shownRoman(gm), "Related IIm7", "C장조 Gm7은 다이아토닉 아님");
  assert.strictEqual(shownRoman(relatedII(C, { l: 4, a: 0 }, "m7", 1)), "Vm7", "Related 자리가 아니면 도수 이름");
});
