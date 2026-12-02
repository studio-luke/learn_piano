// ===== 청음 연습 — 코드 ① 코드 종류 · 코드 ② 조 안의 코드: 화면 (pages/ear.js가 단계를 고를 때 켜고 끔) =====
// 두 단계가 같은 패널(#panelChord — 큰보표·입력칸·키패드·건반)을 씀. 다른 점은 level("chord1" | "chord2")로 나눔.
// 코드 ① 흐름 (2026-11-25, chordoven-spec.md "청음 연습" 코드 ①):
//   [▶ 시작] → 코드(베이스 + 위 화음)를 한 번에 "짠" — 미리 들려주는 기준 소리 없음
//   근음 글자는 문제에 보여 주고, 그 뒤에 코드 종류만 입력(코드 추론하기의 입력칸·키패드, 근음 글자 키 없음) → [제출]·Enter
//   틀리면: 다시 쓸 수 있고 [▶ 펼쳐 듣기](아래부터 한 음씩)·[▶ 내 답 듣기](쓴 코드를 같은 베이스로) 버튼이 나옴.
//   틀릴 때마다 내 답을 바로 한 번 들려줌 (2026-12-03, 코드 ①·②)
//   맞히거나 [정답 확인]: 코드 이름·건반의 구성음(베이스 제외)·큰보표. 틀린 답이 있었으면 [▶ 정답 듣기]·[▶ 내 답 듣기]로 비교
//   큰 ▶·Space는 언제든 문제 다시 듣기. 건반은 눌러서 소리만 (답은 키패드)
// 코드 ② 흐름 (2026-11-28, 출제·채점은 ear/diatonic.js):
//   [▶ 시작]·조 바꿈 → 스케일(두 옥타브 유니즌) → 다이아토닉 세븐코드 상행(I~VII~I, 0.5초씩) → 1-6-2-5-1(보이스리딩) → 문제.
//   다음 문제부터는 "문제마다 기준 코드 재생"이 켜져 있으면 으뜸화음(IM7·Im7) → 문제. 이 기준 소리 동안은 입력을 잠그고 [생략하기]
//   ([생략하기]는 지금 울리는 묶음만 건너뜀 — 스케일 중이면 다이아토닉 세븐코드부터, 2026-11-29)
//   도수(IIm7) 또는 코드 이름(Dm7)으로 답, 정답 표시 "Dm7 (IIm7)". 키패드에 Ⅰ Ⅴ, 큰보표에 조표
//   [▶ IM7](단조 [▶ Im7])은 늘, 한 번 틀리면 [▶ 스케일]·[▶ 1-6-2-5], 두 번 틀리면 [▶ 1-6-2-5]가 [▶ 다이아토닉]으로 바뀜
//   화성 범위(2026-11-29, ear/nondiatonic.js): 세컨더리부터는 7화음 칩이 꼭 있어야 하고 add9은 흐리게. 목적 코드가 있는 문제는
//   [▶ 1-6-2-5] 자리에 [▶ 해결 듣기](문제 → 목적 코드)
// 오답 안내 세분화 (2026-11-28): 코드 ①은 3·6·7화음·텐션이 다를 때, 코드 ②는 근음(맞음·더 높음/낮음)·다이아토닉 여부도
// 출제·채점은 ear/chords.js(배치)·ear/diatonic.js(코드 ②), 큰보표는 ear/grand.js, 건반은 ear/chord-keys.js
import { $, esc, toast, chipHTML, chordHTML } from "../common/dom.js";
import { t } from "../i18n/index.js";
import { Engine as E } from "../core/engine.js";
import { store } from "../common/storage.js";
import * as Ins from "./instruments.js";
import { makeChord, makeChordOf, makeSlashOf, judgeChord, voiceLike, chordName, rootText, GROUPS, DEFAULT_TYPES } from "./chords.js";
import { judgeDiatonic, readAnswer, degsFor, shapeDiff, scalePairs, ascendingChords, cadenceChords, altPlayTens, CATS, DEFAULT_CATS } from "./diatonic.js";
import { pickInRange, rangeItems, resolveVoicing, allowedTens, withTens, inversionOf, hybridItems } from "./nondiatonic.js";
import { KEY_ROOTS, signature, otherKey, sameRoot } from "./theory.js";
import { drawGrand } from "./grand.js";
import { makeChordKeys } from "./chord-keys.js";
import { initKeypad, setKeypadMode, answerText, clearAnswer, setPadEnabled, type, backspace, deleteForward, moveCaret, extendCaret, caretTo, caretAtEnd, selectAll, undo, redo } from "../naming/keypad.js";
import { menuOpen } from "../naming/answer-menu.js";

const STORE = "ear.chord1.v1";                 // 코드 ①의 출제 설정 (기기에 저장)
const STORE2 = "ear.chord2.v1";                // 코드 ②의 출제 설정 (기기에 저장)
const DUR = 2.2, VEL = 0.42, BASS_VEL = 0.5;   // 코드 한 번 "짠"의 길이(초)·세기
const ARP_STEP = 0.32;                         // 펼쳐 듣기: 음 사이 간격(초)
// 코드 ② 기준 소리의 박자(초): 스케일 음 간격(단음과 같음) · 다이아토닉 상행 코드 간격(2026-11-28 0.5초) ·
// 1-6-2-5-1 코드 간격 · 묶음 사이 쉼 · 문제마다 으뜸화음 길이
const SCALE_STEP = 0.42, ASC_STEP = 0.5, CAD_STEP = 0.9, PART_GAP = 0.45, TONIC_DUR = 1.2;
const RES_STEP = 1.1, RES_LAST = 1.8;   // 해결 듣기: 문제 코드 길이 · 목적 코드 길이(초)
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

let ctx = null;          // pages/ear.js가 넘겨주는 것 { inst(), authOpen(), cardTopIntoView(), revealNextButton(), setInstLocked() }
let level = null;        // 지금 단계 "chord1" | "chord2" | null(다른 단계 — 단축키·MIDI 소리 끔)
let S = null;            // 코드 ① 출제 설정 { types, inv, tens: 텐션 허용, tenMax: 1 = 최대 1개 · 2 = 제한 없음, tenOmit: 텐션을 안 써도 정답, slash: 분수코드 허용 }
let S2 = null;           // 코드 ② 출제 설정 { root, minor, range: 화성 범위 0~5, cats: ["3","6","7","add9"] 중, degs: [1~7], inv, tonicEach: 문제마다 기준 코드 재생,
                         //   tens: 텐션 허용, tenMax: 1 = 최대 1개 · 2 = 제한 없음, tenOmit: 텐션을 안 써도 정답(처음 켜짐),
                         //   slash: 분수코드 허용(처음 꺼짐), slashRoot: 분수코드를 기본형으로 답해도 정답(처음 켜짐) }
const SLASH_RATE = 0.25, SLASH_INV_SHARE = 0.9;   // 코드 ②의 분수코드 비율 · 그 안의 전위형 몫 (코드 ①과 같음)
let keys = null;         // 건반
// 문제 상태: q 문제(배치까지), item 코드 ②의 표 항목(도수·이름), phase "idle"(시작 전) | "ask"(푸는 중) | "done"(맞힘·정답 확인),
// wrong 틀린 답 { chord }(마지막 것), tries 틀린 횟수(코드 ② 버튼), solved 맞혔는지, intro 기준 소리(필수 재생) 중 — 입력 잠금, introKey 그때의 안내 문구
// introParts 남은 기준 소리 묶음 [[만드는 함수, 안내 키]] — [생략하기]는 지금 묶음(맨 앞)만 건너뜀 (2026-11-29)
const C = { q: null, item: null, phase: "idle", wrong: null, tries: 0, solved: false, intro: false, introKey: "", introParts: [] };
const active = () => level !== null;
const two = () => level === "chord2";

// ---------- 출제 설정 ----------
function loadS() {
  const s = Object.assign({ types: DEFAULT_TYPES.slice(), inv: false, tens: false, tenMax: 1, tenOmit: true, slash: false }, store.getJSON(STORE) || {});
  const known = new Set(GROUPS.flatMap(g => g.ids));
  s.types = s.types.filter(id => known.has(id));
  if (!s.types.length) s.types = DEFAULT_TYPES.slice();
  return s;
}
const saveS = () => store.setJSON(STORE, S);
function loadS2() {
  const s = Object.assign({ root: "C", minor: false, range: 0, cats: DEFAULT_CATS.slice(), degs: [1, 2, 3, 4, 5, 6, 7], inv: false, tonicEach: true, tens: false, tenMax: 1, tenOmit: true, slash: false, slashRoot: true }, store.getJSON(STORE2) || {});
  s.range = Math.min(5, Math.max(0, Math.round(+s.range) || 0));
  if (!KEY_ROOTS[s.minor ? "minor" : "major"].includes(s.root)) s.root = "C";
  s.cats = s.cats.filter(c => CATS.includes(c)); if (!s.cats.length) s.cats = DEFAULT_CATS.slice();
  s.degs = s.degs.filter(d => d >= 1 && d <= 7); if (s.degs.length < 2) s.degs = [1, 2, 3, 4, 5, 6, 7];
  if (s.range && !s.cats.includes("7")) s.range = 0;   // 세컨더리부터는 7화음이 꼭 있어야 함
  return s;
}
const saveS2 = () => store.setJSON(STORE2, S2);
const key2 = () => ({ root: S2.root, minor: S2.minor });
const keyLabel2 = () => `${S2.root} ${S2.minor ? "minor" : "Major"}`;

/** 코드 ①의 코드 종류 칩 (묶음마다 제목 + [전체] + 칩 — 코드 추론하기와 같은 모양) — 한 번 그림 */
function buildSettings() {
  $("earCTypes").innerHTML = GROUPS.map(g => `<div class="group"><div class="group-head"><h3 data-i18n="${g.key}">${esc(t(g.key))}</h3>`
    + `<button class="linkbtn" type="button" data-cgroup="${g.key}" data-i18n="groupAll">${esc(t("groupAll"))}</button></div><div class="chips">`
    + g.ids.map(id => `<label class="chip"><input type="checkbox" data-ctype="${id}"><span>${chipHTML(E.BY_ID[id].name)}</span></label>`).join("")
    + `</div></div>`).join("");
  $("earCTypes").addEventListener("change", e => {
    const box = e.target.closest("[data-ctype]"); if (!box) return;
    const id = box.dataset.ctype;
    if (!box.checked && S.types.length === 1) { box.checked = true; toast(t("earCNeedType")); return; }   // 하나는 남김
    S.types = box.checked ? [...new Set([...S.types, id])] : S.types.filter(x => x !== id);
    saveS();   // 다음 문제부터
    renderSettings();   // 텐션 안내 다시
  });
  // 묶음의 [전체]: 모두 켜져 있으면 모두 끄고, 아니면 모두 켬 (코드 추론하기와 같음). 끄면 하나도 안 남을 때는 그대로 + 알림
  $("earCTypes").addEventListener("click", e => {
    const b = e.target.closest("[data-cgroup]"); if (!b) return;
    const ids = GROUPS.find(g => g.key === b.dataset.cgroup).ids;
    const allOn = ids.every(id => S.types.includes(id));
    const next = allOn ? S.types.filter(id => !ids.includes(id)) : [...new Set([...S.types, ...ids])];
    if (!next.length) { toast(t("earCNeedType")); return; }
    S.types = next;
    saveS();
    renderSettings();
  });
  $("earCInv").onchange = e => { S.inv = e.target.checked; saveS(); };
  $("earCTens").onchange = e => { S.tens = e.target.checked; saveS(); renderSettings(); };
  $("earCTenMax1").onchange = () => { S.tenMax = 1; saveS(); };
  $("earCTenMax2").onchange = () => { S.tenMax = 2; saveS(); };
  $("earCTenOmit").onchange = e => { S.tenOmit = e.target.checked; saveS(); };
  $("earCSlashOpt").onchange = e => { S.slash = e.target.checked; saveS(); };
}
function renderSettings() {
  $("earCTypes").querySelectorAll("[data-ctype]").forEach(b => { b.checked = S.types.includes(b.dataset.ctype); });
  $("earCInv").checked = S.inv;
  $("earCTens").checked = S.tens; $("earCTenBox").hidden = !S.tens;
  $("earCTenMax1").checked = S.tenMax !== 2; $("earCTenMax2").checked = S.tenMax === 2;
  $("earCTenOmit").checked = S.tenOmit;
  $("earCSlashOpt").checked = !!S.slash;
  // 텐션이 붙을 수 있는 7화음(dim7·augM7 빼고)이 하나도 없으면 안내 (랜덤 코드 연습과 같은 문구)
  $("earCWarn").textContent = S.tens && !S.types.some(id => E.BY_ID[id].ten?.length) ? t("warnC") : "";
}

/** 코드 ②의 출제 설정: 조성 · 코드 모양 [3화음 · 6화음 · 7화음 · add9] · 도수 칩 I~VII(♯·♭ 없이 — 2026-11-28) · 자리바꿈 · 기준 코드 */
const CAT_KEY = { "3": "earCTriads", "6": "earCSixths", "7": "earCSevenths", add9: "earC2Add9" };
function buildSettings2() {
  $("earC2Cats").innerHTML = CATS.map(c => `<label class="chip"><input type="checkbox" data-c2cat="${c}"><span data-i18n="${CAT_KEY[c]}">${esc(t(CAT_KEY[c]))}</span></label>`).join("");
  $("earC2Degs").innerHTML = ROMAN.map((r, i) => `<label class="chip"><input type="checkbox" data-c2deg="${i + 1}"><span class="roman">${r}</span></label>`).join("");
  $("earC2Cats").addEventListener("change", e => {
    const box = e.target.closest("[data-c2cat]"); if (!box) return;
    const c = box.dataset.c2cat;
    // 화성 범위가 세컨더리 이상: add9은 바뀌지 않고 안내(고른 상태는 기억), 7화음은 끌 수 없음 (2026-11-29)
    if (S2.range && c === "add9") { box.checked = S2.cats.includes(c); toast(t("earC2Add9Only")); return; }
    if (S2.range && c === "7" && !box.checked) { box.checked = true; toast(t("earC2Keep7")); return; }
    if (!box.checked && S2.cats.length === 1) { box.checked = true; toast(t("earC2NeedCat")); return; }
    S2.cats = box.checked ? CATS.filter(x => x === c || S2.cats.includes(x)) : S2.cats.filter(x => x !== c);
    saveS2(); renderSettings2();   // 다음 문제부터
  });
  // 도수는 두 개 이상 (2026-11-28) — 두 개 남았을 때 끄면 그대로 + 알림
  $("earC2Degs").addEventListener("change", e => {
    const box = e.target.closest("[data-c2deg]"); if (!box) return;
    const d = +box.dataset.c2deg;
    if (!box.checked && S2.degs.length <= 2) { box.checked = true; toast(t("earC2NeedDeg")); return; }
    S2.degs = box.checked ? [...new Set([...S2.degs, d])].sort((a, b) => a - b) : S2.degs.filter(x => x !== d);
    saveS2(); renderSettings2();
  });
  // 화성 범위: 세컨더리 이상은 7화음 칩이 있어야 함 — 없으면 그대로 두고 안내 + 7화음 칩에 테두리
  const setRange = v => {
    if (v && !S2.cats.includes("7")) { toast(t("earC2Need7")); flash7(); renderSettings2(); return; }
    S2.range = v; saveS2(); renderSettings2();
    if (two()) setPad2();
  };
  $("earC2Range").oninput = e => setRange(+e.target.value);
  [...$("earC2RangeLabels").children].forEach((el, i) => { el.onclick = () => setRange(i); });
  $("earC2Root").onchange = e => { S2.root = e.target.value; keyChanged2(); };
  $("earC2Mode").onclick = () => { S2.minor = !S2.minor; S2.root = sameRoot(S2.root, S2.minor); keyChanged2(); };
  $("earC2Inv").onchange = e => { S2.inv = e.target.checked; saveS2(); };
  $("earC2TonicEach").onchange = e => { S2.tonicEach = e.target.checked; saveS2(); };
  $("earC2Tens").onchange = e => { S2.tens = e.target.checked; saveS2(); renderSettings2(); if (two()) setPad2(); };
  $("earC2TenMax1").onchange = () => { S2.tenMax = 1; saveS2(); };
  $("earC2TenMax2").onchange = () => { S2.tenMax = 2; saveS2(); };
  $("earC2TenOmit").onchange = e => { S2.tenOmit = e.target.checked; saveS2(); };
  $("earC2SlashOpt").onchange = e => { S2.slash = e.target.checked; saveS2(); renderSettings2(); if (two()) setPad2(); };
  $("earC2SlashRoot").onchange = e => { S2.slashRoot = e.target.checked; saveS2(); };
}
function renderSettings2() {
  $("earC2Root").innerHTML = KEY_ROOTS[S2.minor ? "minor" : "major"].map(r => `<option value="${r}"${r === S2.root ? " selected" : ""}>${r}</option>`).join("");
  $("earC2Mode").textContent = S2.minor ? "minor" : "Major";
  $("earC2Mode").setAttribute("aria-pressed", String(S2.minor));
  $("earC2Range").value = S2.range;
  $("earC2Range").style.setProperty("--p", `calc(10px + (100% - 20px) * ${S2.range / 5})`);   // 손잡이 가운데까지 채움
  [...$("earC2RangeLabels").children].forEach((el, i) => el.classList.toggle("on", i === S2.range));
  $("earC2Cats").querySelectorAll("[data-c2cat]").forEach(b => {
    b.checked = S2.cats.includes(b.dataset.c2cat);
    b.closest(".chip").classList.toggle("off", !!S2.range && b.dataset.c2cat === "add9");
    b.setAttribute("aria-disabled", String(!!S2.range && b.dataset.c2cat === "add9"));
  });
  $("earC2Degs").querySelectorAll("[data-c2deg]").forEach(b => { b.checked = S2.degs.includes(+b.dataset.c2deg); });
  $("earC2Inv").checked = S2.inv;
  $("earC2TonicEach").checked = S2.tonicEach;
  $("earC2Tens").checked = S2.tens; $("earC2TenBox").hidden = !S2.tens;
  $("earC2TenMax1").checked = S2.tenMax !== 2; $("earC2TenMax2").checked = S2.tenMax === 2;
  $("earC2TenOmit").checked = S2.tenOmit;
  $("earC2SlashOpt").checked = S2.slash; $("earC2SlashBox").hidden = !S2.slash;
  $("earC2SlashRoot").checked = S2.slashRoot;
  // 텐션이 붙을 7화음을 고르지 않았으면 안내 (코드 ①·랜덤 코드 연습과 같은 문구)
  $("earC2Warn").textContent = [warn2(), S2.tens && !S2.cats.includes("7") ? t("warnC") : ""].filter(Boolean).join(" ");
  if (two()) $("earKeyName").textContent = keyLabel2();
}
/** 고른 모양으로 낼 수 있는 도수가 고른 칩 중 둘보다 적으면 안내 (6화음·add9만 골랐을 때 — 6화음은 장조 I·II·IV, 단조 I·III·IV·VI) */
function warn2() {
  if (S2.range) return "";   // 7화음이 있어 모든 도수에서 나옴
  const can = degsFor(key2(), S2.cats);
  if (can.filter(d => S2.degs.includes(d)).length >= 2) return "";
  return t("earC2WarnCats", { list: can.map(d => ROMAN[d - 1]).join(" · ") });
}
/** 코드 ② 키패드: 화성 범위를 넓히면 Sub · /, 텐션 허용이면 11 · 13 */
const setPad2 = () => setKeypadMode(S2.range ? "romanExt" : "roman", { tens: S2.tens, slash: S2.slash });
/** 7화음 칩에 잠깐 테두리 (화성 범위를 넓히려는데 7화음이 없을 때) */
function flash7() {
  const chip = $("earC2Cats").querySelector('[data-c2cat="7"]').closest(".chip");
  chip.classList.add("flash");
  chip.scrollIntoView({ block: "nearest", behavior: "smooth" });
  setTimeout(() => chip.classList.remove("flash"), 1600);
}
/** 조를 바꿈 → 저장·화면, 시작한 뒤라면 기준 소리(스케일부터)를 다시 들려주고 새 문제 */
function keyChanged2() {
  saveS2(); renderSettings2();
  if (two() && C.phase !== "idle") newQuestion(true);
  else render();
}

// 읽을 수 없는 답의 안내 (judgeChord·readAnswer error → 문구 키) — 제출과 내 답 듣기가 같이 씀
const ERR_KEY = { root: "earCRootTyped", noParen: "errNoParen", unknown: "errUnknown", lowerRoot: "errLowerRoot",
  romanSlash: "earC2RomanSlash", romanAcc: "earC2RomanAcc", nameOnly: "earC2NameOnly" };

// ---------- 소리 ----------
// 이어서 울리는 소리(코드 ②의 기준 소리)는 끝나는 시각에 할 일을 setTimeout으로 — 새 소리를 내면 앞의 것을 취소(seq 번호)
let seq = 0, timers = [];
function stopSound() { seq++; timers.forEach(clearTimeout); timers = []; Ins.stopAll(); }
function play(notes, len = 0, onEnd = null) {
  stopSound();
  const my = seq;
  Ins.play(ctx.inst(), notes);
  if (onEnd) timers.push(setTimeout(() => { if (my === seq) onEnd(); }, len * 1000));
}
const chordAt = (bass, upper, at, dur) => [{ m: bass, at, dur, vel: BASS_VEL }, ...upper.map(m => ({ m, at, dur, vel: VEL }))];
const notesOf = (q, at = 0) => chordAt(q.bass.midi, q.upper.map(n => n.midi), at, DUR);
function playChord(bass, upper) { play(chordAt(bass, upper, 0, DUR)); }
const playQuestion = () => { if (C.q && !C.intro) play(notesOf(C.q)); };
/** 펼쳐 듣기: 베이스부터 위로 한 음씩, 마지막 음까지 이어서 울림 */
function playArp() {
  if (!C.q || C.intro) return;
  const ms = [C.q.bass.midi, ...C.q.upper.map(n => n.midi)];
  const total = ARP_STEP * (ms.length - 1) + DUR;
  play(ms.map((m, i) => ({ m, at: i * ARP_STEP, dur: total - i * ARP_STEP, vel: i ? VEL : BASS_VEL })));
}

// 코드 ②의 기준 소리 — 묶음마다 { notes, len(초) }, at부터
/** 스케일: 두 옥타브 떨어진 두 음을 함께 (악기가 낮은 음을 못 내면 아래 줄만 한 옥타브 위 — diatonic.js scalePairs) */
function scalePart(at) {
  const low = Ins.lowest(ctx.inst()) > 36 ? Ins.lowest(ctx.inst()) : 33;
  const pairs = scalePairs(key2(), low);
  const notes = pairs.flatMap(([a, b], i) => [{ m: a, at: at + i * SCALE_STEP, dur: 0.55, vel: 0.45 }, { m: b, at: at + i * SCALE_STEP, dur: 0.55, vel: 0.45 }]);
  return { notes, len: (pairs.length - 1) * SCALE_STEP + 0.55 };
}
/** 코드 여러 개를 step 간격으로 (마지막 코드는 last초) */
function chordsPart(list, at, step, last) {
  const notes = list.flatMap((c, i) => chordAt(c.bass, c.upper, at + i * step, i === list.length - 1 ? last : step + 0.05));
  return { notes, len: (list.length - 1) * step + last };
}
const ascPart = at => chordsPart(ascendingChords(key2()), at, ASC_STEP, 0.9);
const cadPart = at => chordsPart(cadenceChords(key2()), at, CAD_STEP, 1.6);
/** 으뜸화음 (1-6-2-5-1의 마지막 코드와 같은 자리) */
const tonicPart = at => { const c = cadenceChords(key2()).at(-1); return { notes: chordAt(c.bass, c.upper, at, TONIC_DUR), len: TONIC_DUR }; };
/** 해결 듣기: 문제 코드 → 목적 코드 (위 화음은 가까운 자리로 — nondiatonic.js resolveVoicing) */
function playResolve() {
  if (!C.q || C.intro || !C.item?.target) return;
  const to = resolveVoicing(C.q, C.item.target);
  play([...chordAt(C.q.bass.midi, C.q.upper.map(n => n.midi), 0, RES_STEP + 0.05), ...chordAt(to.bass, to.upper, RES_STEP, RES_LAST)], RES_STEP + RES_LAST);
}
/** 버튼으로 듣는 기준 소리 — 잠그지 않음 (단음과 같음) */
function playPart(make) { if (C.intro) return; const p = make(0); play(p.notes, p.len); }

/**
 * 내 답 듣기: 지금 입력칸의 글자를 읽어 들려줌 — 제출하지 않고 고친 글자도 바로 (2026-11-25: 한 번 틀리면 이미 오답이라
 * 그 뒤로 쉬워져도 괜찮음). 읽을 수 없는 글자면 2초 알림만
 */
function playMine() {
  if (!C.q || !C.wrong || C.intro) return;
  const r = two() ? readAnswer(answerText(), key2()) : judgeChord(answerText(), C.q, { tenOmit: S.tens && S.tenOmit });
  if (r.error) { toast(t(ERR_KEY[r.error]), 2000); return; }
  // 7alt는 문제의 텐션에 맞춰 바꾼 alt 텐션으로 들려줌 (diatonic.js altPlayTens, 2026-12-02)
  const chord = r.chord.alt ? { ...r.chord, alt: false, tens: altPlayTens(C.q.tens) } : r.chord;
  const v = voiceLike(chord, two() ? movedTo(C.q, chord.root) : C.q);
  if (two()) v.bass = bassNear(C.q.bass.midi, chord.bass || chord.root);   // 베이스는 내 답의 베이스(분수코드면 슬래시 뒤 음)
  playChord(v.bass, v.upper);
}
/** 문제 베이스에서 가장 가까운(반음 6개까지) 그 음 — 고른 악기가 못 내면 한 옥타브 위 */
function bassNear(from, note) {
  let d = (((E.pcOf(note.l, note.a) - from) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  return from + d < Ins.lowest(ctx.inst()) ? from + d + 12 : from + d;
}
/**
 * 코드 ②의 내 답 듣기: 근음도 직접 쓰므로, 문제 배치를 통째로 내 답의 근음까지 옮긴 뒤(가까운 쪽 — 반음 6개까지) 그 위에서 바꿔 끼움.
 * 베이스가 내 답의 근음이 되고 위 화음 모양은 그대로 (2026-11-29 — 전에는 문제의 베이스를 그대로 울렸음).
 * 고른 악기가 못 내는 낮은 베이스면 한 옥타브 위로
 */
function movedTo(q, root) {
  let d = (((E.pcOf(root.l, root.a) - q.rootPc) % 12) + 12) % 12;
  if (d > 6) d -= 12;
  const bass = q.bass.midi + d < Ins.lowest(ctx.inst()) ? 12 : 0;
  return { ...q, bass: { ...q.bass, midi: q.bass.midi + d + bass }, upper: q.upper.map(n => ({ ...n, midi: n.midi + d })) };
}

// ---------- 화면 ----------
/** 코드 이름 HTML: (add9)·m(add9)는 괄호 부분을 윗첨자로 (2026-11-28 — 출제 설정 칩과 같은 모양), 그 밖은 글자 그대로 */
const nameHTML = (name, type) => (type === "add9" || type === "madd9" ? chordHTML(name) : esc(name));
/** 코드 ②의 정답 글자 "C(add9) (I(add9))" — (add9)는 두 곳 모두 윗첨자 */
const labelHTML = q => (q.romanName ? `${nameHTML(q.name, q.type)} (${nameHTML(q.romanName, q.type)})` : nameHTML(q.name, q.type));   // 도수 이름이 없는 하이브리드(G/C)는 코드 이름만
function setFeedback(kind, html) {
  const fb = $("earCFeedback");
  fb.className = "feedback" + (kind ? " " + kind : "");
  fb.innerHTML = html;
}
function render() {
  const started = C.phase !== "idle", done = C.phase === "done", asking = C.phase === "ask" && !C.intro;
  $("btnCStart").hidden = started;
  $("btnCReplay").hidden = !started;
  $("btnCReplay").disabled = C.intro;
  $("earCRoot").textContent = !two() && C.q ? rootText(C.q.root) : "";
  $("earCSlash").textContent = !two() && C.q?.slash ? "/" + C.q.slash.name : "";
  // 틀린 뒤: 펼쳐 듣기·내 답 듣기. 끝난 뒤(틀린 답이 있었으면): 정답 듣기·내 답 듣기
  $("btnCArp").hidden = !started || (!C.wrong && !done);
  $("btnCMine").hidden = !C.wrong;
  // 코드 ②: [▶ IM7]은 늘, 한 번 틀리면 [▶ 스케일]·[▶ 1-6-2-5], 두 번 틀리면 [▶ 1-6-2-5] 자리가 [▶ 다이아토닉]으로 바뀜 (2026-11-28)
  $("btnC2Tonic").hidden = !two() || !started;
  $("btnC2Tonic").textContent = "▶ " + (S2.minor ? "Im7" : "IM7");
  $("btnC2Scale").hidden = !two() || !started || C.tries < 1;
  // 목적 코드가 있는 문제(세컨더리·SubV7·디미니시드)는 [▶ 1-6-2-5] 자리에 [▶ 해결 듣기]
  const res = !!C.item?.target;
  $("btnC2Cad").hidden = !two() || !started || C.tries !== 1 || res;
  $("btnC2Res").hidden = !two() || !started || C.tries !== 1 || !res;
  $("btnC2Dia").hidden = !two() || !started || C.tries < 2;
  for (const id of ["btnC2Tonic", "btnC2Scale", "btnC2Cad", "btnC2Res", "btnC2Dia", "btnCArp"]) $(id).disabled = C.intro;
  $("btnCSubmit").disabled = !asking;
  $("btnCReveal").disabled = !asking;
  $("btnCNext").disabled = !done;
  setPadEnabled(asking);
  // 안내 문구: 기준 소리 중에는 "… 재생 중이에요." + [생략하기]
  $("btnCSkip").hidden = !C.intro;
  // 필수 재생 중에는 건반(마우스·터치·MIDI)과 악기 고르기도 잠금 — 단음과 같음 (2026-11-28)
  $("earCKeyboard").classList.toggle("locked", C.intro);
  if (active()) ctx.setInstLocked(C.intro);   // 다른 단계에서는 그 단계가 정함 (언어를 바꿔 다시 그릴 때 단음 재생 중 잠금을 풀지 않게)
  $("earCHintText").textContent = C.intro ? t(C.introKey, { key: keyLabel2() })
    : two() ? (!started ? t("earC2Intro") : done ? "" : t("earC2Ask"))
    // 메이저 3화음이 나올 수 있으면 "그대로 [제출]" 안내도 (빈칸 = 메이저 3화음)
    : !started ? t("earC1Intro") : done ? "" : t(S.types.includes("maj") ? "earC1AskMaj" : "earC1Ask");
  $("panelChord").classList.toggle("c2", two());
  $("answer").setAttribute("aria-label", t(two() ? "earC2AnswerAria" : "earCAnswerAria"));
  if (two()) $("earKeyName").textContent = keyLabel2();
  // 정답 표시: 끝난 뒤에만 (큰보표·건반). 그전에는 빈 오선과 칠하지 않은 건반. 코드 ②는 조표도
  const cls = C.solved ? "good" : "";
  drawGrand($("earCStaff"), done ? C.q.upper : [], done ? C.q.bass : null, cls, two() ? signature(key2()) : null);
  keys.draw(done ? C.q.upper : [], C.solved ? "good" : "sel");
}

/**
 * 새 문제.
 * @param intro  코드 ②: 기준 소리를 처음부터(스케일 → 다이아토닉 상행 → 1-6-2-5-1) — 시작·조 바꿈
 */
function newQuestion(intro = false) {
  let q, item = null;
  if (two()) {
    item = pickInRange(key2(), S2, C.item);
    if (!item) { toast(warn2() || t("earC2NeedDeg")); return false; }
    // 분수코드 (2026-12-02): 전위형 90 : 하이브리드 10 — 맞는 것이 없거나 배치를 못 찾으면 기본형 그대로. 분수코드에는 텐션을 붙이지 않음
    const low = Ins.lowest(ctx.inst());
    if (S2.slash && Math.random() < SLASH_RATE) {
      const hyb = hybridItems(key2(), S2.range).filter(h => S2.degs.includes(h.deg));
      const sl = Math.random() < SLASH_INV_SHARE || !hyb.length ? inversionOf(item, key2()) : hyb[Math.floor(Math.random() * hyb.length)];
      q = sl && makeSlashOf({ inv: S2.inv, bassLow: low }, sl.type, sl.root, sl.slash.bass, sl.slash.deg, sl.slash.hybrid);
      if (q) item = sl;
    }
    if (!q) {
      // 텐션: 허용을 켜면 그 코드에 붙을 수 있는 것 중에서(SubV7의 ♯11은 늘) — 답도 그 텐션까지. 꺼져 있으면 SubV7의 ♯11만 소리에(답은 없어도 됨)
      const tens = S2.tens ? { tens: true, tenMax: S2.tenMax, allowTens: allowedTens(item, key2()), mustTens: item.tens } : { fixTens: item.tens };
      q = makeChordOf({ inv: S2.inv, bassLow: low, ...tens }, item.type, item.root)
        || makeChordOf({ inv: S2.inv, bassLow: low, fixTens: item.tens }, item.type, item.root);   // 텐션 배치를 못 찾으면 텐션 없이
      if (S2.tens) item = withTens(item, q.tens);
    }
    q.name = item.name;
  } else q = makeChord({ ...S, bassLow: Ins.lowest(ctx.inst()) }, Math.random, C.q);   // 베이스는 고른 악기가 낼 수 있는 음까지
  Object.assign(C, { q, item, phase: "ask", wrong: null, tries: 0, solved: false, intro: false });
  clearAnswer();
  setFeedback("", "");
  if (two() && (intro || S2.tonicEach)) {
    // 기준 소리 → 문제 (그동안 잠금). 묶음마다 안내 문구를 바꿈: 스케일 → 다이아토닉 세븐코드 → 1-6-2-5-1 (2026-11-28), 다음 문제는 으뜸화음
    playIntro(intro ? [[scalePart, "earPlayingScale"], [ascPart, "earC2PlayingAsc"], [cadPart, "earC2PlayingCad"]] : [[tonicPart, "earC2PlayingTonic"]]);
    return true;
  }
  render();
  playQuestion();
  return true;
}
/**
 * 기준 소리 묶음들을 이어서 → 문제 (그동안 잠금, 문제 소리가 시작되면 풀림).
 * 묶음이 바뀔 때마다 C.introParts에서 앞 묶음을 빼서, [생략하기]가 지금 묶음만 건너뛰게
 */
function playIntro(parts) {
  let at = 0;
  const notes = [], marks = [];
  parts.forEach(([make], i) => { marks.push(at); const p = make(at); notes.push(...p.notes); at += p.len + (i < parts.length - 1 ? PART_GAP : 0); });
  at += parts.length > 1 ? 0.7 : 0.5;
  notes.push(...notesOf(C.q, at));
  Object.assign(C, { intro: true, introParts: parts.slice(), introKey: parts[0][1] });
  play(notes, at, () => { C.intro = false; render(); });
  const my = seq;
  marks.slice(1).forEach((t0, i) => timers.push(setTimeout(() => {
    if (my !== seq) return;
    C.introParts = parts.slice(i + 1); C.introKey = parts[i + 1][1]; render();
  }, t0 * 1000)));
  render();
}
/** [생략하기]: 지금 울리는 기준 소리 묶음만 건너뛰고 다음 묶음부터 (2026-11-29), 마지막 묶음이면 바로 문제 */
function skipIntro() {
  if (!C.intro) return;
  const rest = C.introParts.slice(1);
  if (rest.length) { playIntro(rest); return; }
  C.intro = false;
  render();
  playQuestion();
}

function submit() {
  if (C.phase !== "ask" || C.intro) return;
  const r = two() ? judgeDiatonic(answerText(), C.item, key2(), rangeItems(key2(), S2.range), { slashRoot: S2.slashRoot, tenOmit: S2.tens && S2.tenOmit, fullRange: S2.range === 5 }) : judgeChord(answerText(), C.q);
  if (r.error) {
    setFeedback("info", esc(t(ERR_KEY[r.error])));
    return;   // 시도로 치지 않음
  }
  if (r.correct) {
    C.phase = "done"; C.solved = true;
    setFeedback("ok", t("earRight", { name: two() ? labelHTML(C.item) : nameHTML(C.q.name, C.q.type) }));
    render();
    playQuestion();   // 맞히면 문제 소리를 한 번 더 (▶ 다시 듣기와 같은 소리, 2026-11-25)
    ctx.revealNextButton();
    return;
  }
  C.wrong = { chord: r.chord };
  C.tries++;
  if (two()) {
    // 코드 ②: 근음(맞음 + 무엇이 다른지 / 더 높음·낮음) · 다이아토닉이 아님 · 철자만 다름 — 이어 붙임
    setFeedback("no", r.msgs.map(m => t(m.key, Object.fromEntries(Object.entries(m.vars || {}).map(([k, v]) => [k, nameHTML(v, C.item.type)])))).join(" "));
  } else {
    // 코드 ①: 3·6·7화음이 다르거나 텐션만 다르면 덧붙임 (근음은 문제에 보여 주므로 근음 안내는 없음)
    const d = shapeDiff(r.chord, C.q);
    const more = d === "tension" ? t("earCTen") : d ? t("earCShape" + d) : "";
    setFeedback("no", t("earCWrong", { name: nameHTML(chordName(r.chord), r.chord.type) }) + (more ? " " + esc(more) : ""));
  }
  render();
  playMine();   // 틀릴 때마다 내 답을 바로 들려줌 — [내 답 듣기]와 같은 소리 (2026-12-03)
}

function reveal() {
  if (C.phase !== "ask" || C.intro) return;
  C.phase = "done";
  setFeedback("info", t("earReveal", { name: two() ? labelHTML(C.item) : nameHTML(C.q.name, C.q.type) }));
  render();
  playQuestion();   // 정답 확인도 문제 소리를 한 번 더
  ctx.revealNextButton();
}

function next() {
  if (C.phase !== "done") return;
  if (newQuestion()) ctx.cardTopIntoView();
}

// ---------- 단축키 (코드 추론하기와 같음 — 글자 키는 모두 입력) ----------
//   Enter 제출(끝난 문제면 다음 문제) · Space 문제 다시 듣기 · ←/→ 커서(→는 커서가 맨 끝이고 끝난 문제면 다음 문제) ·
//   Backspace/Delete 지우기 · Home/End · ⌘A·⌘Z·⌘⇧Z·Ctrl+Y · 그 밖의 글자는 입력칸으로
function onKey(e) {
  if (!active() || ctx.authOpen() || document.querySelector("dialog[open]") || menuOpen()) return;
  const el = e.target, tag = (el.tagName || "").toLowerCase();
  if (tag === "select" || tag === "textarea" || (tag === "input" && !/^(checkbox|radio)$/.test(el.type))) return;
  if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === "a" || e.key === "A")) { if (selectAll()) e.preventDefault(); return; }
  if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === "z" || e.key === "Z")) { if (e.shiftKey ? redo() : undo()) e.preventDefault(); return; }
  if (e.ctrlKey && !e.metaKey && !e.altKey && (e.key === "y" || e.key === "Y")) { if (redo()) e.preventDefault(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Enter") {
    e.preventDefault();
    if (C.phase === "idle") start(); else if (C.phase === "done") next(); else submit();
  } else if (e.code === "Space") {
    e.preventDefault();
    if (!e.repeat && C.phase !== "idle") playQuestion();
  } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    const d = e.key === "ArrowRight" ? 1 : -1;
    if (e.shiftKey) extendCaret(d);
    else if (d > 0 && caretAtEnd() && C.phase === "done") next();
    else moveCaret(d);
  } else if (e.key === "Backspace") { e.preventDefault(); backspace(); }
  else if (e.key === "Delete") { e.preventDefault(); deleteForward(); }
  else if (e.key === "Home" || e.key === "End") { e.preventDefault(); caretTo(e.key === "End"); }
  else if (e.key.length === 1 && e.key !== " ") { e.preventDefault(); type(e.key); }
}

function start() {
  if (newQuestion(true)) ctx.cardTopIntoView();
}

/**
 * 처음 한 번.
 * @param c  { inst(): 악기 id, authOpen(): 로그인 창이 열려 있는지, cardTopIntoView(), revealNextButton(), setInstLocked(on): 악기 고르기 잠금 }
 */
export function initChord1(c) {
  ctx = c;
  S = loadS();
  S2 = loadS2();
  buildSettings();
  renderSettings();
  buildSettings2();
  renderSettings2();
  initKeypad(() => {}, { noRoot: true });
  // 건반 연주: 코드 초견과 같이 앞 음을 끄지 않음 — 마우스는 누르는 동안, 터치는 한 번 (2026-11-25)
  keys = makeChordKeys($("earCKeyboard"), {
    down: m => { Ins.noteOn(ctx.inst(), m, 90); keys.hold(m, true); },
    up: m => { Ins.noteOff(m); keys.hold(m, false); },
    tap: m => { Ins.tap(ctx.inst(), m); keys.flash(m); },
  });
  $("btnCStart").onclick = start;
  $("btnCReplay").onclick = playQuestion;
  $("btnCArp").onclick = playArp;
  $("btnCSkip").onclick = skipIntro;
  $("btnC2Tonic").onclick = () => playPart(tonicPart);
  $("btnC2Scale").onclick = () => playPart(scalePart);
  $("btnC2Cad").onclick = () => playPart(cadPart);
  $("btnC2Res").onclick = playResolve;
  $("btnC2Dia").onclick = () => playPart(ascPart);
  $("btnCMine").addEventListener("pointerdown", e => e.preventDefault());   // 눌러도 입력칸의 커서·선택이 그대로 (⌫와 같음)
  $("btnCMine").onclick = playMine;
  $("btnCSubmit").onclick = submit;
  $("btnCReveal").onclick = reveal;
  $("btnCNext").onclick = next;
  document.addEventListener("keydown", onKey, true);
  // Space로 재생한 뒤 체크박스·버튼이 눌리지 않게 (코드 추론하기와 같음)
  document.addEventListener("keyup", e => {
    if (!active() || e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "select" || tag === "textarea" || (tag === "input" && !/^(checkbox|radio)$/.test(e.target.type))) return;
    e.preventDefault();
  }, true);
  render();
}

/** 코드 단계로 들어오거나 나갈 때 (lv = "chord1" | "chord2" | null) — 바뀌면 소리를 멈추고 시작 전으로 */
export function setChordLevel(lv) {
  if (lv === level) return;
  if (C.intro) ctx.setInstLocked(false);   // 기준 소리 중에 다른 단계로 가면 악기 잠금을 풂
  level = lv;
  stopSound();
  Object.assign(C, { q: null, item: null, phase: "idle", wrong: null, tries: 0, solved: false, intro: false });
  // 코드 ②는 근음 글자 + Ⅰ Ⅴ(화성 범위를 넓히면 Sub · /도), 코드 ①은 근음 글자 없음
  if (lv === "chord2") setPad2(); else if (lv) setKeypadMode("noRoot");
  clearAnswer();
  setFeedback("", "");
  render();
}

/** 코드 ② 단계의 [다른 조로 바꾸기] (맨 윗줄 — pages/ear.js가 넘겨줌) */
export function chord2OtherKey() {
  S2.root = otherKey(key2()).root;
  keyChanged2();
}

/** MIDI 건반 (pages/ear.js가 넘겨줌): 코드 초견과 같이 세기·떼기·서스테인 페달 — kind "on" | "off" | "pedal". 코드 단계에서는 소리만 */
export function chord1Midi(kind, m, vel) {
  if (!active()) return false;
  if (C.intro && kind !== "off") return true;   // 필수 재생 중에는 소리 없음 (떼기는 받아서 누르던 음을 끔)
  if (kind === "pedal") Ins.pedal(m);
  else if (kind === "on") { Ins.noteOn(ctx.inst(), m, vel); keys.hold(m, true); }
  else { Ins.noteOff(m); keys.hold(m, false); }
  return true;
}

/** 언어가 바뀌면 다시 그림 */
export function chord1Lang() {
  $("earCTypes").querySelectorAll("[data-i18n]").forEach(h => { h.textContent = t(h.dataset.i18n); });
  renderSettings2();
  render();
}
