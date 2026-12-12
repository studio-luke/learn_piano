// ===== 8마디 코드 진행 만들기 — 악보 고치기 규칙 (순수 함수, tests/improv.test.js) =====
// 2026-12-12. 만든 진행(improv/progression.js generateProgression의 결과)을 손으로 고치는 규칙만 — 화면은 improv/prog-ui.js.
//   - 코드 바꾸기·지우기·더하기: 지운 코드의 박은 같은 마디의 바로 앞 코드가 이어받음. 마디 첫 코드는 지울 수 없음.
//     빈 박(코드가 시작하지 않는 박)에 더하면 그 박부터 다음 코드 전까지, 앞 코드는 그만큼 짧아짐.
//     한 마디에 코드는 박(펄스) 수까지 — 4/4·12/8은 4개, 3/4·9/8은 3개, 2/4·6/8은 2개
//   - 입력한 코드 이름은 코드 추론하기와 같이 읽음(core/naming.js parse — Gh7 → Gm7(♭5), C9 → C7(9)) + 분수코드 "C/E".
//     악보에는 엔진 표기로, 근음 철자는 입력 그대로, 그 진행의 기호 표기(△·-·°·+)에 맞춰
//   - 박자표 바꾸기: 한 마디 코드가 2개까지면 어느 박자표로든(2개는 마디를 반으로), 3개 이상인 마디가 있으면
//     박 수가 같은 박자표끼리만(4/4 ↔ 12/8, 3/4 ↔ 9/8) — 3/4 ↔ 4/4는 코드 자리가 애매해져서
// 모든 함수는 진행을 고치지 않고 새 진행을 돌려줌 (실행 취소용으로 앞 진행을 그대로 둘 수 있게)
import { Engine } from "../core/engine.js";
import { parse } from "../core/naming.js";
import { METERS, restyle } from "./progression.js";

const rootText = r => Engine.LET[r.l] + (r.a > 0 ? "♯" : "♭").repeat(Math.abs(r.a));
const copy = p => structuredClone(p);

/**
 * 코드 이름 글자 → { q }(진행의 코드와 같은 모양) 또는 { error }
 *   error: "empty" | "lowerRoot" | "noParen" | "unknown" (core/naming.js parse와 같음 — 화면 문구도 코드 추론하기 것을 씀)
 * @param style  그 진행의 기호 표기 (progression.js — p.style)
 */
export function chordFromText(text, style) {
  const s = String(text || "").replace(/\s+/g, "");
  if (!s) return { error: "empty" };
  const m = s.match(/^(.+)\/([A-Ga-g](?:##|bb|#|b|[♯♭𝄪𝄫]{1,2})?)$/u);   // 6/9의 /9는 베이스가 아님 (글자가 아니라서)
  const p = parse(m ? m[1] : s);
  if (p.error) return { error: p.error };
  let bass = null;
  if (m) {
    const b = parse(m[2]);
    if (b.error) return { error: b.error };
    bass = b.root;
  }
  const T = Engine.BY_ID[p.type];
  const std = T.std[0].match(/^(.*)\((.*)\)$/);
  const head = p.alt ? "7alt" : std ? std[1] : T.std[0];
  const items = p.alt ? [] : (std ? std[2].split(",") : []).concat(p.tens.map(Engine.tenText));
  const q = Engine.rebuild({ l: p.root.l, a: p.root.a, type: p.type, tens: p.tens, alt: !!p.alt, head, items }, { optE: true, loose: true });
  if (!q) return { error: "unknown" };
  q.bassPc = q.rootPc;
  if (bass) {
    const pc = Engine.pcOf(bass.l, bass.a);
    if (pc !== q.rootPc) Object.assign(q, { bass: rootText(bass), bassPc: pc, slash: q.tones.some(t => t.pc === pc) ? "inv" : "hybrid" });
  }
  return { q: restyle(q, style) };
}

/** 마디의 "/B♭" 줄임 다시 맞추기 — 같은 마디에서 바로 앞과 위 코드가 같고 베이스만 다름 (progression.js와 같은 규칙) */
function reshort(bar) {
  const upper = q => q.rootName + q.label;
  bar.forEach((x, i) => { x.short = !!(i && x.q.bass && upper(bar[i - 1].q) === upper(x.q)); });
}

/** 코드 바꾸기 */
export function setChord(p, b, i, q) {
  const n = copy(p);
  n.bars[b][i].q = q;
  reshort(n.bars[b]);
  return n;
}

/** 코드 지우기 — 마디 첫 코드는 null(지울 수 없음). 박은 바로 앞 코드가 이어받음 */
export function deleteChord(p, b, i) {
  if (i <= 0) return null;
  const n = copy(p), bar = n.bars[b];
  bar[i - 1].len += bar[i].len;
  bar.splice(i, 1);
  reshort(bar);
  return n;
}

/** 마디 b에서 코드를 더할 수 있는 박들 (코드가 시작하지 않는 박) */
export function emptyBeats(p, b) {
  const starts = new Set(p.bars[b].map(c => c.start));
  return Array.from({ length: p.meter.pulses }, (_, k) => k).filter(k => !starts.has(k));
}

/** 빈 박 start에 코드 더하기 — 그 박을 덮던 코드가 짧아짐. 이미 코드가 시작하는 박이면 null */
export function addChord(p, b, start, q) {
  if (!emptyBeats(p, b).includes(start)) return null;
  const n = copy(p), bar = n.bars[b];
  const i = bar.findIndex(c => c.start < start && start < c.start + c.len);
  const prev = bar[i];
  const len = prev.start + prev.len - start;
  prev.len = start - prev.start;
  bar.splice(i + 1, 0, { q, start, len, short: false });
  reshort(bar);
  return n;
}

/** 바꿀 수 있는 박자표들 (지금 박자표 빼고) — 맨 위 머리 주석의 규칙 */
export function meterChoices(p) {
  const most = Math.max(...p.bars.map(b => b.length));
  return METERS.filter(m => m.id !== p.meter.id && (most <= 2 || m.pulses === p.meter.pulses));
}

/** 박자표 바꾸기. 박 수가 다르면 코드 2개 마디는 반으로(3박이면 길었던 쪽을 2박으로) */
export function changeMeter(p, id) {
  const m = meterChoices(p).find(x => x.id === id);
  if (!m) return null;
  const n = copy(p), P0 = p.meter.pulses, P = m.pulses;
  n.meter = { ...m };
  if (P !== P0) for (const bar of n.bars) {
    if (bar.length === 1) { bar[0].len = P; continue; }
    const first = P % 2 ? (bar[0].len * 2 >= P0 ? 2 : 1) : P / 2;
    bar[0].len = first; bar[1].start = first; bar[1].len = P - first;
  }
  return n;
}
