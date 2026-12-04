// ===== 코드 초견 코드진행 문법 — 8마디 한 벌 만들기 (순수 함수) =====
// generateGrammar: 조를 정하고(난이도 5부터 키 계획) 1마디 첫 코드부터 한 자리씩 고른 뒤(attempt) 조건 검사(check) —
//   안 맞으면 처음부터 다시(최대 RETRIES번, 그래도 안 되면 어긴 것이 가장 적은 것). 난이도 6은 atonal.js(attempt6).
// 텐션 옵션 보장(ensureTension), 개연성 [랜덤](generateRandom), II-V 개수(countIIV — 테스트도 씀)도 여기.
import { Engine } from "../../core/engine.js";
import { iv, pickBy } from "./util.js";
import { scaleOf, chooseKey, buildRoles } from "./chord-functions.js";
import { isDominant, transition, REPEAT_ODDS, PATTERNS, CLICHE_ODDS, CLICHE_DEG, CLICHE_LONG, CLICHE_BAR_EACH, clicheFor, PATTERN_ODDS, MONEY_ODDS, TEMPERATURE, strong } from "./next-chord.js";
import { makeChord, bassLine, realize, inversionsOf, surprise } from "./make-chord.js";
import { keyPlan, MOD_HOW, CONFIRM, reread, makeEnv } from "./modulate.js";
import { STAGE_DIM, DIA_DECAY, diatonicIn, PICK_ODDS, lineType, lineNeighbor, streamEnv } from "./harmony-mode.js";
import { ALL_KEYS, allEnvs, attempt6 } from "./atonal.js";

const RETRIES = 60;

// ---------- 한 진행 만들기 ----------
/**
 * 난이도 1·2 코드진행.
 * @param o       { tension, slash, level(0~3), chance(1~3), key?(조를 정할 때 — keyNamed) }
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

// ---------- 텐션 옵션 보장 (2026-11-17) ----------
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
 * 코드 개연성 4 — 완전 무작위 (비추천, 규칙 초안 Q7): 그 난이도의 코드 목록 안에서 같은 비율로 아무거나. 진행 규칙 없음.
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
        // mM7·augM7: 라인 클리셰가 없는 랜덤이라 그 자리(위 LINE_TYPE)의 코드 종류로 드물게 (난이도 2부터, 2026-11-17)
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

/** 코드에 역할 정보를 붙임 (roleObj는 베이스 라인 단계용, keyName은 그 코드를 읽는 키(난이도 5부터 자리마다 다름) — 화면에 안 보이게 열거 안 됨) */
export function tag(q, role, pattern, key) {
  Object.defineProperty(q, "roleObj", { value: role, enumerable: false, writable: true });
  if (key) Object.defineProperty(q, "keyName", { value: key.name, enumerable: false, writable: true });
  return Object.assign(q, { role: role.id, kind: role.kind, fn: role.fn, pattern });
}

export function attempt(o, slots, rnd, fits) {
  // o.key: 조를 정해서 (청음 연습 코드 ④ — 출제 설정의 조, 2026-12-04). 없으면 난이도에 맞는 조를 고름
  const X = o.stream ? o.stream.keys[0] : o.key || chooseKey(rnd, o.level);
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
    // 개연성 3: 코드마다 10%로 "뜬금없는" 디미니시드·도미넌트 7 — 8마디는 난이도 3부터(2026-11-17, 전엔 1부터), 화성 모드는 다이아토닉 범위 밖에서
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
      // 4박 마디에서 2박짜리(1박 코드 둘)는 셋째 박에서도 (2026-11-13)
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

// ---------- 조건 검사 (docs §11, 2026-11-11) ----------
/** II-V 개수: II-minor(m7·m7(♭5) 계열) 바로 뒤에 그 완전5도 아래 도미넌트 7(sus 포함) */
export function countIIV(chords) {
  let n = 0;
  for (let i = 1; i < chords.length; i++) {
    const a = chords[i - 1], b = chords[i];
    if (/^(m7|m7b5|m9|m11)$/.test(a.type) && /^(dom7|7sus4|dom9|dom13|aug7)$/.test(b.type) && !b.bass && iv(b.rootPc, a.rootPc) === 7) n++;
  }
  return n;
}

export function check(o, key, flat, chords, used, unconfirmed = 0) {
  const v = [];
  const tonicPc = Engine.pcOf(key.l, key.a);
  // 토닉이 한 번은 (조가 들리게) — 난이도 4까지. 5부터는 대신 개연성 1에서 바뀐 키마다 확인(CONFIRM)
  if (o.level < 5 && !(o.stream && o.stream.keys.length > 1) && !chords.some(c => c.rootPc === tonicPc && (c.role === "I" || c.role === "i"))) v.push("no tonic");
  if (o.chance === 1 && unconfirmed) v.push("key not confirmed");
  // II-V 최소: 개연성 1 → 2번, 2 → 1번. 라인 클리셰가 2마디 이상을 차지하면 하나 줄임 (남은 마디가 적어서 — 2026-11-13, 4마디 → 2마디는 클리셰 비율을 맞추려고 바꿈)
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
  // 난이도 1부터: 1마디 첫 코드와 5마디 첫 코드가 같은 코드면 안 됨 — 코드 이름 전체로 비교(CM7 → C6·C/E는 다른 코드, 2026-11-13)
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
