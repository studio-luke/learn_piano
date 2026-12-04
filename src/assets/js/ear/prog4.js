// ===== 청음 연습 — 코드 ④ 코드 진행: 문제 만들기 (순수 함수 → tests/ear-diatonic.test.js) =====
// 2026-12-04. 규칙은 chordoven-spec.md "청음 연습" 코드 ④. 화면 흐름은 ear/chord3.js(③과 같이 씀) · ear/chord1.js. 요약:
//   - 4/4, 4마디(2026-12-04 8마디는 뺌 — 맞히기에 너무 길어서). 한 마디 코드 수 1개 · 1~2개 · 2개(코드 초견의 나눔과 같음). 모든 칸이 빈칸(첫 코드도)
//   - 진행은 코드 초견 8마디 코드진행 생성기(improv/grammar.js generateGrammar — 개연성 높음, 조는 출제 설정의 조).
//     8마디를 만든 뒤 1~4마디 또는 5~8마디(반반 — 반종지 · 종지로 끝남)
//   - 화성 범위 슬라이더(②③과 같은 칸) → 생성기 난이도: 다이아토닉 1 · 세컨더리 2 · SubV7 · SDM · Dim 3 · 모달 4. 조성 없이 = 난이도 6
//   - 텐션 · 분수코드는 생성기 옵션 그대로(텐션 최대 1개 · 최대 2개, 분수코드 = 전위형 · 하이브리드 · 베이스 라인)
//   - 코드마다 코드 ②의 표 항목 모양(item)으로 바꿔 채점을 ②③과 같게: 표에 있으면 그 항목(도수 이름 V7/V 등),
//     Related II는 blanks.js relatedII, 그 밖(라인 클리셰의 augM7 등)은 조에서의 도수 그대로. 조성 없이는 도수 이름 없음
import { generateGrammar, keyNamed, strong } from "../improv/grammar.js";
import { chordName, rootText } from "./chords.js";
import { chordsOf, easyRoot, typeText } from "./diatonic.js";
import { nonDiatonic, romanOf, withTens, hybridItems } from "./nondiatonic.js";
import { relatedII } from "./blanks.js";
import { parseName, pcOf } from "./theory.js";

/** 화성 범위(0~5) → 생성기 난이도 */
export const LEVEL_OF_RANGE = [1, 2, 3, 3, 3, 4];
export const ATONAL_LEVEL = 6;
/** 한 마디 코드 수 → 마디 나누기 [[박 수, …], 비율] (코드 초견 progression.js SPLITS의 4박 마디와 같음) */
const SPLITS = { one: [[[4], 1]], mid: [[[4], 0.6], [[2, 2], 0.4]], two: [[[2, 2], 1]] };

function pickBy(list, rnd) {
  let r = rnd() * list.reduce((a, x) => a + x[1], 0);
  for (const x of list) if ((r -= x[1]) < 0) return x[0];
  return list.at(-1)[0];
}

/** 조에서의 도수 그대로인 항목 (표에 없는 코드) — 조성 없이(key null)는 도수 이름 없음 */
function plainItem(key, root, type) {
  const easy = easyRoot(root), shown = easy || root;
  const r = key ? romanOf(key, root) : { deg: null, acc: 0, roman: null };
  return { stage: 0, kind: "other", deg: r.deg, acc: r.acc, cat: "7", type, tens: [], optTens: false, w: 1, root: shown, altRoot: easy ? root : null,
    rootPc: pcOf(root), tenRule: null, scale: null, roman: r.roman, name: chordName({ type, tens: [], root: shown }),
    romanName: r.roman ? r.roman + typeText(type) : null, target: null };
}

/** 기본형 항목: 코드 ②의 표 → Related II → 도수 그대로 */
function baseItem(key, q) {
  const root = { l: q.root.l, a: q.root.a };
  if (!key) return plainItem(null, root, q.type);
  if (q.kind === "ii" && (q.type === "m7" || q.type === "m7b5")) return relatedII(key, root, q.type, /subv/.test(String(q.role)) ? 2 : 1);
  const pool = [...chordsOf(key), ...nonDiatonic(key)];
  return pool.find(x => x.rootPc === q.rootPc && x.type === q.type) || plainItem(key, root, q.type);
}

/**
 * 생성기 코드 q → 채점 항목. 텐션은 withTens(분수코드에는 붙이지 않음), 분수코드는 slash { bass, bassPc, deg, hybrid, func } (nondiatonic.js와 같은 모양)
 * 하이브리드는 코드 ②의 하이브리드 표에 있으면 그것(기능 이름으로도 정답), 없으면 기능 이름 없이 코드 이름으로만
 */
export function itemOfQ(key, q) {
  const item = baseItem(key, q);
  // 분수코드: 텐션 없이 (코드 ②와 같음 — 분수코드 배치 makeSlashOf가 텐션을 붙이지 않아서)
  // m7(♭5)의 분수코드(Dm7(♭5)/A♭ 등)는 기본형으로 — 실제로 드물고 이름이 길어 칸에 안 들어가서 (2026-12-04, 코드 ②③에는 원래 없음)
  if (q.bass && q.bassPc !== q.rootPc && q.type !== "m7b5") {
    const b0 = parseName(q.bass), bass = easyRoot(b0) || b0;   // q.bass는 음이름 글자("A♭")
    if (q.slash === "hybrid") {
      const h = key && hybridItems(key, 5).find(x => x.rootPc === q.rootPc && x.type === q.type && x.slash.bassPc === pcOf(bass));
      if (h) return h;
      return { ...item, romanName: null, name: item.name + "/" + rootText(bass), slash: { bass, bassPc: pcOf(bass), deg: null, hybrid: true, func: null } };
    }
    const deg = ((bass.l - item.root.l) % 7 + 7) % 7 + 1;
    return { ...item, name: item.name + "/" + rootText(bass), slash: { bass, bassPc: pcOf(bass), deg, hybrid: false, func: null } };
  }
  if (!q.tens?.length) return item;
  return item.romanName ? withTens(item, q.tens)
    : { ...item, tens: q.tens, name: chordName({ type: item.type, tens: q.tens, root: item.root }) };   // 도수 이름이 없으면(조성 없이) 이름만
}

/**
 * 문제 하나.
 * @param key  { root, minor } — 조성 없이(s.atonal)면 무시
 * @param s    { range 0~5, split "one" | "mid" | "two", tens(텐션 허용), tenMax 1 | 2, slash(분수코드 허용), atonal }
 * @returns { bars: [[박, …] × 4마디], chords: [{ item, beats, blank: true }], blanks: [0, 1, …] }
 */
export function makeProg4(key, s, rnd = Math.random) {
  const slots = Array.from({ length: 8 }, (_, b) => {
    const lens = pickBy(SPLITS[s.split] || SPLITS.mid, rnd);
    let start = 0;
    return lens.map((len, i) => { const sl = { len, start, strong: strong(lens, i, b) }; start += len; return sl; });
  });
  const o = { tension: s.tens ? String(s.tenMax === 2 ? 2 : 1) : "off", slash: !!s.slash, chance: 1,
    level: s.atonal ? ATONAL_LEVEL : LEVEL_OF_RANGE[s.range] ?? 4, ...(s.atonal ? {} : { key: keyNamed(key.root, key.minor) }) };
  const g = generateGrammar(o, slots, rnd);
  const from = rnd() < 0.5 ? 0 : 4, n = 4;
  const k = s.atonal ? null : key;
  const bars = slots.slice(from, from + n).map(bar => bar.map(x => x.len));
  const chords = g.chords.slice(from, from + n).flatMap((bar, b) => bar.map((q, i) => ({ item: itemOfQ(k, q), beats: slots[from + b][i].len, blank: true })));
  return { bars, chords, blanks: chords.map((_, i) => i) };
}

