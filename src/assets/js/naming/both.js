// ===== 코드 추론하기 — 양손 탭의 출제·채점 (순수 함수, 화면 없음 → tests/naming-both.test.js) =====
// 양손 탭(?mode=both, 2026-12-06)은 왼손 베이스 + 오른손 위 화음으로 내요. 배치는 청음 연습 코드 ①·②의 규칙(ear/chords.js)을 그대로 쓰고,
// 출제 설정(코드 종류·특정 베이스·텐션·자리바꿈·옵션 E)은 오른손만 탭과 같은 모양 + 분수코드 허용(이 탭만).
//   - 코드 종류·근음은 오른손만 탭처럼 engine.generate로 고름 (특정 베이스 = 근음, 앞 문제와 같은 근음 피하기, 옵션 E 철자)
//   - 배치는 ear/chords.js makeChordOf: 베이스는 늘 근음(C2~D♯3), 자리바꿈 = 위 화음의 음 순서가 섞임, 텐션은 청음 규칙(흔한 것 위주)
//   - 분수코드(켰을 때 청음과 같은 비율): ear/chords.js pickSlash·makeSlashOf — 전위형(C/E)·하이브리드(D/C), 텐션 없음
//   - 정답 목록·채점은 오른손만 탭의 규칙(core/naming.js answers·check)을 맨 아래 음 = 베이스로 써서. 분수코드 답(C/E)은 여기서 읽음
// 문제 모양은 core/naming.js generate와 같음(notes, pcs, answers, inv, symbol, type …) + bass·upper·slash — 화면(quiz.js)이 같은 코드로 다룸
import { Engine as E } from "../core/engine.js";
import { NAME_TYPES, answers, check as checkName, parse } from "../core/naming.js";
import { makeChordOf, makeSlashOf, pickSlash, spellRoot, chordName, SLASH_RATE, BASS_LOW, BASS_HIGH, UPPER_LOW } from "../ear/chords.js";

const mod12 = n => ((n % 12) + 12) % 12;
const ACC = { "♯": 1, "♭": -1, "𝄪": 2, "𝄫": -2 };
const NAME_RE = /^[A-G][♯♭𝄪𝄫]{0,2}$/u;

/** 보이는 이름 → 음 모양 { midi, name, l, a, oct } (다시 풀기·옵션 E 철자 바꾸기) */
function noteNamed(midi, name) {
  const l = E.LET.indexOf(name[0]);
  const a = [...name.slice(1)].reduce((s, c) => s + ACC[c], 0);
  return { midi, name, l, a, oct: (midi - E.NAT[l] - a) / 12 - 1 };
}

// 청음 배치는 읽기 어려운 철자(E♯, C𝄫 …)를 쉬운 이름으로 바꿔 둠 → 옵션 E가 켜져 있으면 코드의 원래 철자로 되돌림
function respell(q) {
  const names = new Map(E.tonesFor(q.type, q.root, q.tens).tones.map(t => [t.pc, t.name]));
  const fix = n => (names.has(mod12(n.midi)) ? noteNamed(n.midi, names.get(mod12(n.midi))) : n);
  return { ...q, bass: q.slash ? q.bass : fix(q.bass), upper: q.upper.map(fix) };
}

/** 청음 문제(makeChordOf·makeSlashOf) → 코드 추론하기 문제: 맨 아래가 베이스인 음 목록 + 정답 목록 */
function finish(q, inv) {
  const notes = [q.bass, ...q.upper];
  let list = answers(notes, false);
  list.sort((a, b) => (b.rootPc === q.rootPc) - (a.rootPc === q.rootPc));
  if (q.slash) list = [{ symbol: q.name, rootPc: q.rootPc, type: q.type, tens: [] }, ...list];
  return {
    type: q.type, tens: q.tens, root: q.root, rootPc: q.rootPc, alt: false, symbol: q.name, slash: q.slash || null,
    inv, bass: q.bass, upper: q.upper, notes, pcs: new Set(notes.map(n => mod12(n.midi))), answers: list,
  };
}

/** 청음 배치에 넘길 설정 (자리바꿈 = 위 화음 순서 섞기, 텐션 [최대 2개]는 청음의 [제한 없음] — 3개짜리는 아래에서 버림) */
const earSettings = S => ({ inv: !!S.optInv, tens: !!S.optC, tenMax: S.cMax === 2 ? 2 : 1 });

/**
 * 문제 하나.
 * @param S     출제 설정 (naming/settings.js — 오른손만 탭과 같은 모양 + slash)
 * @param prev  바로 앞 문제 (같은 근음 피하기)
 * @returns 문제 또는 { error } (engine.generate와 같은 오류)
 */
export function generate(S, rnd = Math.random, prev = null) {
  const types = Object.fromEntries(NAME_TYPES.map(t => [t.id, !!(S.types && S.types[t.id])]));
  const on = NAME_TYPES.filter(t => types[t.id]).map(t => t.id);
  const s = earSettings(S);
  const optE = !S.optInv && !!S.optE;
  const maxTen = S.optC ? (S.cMax === 2 ? 2 : 1) : 0;
  for (let tries = 0; tries < 60; tries++) {
    // 근음·코드 종류: 오른손만 탭과 같은 고르기 (특정 베이스·앞 문제 근음 피하기·옵션 E)
    const base = E.generate({ types, optB: S.optB, bases: S.bases, optC: false, cMax: 1, optD: false, optE, noAlt: true }, rnd, prev);
    if (base.error) return base;
    let q;
    const sl = S.slash && rnd() < SLASH_RATE && pickSlash(on, rnd);
    if (sl) {
      // 분수코드: 근음은 위에서 고른 근음(특정 베이스 = 근음), 코드 종류는 분수코드 모양에서
      const root = spellRoot(base.rootPc, sl.type);
      const bt = E.spellTone(root, sl.iv[0], sl.iv[1]);
      if (Math.abs(bt.a) > 2) continue;
      q = makeSlashOf(s, sl.type, root, bt, sl.hybrid ? null : sl.iv[1], sl.hybrid, rnd);
    } else {
      q = makeChordOf(s, base.type, optE ? base.root : spellRoot(base.rootPc, base.type), rnd);
      if (q && optE) q = respell(q);
    }
    if (!q || q.tens.length > maxTen) continue;
    const out = finish(q, !!S.optInv);
    if (out.answers.length) return out;
  }
  return { error: "noChord" };
}

/**
 * 답 판정 — core/naming.js check와 같은 모양 + slashMissing(분수코드인데 베이스를 안 씀)·slashBass(쓴 베이스가 다름).
 * 분수코드 답 "C/E": 베이스 글자가 문제의 베이스와 같고, 위 코드가 위 화음(또는 베이스까지 넣은 음)과 맞으면 정답
 *   (청음 코드 ②와 같게 B♭7/A♭ = B♭/A♭). 분수코드가 아닌 문제도 소리가 같으면 정답 (C6 문제에 Am7/C)
 */
export function check(input, q) {
  const text = String(input || "").replace(/\s+/g, "");
  const m = text.match(/^(.+)\/([A-G](?:##|bb|#|b|[♯♭𝄪𝄫]{1,2})?)$/u);   // 6/9의 /9는 베이스가 아님 (글자가 아니라서)
  if (!m) {
    const r = checkName(text, { ...q, inv: false });   // 양손은 자리바꿈과 상관없이 베이스가 근음 (자리바꿈 = 위 화음 순서)
    return q.slash && r.bassWrong ? { ...r, bassWrong: false, slashMissing: true } : r;
  }
  const bp = parse(m[2]);
  if (bp.error) return { error: bp.error, correct: false };
  const upper = { ...q, inv: true, notes: q.upper, pcs: new Set(q.upper.map(n => mod12(n.midi))) };
  const r1 = checkName(m[1], upper);
  if (r1.error) return r1;
  const r2 = checkName(m[1], { ...q, inv: true });
  const r = r1.correct ? r1 : r2;
  const bassOk = bp.rootPc === mod12(q.bass.midi);
  const correct = bassOk && (r1.correct || r2.correct);
  // 맞힌 이름: 정답 목록의 분수코드(q.name)와 같으면 그대로, 아니면 위 코드 이름 + "/베이스"
  const hit = r.matched || r.unlisted;
  return { ...r, correct, bassWrong: false, slashBass: !bassOk, matched: null, unlisted: correct ? (hit.includes("/") ? hit : hit + "/" + q.bass.name) : null };
}

// ---------- 틀린 문제 다시 풀기 ----------
// DB review_queue.spec: 코드(근음·종류·텐션) + 분수코드 베이스 + 자리바꿈 여부 + 그때의 배치(베이스·위 화음의 MIDI와 철자)
/** 다시 풀기용 정보 */
export const specOf = q => ({
  type: q.type, l: q.root.l, a: q.root.a, tens: q.tens, inv: !!q.inv,
  slash: q.slash ? { l: q.bass.l, a: q.bass.a, deg: q.bass.deg ?? null, hybrid: !!q.slash.hybrid } : null,
  bass: [q.bass.midi, q.bass.name], upper: q.upper.map(n => [n.midi, n.name]),
});

/**
 * 저장한 정보로 문제를 다시 만듦 (DB에서 온 값이라 꼼꼼히 확인, 이상하면 null).
 * @param same  true = 처음과 같은 배치, false = 같은 규칙의 다른 배치
 */
export function fromSpec(sp, same, rnd = Math.random) {
  if (!sp || !E.BY_ID[sp.type] || !NAME_TYPES.some(t => t.id === sp.type)) return null;
  if (![sp.l, sp.a].every(Number.isInteger) || sp.l < 0 || sp.l > 6 || Math.abs(sp.a) > 2) return null;
  const tens = Array.isArray(sp.tens) ? sp.tens : [];
  if (!tens.every(t => t in E.TEN) || tens.length > 3) return null;
  const okNote = (x, lo, hi) => Array.isArray(x) && Number.isInteger(x[0]) && x[0] >= lo && x[0] <= hi && typeof x[1] === "string" && NAME_RE.test(x[1]);
  if (!okNote(sp.bass, BASS_LOW, BASS_HIGH) || !Array.isArray(sp.upper) || !sp.upper.length || sp.upper.length > 8
      || !sp.upper.every(x => okNote(x, UPPER_LOW, 86))) return null;
  const sl = sp.slash;
  if (sl && (![sl.l, sl.a].every(Number.isInteger) || sl.l < 0 || sl.l > 6 || Math.abs(sl.a) > 2)) return null;
  const root = { l: sp.l, a: sp.a }, rootPc = E.pcOf(sp.l, sp.a), inv = !!sp.inv;
  let q;
  if (same) {
    const bass = { ...noteNamed(sp.bass[0], sp.bass[1]), deg: sl ? sl.deg : 1 };
    const upper = sp.upper.map(([mm, name]) => noteNamed(mm, name)).sort((x, y) => x.midi - y.midi);
    if (![bass, ...upper].every(n => Number.isInteger(n.oct))) return null;   // 철자와 높이가 안 맞음 (조작된 값)
    const name = chordName({ type: sp.type, tens, root }) + (sl ? "/" + bass.name : "");
    q = { type: sp.type, tens, root, rootPc, bass, upper, slash: sl ? { name: bass.name, hybrid: !!sl.hybrid } : null, name };
  } else {
    const s = { inv, tens: false, fixTens: tens };
    q = sl ? makeSlashOf(s, sp.type, root, { l: sl.l, a: sl.a }, sl.hybrid ? null : sl.deg, !!sl.hybrid, rnd)
      : makeChordOf(s, sp.type, root, rnd);
    if (!q) return null;
    // 처음에 보이던 철자로 (옵션 E로 낸 문제)
    const shown = new Map([sp.bass, ...sp.upper].map(([mm, name]) => [mod12(mm), name]));
    const fix = n => (shown.has(mod12(n.midi)) ? { ...noteNamed(n.midi, shown.get(mod12(n.midi))), deg: n.deg } : n);
    q = { ...q, bass: fix(q.bass), upper: q.upper.map(fix) };
  }
  return finish(q, inv);
}

export const Both = { generate, check, specOf, fromSpec };
