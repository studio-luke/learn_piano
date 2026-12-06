// 코드 추론하기 양손 탭 (naming/both.js) 검사.  실행: npm test
import test from "node:test";
import assert from "node:assert";
import { Both } from "../src/assets/js/naming/both.js";
import { NAME_TYPES } from "../src/assets/js/core/naming.js";

const ALL = Object.fromEntries(NAME_TYPES.map(t => [t.id, true]));
const base = { types: ALL, optB: false, bases: Array(12).fill(false), optC: false, cMax: 1, optInv: false, optE: false, slash: false };
const gen = (over = {}, n = 2000) => { let prev = null; return Array.from({ length: n }, () => (prev = Both.generate({ ...base, ...over }, Math.random, prev))); };
const mod12 = n => ((n % 12) + 12) % 12;

test("naming both: bass is the root (C2–D♯3) under a right-hand chord, the first answer is right, tensions ≤ cMax", () => {
  for (const over of [{}, { optInv: true, optC: true, cMax: 2 }, { optC: true, cMax: 1 }, { optE: true }]) {
    for (const q of gen(over)) {
      assert.ok(!q.error, q.error);
      assert.ok(q.bass.midi >= 36 && q.bass.midi <= 51 && mod12(q.bass.midi) === q.rootPc, q.symbol);
      assert.ok(q.upper.every(n => n.midi > q.bass.midi && n.midi >= 53 && n.midi <= 86), q.symbol);
      assert.ok(q.tens.length <= (over.optC ? over.cMax : 0), q.symbol);
      assert.ok(Both.check(q.answers[0].symbol, q).correct, q.symbol + " " + q.answers[0].symbol);
    }
  }
});

test("naming both: optB keeps the root among the chosen bases, prev root is not repeated", () => {
  const bases = Array(12).fill(false); bases[0] = bases[7] = true;
  const qs = gen({ optB: true, bases, slash: true });
  assert.ok(qs.every(q => [0, 7].includes(q.rootPc)));
  assert.ok(qs.every((q, i) => !i || q.rootPc !== qs[i - 1].rootPc));
});

test("naming both: slash chords — C/E style answers, bass must match, plain name is 'write the bass'", () => {
  const qs = gen({ slash: true, optInv: true });
  const sl = qs.filter(q => q.slash);
  assert.ok(sl.length > 200 && sl.length < 800, "about a quarter are slash chords: " + sl.length);
  for (const q of sl) {
    const ok = Both.check(q.symbol, q);
    assert.ok(ok.correct && ok.unlisted === q.symbol, q.symbol + " " + ok.unlisted);
    const head = q.symbol.split("/")[0];
    const wrongBass = ["C", "D", "E", "F", "G", "A", "B"].find(b => mod12([0, 2, 4, 5, 7, 9, 11]["CDEFGAB".indexOf(b)]) !== mod12(q.bass.midi));
    const r = Both.check(head + "/" + wrongBass, q);
    assert.ok(!r.correct && r.slashBass, q.symbol);
    if (q.answers.length === 1) assert.ok(Both.check(head, q).slashMissing, q.symbol);
  }
});

test("naming both: review spec rebuilds the same question (same layout) and a new layout of the same chord", () => {
  for (const q of gen({ slash: true, optInv: true, optC: true, cMax: 2 }, 600)) {
    const sp = JSON.parse(JSON.stringify(Both.specOf(q)));
    const same = Both.fromSpec(sp, true), other = Both.fromSpec(sp, false);
    assert.ok(same && same.symbol === q.symbol && same.notes.map(n => n.midi).join() === q.notes.map(n => n.midi).join(), q.symbol);
    assert.ok(other && other.symbol === q.symbol, q.symbol);
  }
  assert.equal(Both.fromSpec({ ...Both.specOf(gen({}, 1)[0]), bass: [20, "C"] }, true), null);
});
