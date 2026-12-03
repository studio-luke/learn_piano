// ===== 청음 연습 — 코드 ② 화성 범위: 다이아토닉 밖의 코드 목록·고르기·해결 소리 (순수 함수 → tests/ear-diatonic.test.js) =====
// 화성 범위(누적, 처음 다이아토닉) 0 다이아토닉 · 1 세컨더리 도미넌트 · 2 SubV7 · 3 SDM · 4 Diminished · 5 모달 인터체인지 (2026-11-29).
// 칸 나눔은 코드 초견의 화성 진행 연습과 같고, 코드 목록도 코드 초견의 역할 목록(improv/grammar.js buildRoles)을 그대로 씀 —
// 엔진 규칙이 바뀌면 두 연습이 함께 바뀌게. 코드 하나만 듣는 연습이라 Related II는 빼고(코드 ③에서), 드문 ♭IIIm7·♭VM7도 뺌.
//   세컨더리: V7/II … (단조 V7/♭III …)  ·  SubV7: SubV7/I … — ♯11을 늘 붙여 들려줌(화성 기능이 잘 들리게, 텐션 옵션과 상관없이).
//     정답 표시에는 ♯11을 쓰지 않음("D♭7 (SubV7/I)") — 답은 D♭7 · D♭7(♯11) 둘 다 정답
//   SDM(장조): IVm7(IVm6·IVmM7) · ♭VIM7 · ♭VII7 · ♭VII7sus4 · ♭IIM7 · IIm7(♭5)  ·  Diminished: 어센딩·디센딩·I°7·V°7
//   모달: 장조 Im7 · ♭IIIM7 · Vm7 · ♭VI7 · ♭VIIM7 · ♭VIIm7 · ♯IVm7(♭5) · IV7 · VIm7(♭5) / 단조 IM7 · IIm7 · IVM7 · ♭IIM7 · ♭VIIm7
//   mM7·augM7은 SDM 칸부터 이 자리에서만: 장조 IVmM7 · IaugM7 · IVaugM7, 단조 ImM7 · ♭IIIaugM7
// 다이아토닉 밖 코드는 7화음이 기본이고, 3화음·6화음은 자연스러운 자리에만(IVm · ♭VI · ♭VI6 …). add9은 다이아토닉에서만.
// 범위를 넓히면 다이아토닉 몫 DIA_SHARE, 나머지는 켠 칸들이 똑같이 나눔(단조의 SDM 칸은 mM7·augM7뿐이라 절반).
import { buildRoles, keyNamed } from "../improv/grammar.js";
import { Engine as E } from "../core/engine.js";
import { chordName, rootText } from "./chords.js";
import { chordsOf, poolOf, pickFrom, degreeRoot, accText, typeText, catOf, easyRoot, ROMAN } from "./diatonic.js";
import { parseName, pcOf } from "./theory.js";

export const STAGES = ["dia", "sec", "subv", "sdm", "dim", "modal"];
const STAGE_OF = { sec: 1, subv: 2, sdm: 3, dim: 4, modal: 5 };
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const mod12 = n => ((n % 12) + 12) % 12;
const DIA_SHARE = 0.4;
const SKIP = new Set(["bIIIm7", "bVM7"]);
// 3화음으로도 내는 자리 (3화음 칩을 골랐을 때) — 역할 id → 코드 종류
const TRIAD = { iv: "min", bVI: "maj", bVIIM7: "maj", bII: "maj", im: "min", bIII: "maj", v: "min", PicI: "maj", IIm: "min", IVM: "maj" };
// SDM 칸부터의 mM7·augM7: [도수, 변화표, 코드 종류]
const LINE = { major: [[1, 0, "augM7"], [4, 0, "augM7"]], minor: [[1, 0, "mM7"], [3, -1, "augM7"]] };
const LINE_W = 0.5;

/** 조 { root, minor } → 코드 초견의 키 */
const keyFor = key => keyNamed(key.root, key.minor);

/** 근음 철자 → 장음계 기준 도수 이름 ("♭II", "♯IV") — 코드 ③의 Related II(blanks.js)도 씀 */
export function romanOf(key, root) {
  const tonic = parseName(key.root);
  const deg = (((root.l - tonic.l) % 7) + 7) % 7 + 1;
  let acc = mod12(pcOf(root) - pcOf(tonic) - MAJOR[deg - 1]);
  if (acc > 6) acc -= 12;
  return { deg, acc, roman: accText(acc) + ROMAN[deg - 1] };
}

/** 목적 코드: 그 근음의 다이아토닉 7화음(같은 근음이 둘이면 비율이 큰 것 — 단조 V는 V7) */
function targetOf(key, pc) {
  const c = chordsOf(key).filter(x => x.cat === "7" && x.rootPc === pc).sort((a, b) => b.w - a.w)[0];
  return c ? { root: c.root, rootPc: c.rootPc, type: c.type, name: c.name } : null;
}

/** 코드 초견 역할 id의 도수 ("bVII7" → 7, "#iv7b5" → 4, "PicI" → 1) */
function degOfId(id) {
  const m = id.replace(/^Pic/, "").match(/^[b#]?(vii|vi|iv|v|iii|ii|i)/i);
  return ROMAN.indexOf(m[1].toUpperCase()) + 1;
}

const cache = new Map();
/**
 * 그 조의 다이아토닉 밖 코드 전부 (모든 칸·모양).
 * 근음 철자는 도수를 따름(E♭장조 ♭IIM7 = F♭M7, SubV7/V = C♭7) — 코드 초견은 읽기 쉬운 이름으로 바꾸지만(F♭ → E) 이 연습은 다이아토닉처럼
 * 조에 맞는 철자가 정답이라서. 읽기 어려운 근음(F♭ · C♭ · E♯ · B♯ · 겹변화표 — E♭장조 ♭IIM7 = F♭M7, D♭장조 ♭VIM7 = B𝄫M7)만
 * 쉬운 이름(EM7 · AM7)으로 보여 주고, 도수대로 쓴 철자(altRoot — 도수 답 ♭IIM7이 읽히는 철자)도 정답 (2026-11-29 — 청음에 집중하게)
 * @returns [{ stage(1~5), kind, deg, acc, cat, type, tens, optTens, w, root, altRoot, rootPc, roman, name, romanName, target }]
 *   optTens: 텐션 옵션이 꺼져 있으면 텐션 없이 답해도 정답(SubV7의 ♯11)   target: 해결 듣기의 목적 코드(없으면 null — I°7)
 */
export function nonDiatonic(key) {
  const k = `${key.root}${key.minor ? "m" : ""}`;
  if (cache.has(k)) return cache.get(k);
  const roles = buildRoles(keyFor(key), 4);
  const tonic = parseName(key.root);
  // 그 도수 자리 글자로 쓴 근음 (높이 pc)
  const strict = (pc, deg) => { const l = (tonic.l + deg - 1) % 7; let a = mod12(pc - pcOf({ l, a: 0 })); if (a > 6) a -= 12; return { l, a }; };
  const diaRoot = id => strict(roles.find(r => r.kind === "dia" && r.id === id).root.pc, degOfId(id));
  const out = [];
  const add = (stage, kind, root, type, w, extra = {}) => {
    const { deg, acc, roman } = romanOf(key, root);
    const tens = extra.tens || [];
    const alt = easyRoot(root);
    const shown = alt || root;
    out.push({ stage, kind, deg, acc, cat: catOf(type), type, tens, optTens: !!extra.optTens, w, root: shown, altRoot: alt ? root : null, rootPc: pcOf(root),
      tenRule: extra.tenRule || null, scale: extra.scale || null,
      // 정답 표시: 텐션 없이 답해도 되는 텐션(SubV7의 ♯11)은 빼고 — 텐션 허용을 켜지 않았으니 (2026-11-29)
      roman, name: chordName({ type, tens: extra.optTens ? [] : tens, root: shown }), romanName: extra.romanName || roman + typeText(type), target: extra.target ?? null });
  };
  for (const r of roles) {
    const stage = STAGE_OF[r.kind];
    if (!stage || SKIP.has(r.id) || r.kind === "dim") continue;   // 디미니시드는 아래에서 따로
    if (r.kind === "sec" || r.kind === "subv") {
      const tid = r.kind === "sec" ? r.targetId : r.id.slice(5);
      const tr = diaRoot(tid), target = targetOf(key, r.target);
      add(stage, r.kind, r.kind === "sec" ? degreeRoot(tr, 5, 0) : degreeRoot(tr, 2, -1), "dom7", 1, {
        romanName: (r.kind === "sec" ? "V7/" : "SubV7/") + romanOf(key, tr).roman, target,
        tenRule: r.kind === "subv" ? "lyd" : /^m/.test(target.type) ? "minorTarget" : "majorTarget",
        ...(r.kind === "subv" ? { tens: ["#11"], optTens: true } : {}),
      });
      continue;
    }
    const root = strict(r.root.pc, degOfId(r.id));
    const ten = { tenRule: r.modalDom ? "lyd" : null, scale: r.scale };   // 모달 도미넌트(♭VII7 · ♭VI7 · IV7)는 리디안 도미넌트
    for (const [type, w] of r.types) if (E.BY_ID[type]) add(stage, r.kind, root, type, w, ten);
    if (TRIAD[r.id]) add(stage, r.kind, root, TRIAD[r.id], 1);
  }
  // 디미니시드: 어센딩(목적 코드의 반음 아래)을 먼저, 같은 높이가 없을 때만 디센딩(반음 위) — 같은 소리라 하나만 두되,
  // 더 흔한 어센딩의 해결을 들려주게 (코드 초견 목록은 디센딩이 먼저 들어가 F♯°7 → G 대신 G♭°7 → F가 됨). 단조 VII°7 자리는 다이아토닉이라 뺌.
  // I°7은 목적 코드가 I과 같은 근음이라 해결 듣기 없음, V°7은 V7로
  const used = new Set(roles.filter(r => r.id === "viio").map(r => r.root.pc));
  const descs = roles.filter(r => r.dimKind === "desc").map(r => ({ pc: r.target, tr: diaRoot(r.id.slice(5)) }));
  for (const d of descs) {
    const up = degreeRoot(d.tr, 7, 0);
    if (!used.has(pcOf(up))) { used.add(pcOf(up)); add(4, "dim", up, "dim7", 1, { target: targetOf(key, d.pc) }); }
  }
  for (const d of descs) {
    const down = degreeRoot(d.tr, 2, -1);
    if (!used.has(pcOf(down))) { used.add(pcOf(down)); add(4, "dim", down, "dim7", 1, { target: targetOf(key, d.pc) }); }
  }
  add(4, "dim", tonic, "dim7", 1);
  add(4, "dim", degreeRoot(tonic, 5, 0), "dim7", 1, { target: targetOf(key, pcOf(degreeRoot(tonic, 5, 0))) });
  for (const [deg, acc, type] of LINE[key.minor ? "minor" : "major"]) add(3, "line", degreeRoot(tonic, deg, acc), type, LINE_W);
  cache.set(k, out);
  return out;
}

/** 화성 범위 안의 다이아토닉 밖 코드 (모양·도수 칩으로 거르기 전) */
export const rangeItems = (key, range) => nonDiatonic(key).filter(x => x.stage <= range);

/**
 * 문제 고르기. 범위가 다이아토닉이면 예전과 같음(pickDiatonic). 넓히면 칸(다이아토닉 · 세컨더리 …)을 먼저 고르고 그 안에서 —
 * 고른 코드 모양·도수 칩 안에서, 바로 앞 문제와 같은 도수 칩은 연달아 내지 않음. add9은 다이아토닉 범위에서만
 * @param s  { cats, degs, range }
 */
export function pickInRange(key, s, prev = null, rnd = Math.random) {
  const range = s.range || 0;
  const dia = poolOf(key, range ? { ...s, cats: s.cats.filter(c => c !== "add9") } : s);
  if (!range) return pickFrom(dia, prev, rnd);
  const fits = x => s.cats.includes(x.cat) && s.degs.includes(x.deg);
  const buckets = [[dia, DIA_SHARE]];
  const others = STAGES.slice(1, range + 1).map((_, i) => rangeItems(key, range).filter(x => x.stage === i + 1 && fits(x)))
    .map((items, i) => [items, i + 1 === 3 && key.minor ? 0.5 : 1]).filter(([items]) => items.length);
  const share = (1 - DIA_SHARE) / Math.max(1, others.reduce((a, [, w]) => a + w, 0));
  buckets.push(...others.map(([items, w]) => [items, w * share]));
  const live = buckets.filter(([items]) => items.length);
  if (!live.length) return null;
  let x = rnd() * live.reduce((a, [, w]) => a + w, 0);
  for (const [items, w] of live) { x -= w; if (x < 0) return pickFrom(items, prev, rnd); }
  return pickFrom(live.at(-1)[0], prev, rnd);
}

// ---------- 해결 듣기 (세컨더리·SubV7·디미니시드 — 문제 → 목적 코드) ----------
/**
 * 목적 코드의 배치: 베이스는 문제 베이스에서 가장 가까운 근음(C2~D♯3), 위 화음은 밀집 배치 4가지 중 문제 위 화음에서 덜 움직이는 것
 * (맨 위 음 움직임은 2배로 셈) — 1-6-2-5-1의 보이스리딩과 같은 방식
 * @param q       문제 배치 { bass: { midi }, upper: [{ midi }] }
 * @param target  { rootPc, type }
 * @returns { bass, upper: [MIDI] }
 */
export function resolveVoicing(q, target) {
  const bassOpts = []; for (let m = 36; m <= 51; m++) if (mod12(m) === target.rootPc) bassOpts.push(m);
  const bass = bassOpts.reduce((a, b) => (Math.abs(b - q.bass.midi) < Math.abs(a - q.bass.midi) ? b : a));
  const pcs = E.BY_ID[target.type].tones.map(([s]) => mod12(target.rootPc + s));
  const from = q.upper.map(n => n.midi);
  const cost = v => from.reduce((a, m) => a + Math.min(...v.map(x => Math.abs(x - m))), 0) + Math.abs(v.at(-1) - from.at(-1));
  let best = null;
  for (let lo = Math.max(53, bass + 3); lo <= 72; lo++) {
    if (!pcs.includes(mod12(lo))) continue;
    const v = []; for (let m = lo; m < lo + 12; m++) if (pcs.includes(mod12(m))) v.push(m);
    if (v.length === pcs.length && (!best || cost(v) < cost(best))) best = v;
  }
  return { bass, upper: best };
}

// ---------- 텐션 (2026-11-29) ----------
// 텐션 허용을 켜면 7화음에 붙는 텐션: 엔진 규칙(코드 종류마다 붙을 수 있는 것) 안에서
//   다이아토닉: 조의 음계에 있는 음, 어보이드 노트(코드 음의 반음 위) 제외 — 도미넌트 7·7sus4는 음계에 있으면 됨(♭9도).
//     단조는 자연단음계, V 자리(V7 · V7sus4)와 VII°7은 자연단음계 + 이끔음(♯9 = 자연단음계의 ♭7도), IV7 · VIm7(♭5)는 도리안 —
//     장조 V7 9·13, 단조 V7 ♭9·♯9·♭13
//   세컨더리: 장조 코드로 가면 9·13, 단조 코드로 가면 ♭9·♯9·♭13 · SubV7과 모달 도미넌트(♭VII7 · ♭VI7 · IV7): 9·♯11·13(리디안 도미넌트)
//   SDM·모달의 그 밖의 코드: 코드 초견과 같은 코드스케일(빌려 온 선법)로 다이아토닉과 같은 규칙
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 10, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };
const DOMINANT = new Set(["dom7", "7sus4"]);
/** 다이아토닉 코드의 음계 이름 */
function diaScale(item, key) {
  if (!key.minor) return "major";
  if ((item.deg === 5 && DOMINANT.has(item.type)) || item.type === "dim7") return "harmonic";
  if ((item.deg === 4 && item.type === "dom7") || (item.deg === 6 && item.acc === 0 && item.type === "m7b5")) return "dorian";
  return "minor";
}
/**
 * 그 문제(다이아토닉·화성 범위 항목)에 붙일 수 있는 텐션 id 목록 (없으면 [])
 * @param item  chordsOf · nonDiatonic 항목    @param key  조
 */
export function allowedTens(item, key) {
  const T = E.BY_ID[item.type], ten = T.ten || [];
  if (!T.seventh || !ten.length) return [];
  if (item.tenRule === "lyd") return ten.filter(t => ["9", "#11", "13"].includes(t));
  if (item.tenRule === "minorTarget") return ten.filter(t => ["b9", "#9", "b13"].includes(t));
  if (item.tenRule === "majorTarget") return ten.filter(t => ["9", "13"].includes(t));
  const tonic = pcOf(parseName(key.root));
  const scale = item.scale || new Set(SCALES[item.stage ? (key.minor ? "minor" : "major") : diaScale(item, key)].map(x => (tonic + x) % 12));
  const chord = T.tones.map(([semi]) => (item.rootPc + semi) % 12);
  return ten.filter(t => {
    const pc = (item.rootPc + E.TEN[t][0]) % 12;
    if (!scale.has(pc) && !chord.includes(pc)) return false;
    return DOMINANT.has(item.type) || !chord.some(c => mod12(pc - c) === 1);   // 어보이드: 코드 음의 반음 위
  });
}

/** 텐션을 붙인 문제 항목 — 이름 "Dm7(9) (IIm7(9))", 텐션까지 써야 정답 (세컨더리는 "V7(♭9)/II"처럼 / 앞에) */
export function withTens(item, tens) {
  if (!tens.length) return { ...item, tens: [], optTens: false };
  // 근음 글자 뒤(종류 + 괄호)를 도수 이름에 그대로 — m7(♭5)에 11을 붙이면 "VIIm7(♭5,11)"
  const full = chordName({ type: item.type, tens, root: item.root }), body = full.slice(rootText(item.root).length);
  const slash = item.romanName.indexOf("/");
  const romanName = slash < 0 ? item.roman + body
    : item.romanName.slice(0, slash - E.BY_ID[item.type].std[0].length) + body + item.romanName.slice(slash);
  return { ...item, tens, optTens: false, name: full, romanName };
}

// ---------- 분수코드 (2026-12-02) ----------
// 출제 설정 "분수코드 허용"이면 문제의 일부를 분수코드로 — 전위형 90 : 하이브리드 10 (코드 ①과 같은 비율), 텐션은 붙이지 않음.
//   전위형: 코드 ①과 같은 자리(3화음 3·5음, M7 3·5음, m7·7 3·5·7음, 6·m6·add9 3음 …). 다이아토닉 코드는 베이스가 조의 음
//     (단조는 자연·화성·가락단음계의 음)일 때만 — C장조 G/F O, C/B♭ X. 다이아토닉 밖은 세컨더리 도미넌트의 3·5·7음(D7/F♯ · D7/A · D7/C)과
//     SDM IVm · IVm6의 3음(Fm/A♭ · Fm6/A♭)만. m7(♭5) · dim7 · sus · aug · SubV7 · 모달은 기본형만
//   하이브리드: 조 안에서 흔한 것만 — 장조 IV/V · IVM7/V · IIm7/V · V/I, SDM부터 II/I, Dim부터 VII°7/I / 단조 IVm7/V · ♭VII/I.
//     기능 이름(func)이 있으면 기본형으로 답할 때 그 이름이 정답(FM7/G = G7sus4(9,13), D/C = D7), 없으면(G/C · B°7/C) 분수코드로만
const INV = {
  maj: [[4, 3], [7, 5], [10, 7]], min: [[3, 3], [7, 5], [10, 7]], M7: [[4, 3], [7, 5]], m7: [[3, 3], [7, 5], [10, 7]],
  dom7: [[4, 3], [7, 5], [10, 7]], "6": [[4, 3]], m6: [[3, 3]], add9: [[4, 3], [7, 5]], madd9: [[3, 3], [7, 5]],
};
const MINOR_BASS = [0, 2, 3, 5, 7, 8, 9, 10, 11];   // 단조에서 베이스로 쓰는 음: 자연·화성·가락단음계
// [위 코드 도수·변화표·종류], [베이스 도수·변화표], [기능 도수·변화표·종류·텐션] | null, 나오는 화성 범위, 기능의 도수 이름(따로 쓸 때)
const HYBRIDS = {
  major: [
    [[4, 0, "maj"], [5, 0], [5, 0, "7sus4", ["9"]], 0],          // F/G = G7sus4(9)
    [[4, 0, "M7"], [5, 0], [5, 0, "7sus4", ["9", "13"]], 0],     // FM7/G = G7sus4(9,13)
    [[2, 0, "m7"], [5, 0], [5, 0, "7sus4", ["9"]], 0],           // Dm7/G = G7sus4(9)
    [[5, 0, "maj"], [1, 0], null, 0],                             // G/C
    [[2, 0, "maj"], [1, 0], [2, 0, "dom7", []], 3, "V7/V"],       // D/C = D7 (리디안)
    [[7, 0, "dim7"], [1, 0], null, 4],                            // B°7/C (= D°7/C)
  ],
  minor: [
    [[4, 0, "m7"], [5, 0], [5, 0, "7sus4", ["b9", "b13"]], 0],   // Dm7/E = E7sus4(♭9,♭13)
    [[7, -1, "maj"], [1, 0], [1, 0, "7sus4", ["9"]], 0],         // G/A = A7sus4(9)
  ],
};

/** 분수코드 항목 공통: 이름 "C/E", 도수 이름은 위 코드(기능) 그대로 — 도수 표기에는 자리바꿈을 적지 않음 */
const slashName = (type, root, bass) => chordName({ type, tens: [], root }) + "/" + rootText(bass);

/** 문제 항목의 전위형 하나 (그 항목에 맞는 베이스가 없으면 null) */
export function inversionOf(item, key, rnd = Math.random) {
  const tonic = pcOf(parseName(key.root));
  const scale = new Set((key.minor ? MINOR_BASS : MAJOR).map(x => (tonic + x) % 12));
  let opts = INV[item.type] || [];
  if (item.stage) {
    if (item.kind === "sec") opts = INV.dom7;
    else if ((item.kind === "sdm") && item.deg === 4 && (item.type === "min" || item.type === "m6")) opts = [[3, 3]];
    else return null;
  } else opts = opts.filter(([semi]) => scale.has((item.rootPc + semi) % 12));
  if (!opts.length) return null;
  const [semi, deg] = opts[Math.floor(rnd() * opts.length)];
  const t = E.spellTone(item.root, semi, deg), bass = easyRoot(t) || { l: t.l, a: t.a };
  return { ...item, tens: [], optTens: false, name: slashName(item.type, item.root, bass),
    slash: { bass, bassPc: pcOf(bass), deg, hybrid: false, func: null } };
}

/** 화성 범위 안의 하이브리드 항목들 (도수 칩은 기능의 근음 — 기능이 없으면 베이스의 도수) */
export function hybridItems(key, range) {
  const tonic = parseName(key.root);
  return HYBRIDS[key.minor ? "minor" : "major"].filter(h => h[3] <= range).map(([[ud, ua, type], [bd, ba], f, , fRoman]) => {
    const root = degreeRoot(tonic, ud, ua), bass = degreeRoot(tonic, bd, ba);
    let func = null;
    if (f) {
      const fr = degreeRoot(tonic, f[0], f[1]), name = chordName({ type: f[2], tens: f[3], root: fr });
      func = { type: f[2], tens: f[3], root: fr, rootPc: pcOf(fr), name,
        romanName: fRoman || romanOf(key, fr).roman + name.slice(rootText(fr).length) };
    }
    return { stage: 0, kind: "hybrid", deg: f ? f[0] : bd, acc: 0, cat: "7", type, tens: [], root, rootPc: pcOf(root), altRoot: null,
      name: slashName(type, root, bass), romanName: func ? func.romanName : null, target: null,
      slash: { bass, bassPc: pcOf(bass), deg: null, hybrid: true, func } };
  });
}
