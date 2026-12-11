// ===== 청음 연습 — 코드 ①·②·③·④의 출제 설정: 저장 · 설정 화면 그리기 · 바꿀 때 처리 =====
// 2026-12-04 ear/chord1.js에서 나눔 (600줄이 넘어서 — 동작은 그대로). 화면 흐름은 chord1.js.
//   - S(코드 ①)·S2(지금 단계 ②·③의 설정)는 이 파일이 갖고, chord1.js·chord3.js는 읽고 고침(객체 안 값만 — 바꿔 끼우는 건 이 파일뿐)
//   - 코드 ②·③·④는 같은 설정 화면을 쓰지만 값은 따로 저장 (2026-12-04 — 함께 쓰면 ②에서 켠 텐션 · 분수코드가 ③을 처음 열 때도 켜져 있어서).
//     단계를 바꿀 때 useKeyedSettings가 S2를 그 단계의 것으로 바꿔 끼움. ④는 코드 모양 · 도수 · 기준 코드 · 맞힐 코드 개수 대신
//     한 마디 코드 수 · 조성 없이 연습하기 (2026-12-04, 4마디 고정)
//   - 지금 단계(②·③ 어느 쪽인지)와 조를 바꿨을 때의 처리(새 문제)는 chord1.js가 initChordSettings로 넘겨줌
import { reviewing } from "./review.js";
import { $, esc, toast, chipHTML } from "../common/dom.js";
import { t } from "../i18n/index.js";
import { Engine as E } from "../core/engine.js";
import { store } from "../common/storage.js";
import { GROUPS, DEFAULT_TYPES } from "./chords.js";
import { degsFor, CATS, DEFAULT_CATS } from "./diatonic.js";
import { KEY_ROOTS, sameRoot } from "./theory.js";
import { setKeypadMode } from "../naming/keypad.js";
import { canMake3, BPM_MIN, BPM_MAX, BPM_DEFAULT } from "./chord3.js";
import { bpmStepButton } from "./shared.js";

const STORE = "ear.chord1.v1";                 // 코드 ①의 출제 설정 (기기에 저장)
const STORE2 = "ear.chord2.v1";                // 코드 ②의 출제 설정 (기기에 저장)
// 코드 ③의 출제 설정 — v1이 아닌 이유: 예전에 단음 설정 저장(note-state.js saveS)이 코드 단계에서도 "ear.<단계>.v1"에 써서
// ear.chord3.v1에 단음 설정(조성 등)이 남아 있을 수 있음 (2026-12-04 고침)
const STORE3 = "ear.chord3.v2";
// 코드 ④의 출제 설정 (기기에 저장) — v2: 처음 BPM을 120으로 바꾸면서 (2026-12-04, 전에 저장된 80이 남지 않게)
const STORE4 = "ear.chord4.v2";
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

export let S = null;            // 코드 ① 출제 설정 { types, inv, tens: 텐션 허용, tenMax: 1 = 최대 1개 · 2 = 제한 없음, tenOmit: 텐션을 안 써도 정답, slash: 분수코드 허용 }
export let S2 = null;           // 지금 단계(코드 ② 또는 ③)의 출제 설정 — 둘 다 같은 모양 { root, minor, range: 화성 범위 0~5, cats: ["3","6","7","add9"] 중, degs: [1~7], inv, tonicEach: 문제마다 기준 코드 재생,
                         //   tens: 텐션 허용, tenMax: 1 = 최대 1개 · 2 = 제한 없음, tenOmit: 텐션을 안 써도 정답(처음 켜짐),
                         //   slash: 분수코드 허용(처음 꺼짐), slashRoot: 분수코드를 기본형으로 답해도 정답(처음 켜짐),
                         //   코드 ③만: c3count 맞힐 코드 개수 1 | 2, 코드 ③·④: c3bpm BPM(처음 80), c3metro 메트로놈(처음 꺼짐),
                         //   코드 ④만: c4split 한 마디 코드 수 "one" 1개 | "mid" 1~2개(처음) | "two" 2개, atonal 조성 없이 연습하기(처음 꺼짐) }
let S2only = null, S3 = null, S4 = null;   // 코드 ② · ③ · ④ 각각의 설정 (S2는 셋 중 하나를 가리킴)
let h = null;            // chord1.js가 넘겨주는 것 { three(), four(), prog(), keyed(), tonal(), keyChanged() }

/**
 * 처음 한 번: 저장된 설정을 읽고 설정 화면을 그림.
 * @param hooks  { three(): 코드 ③인지, four(): 코드 ④인지, prog(): ③·④(진행)인지, keyed(): 조가 있는 단계(②·③·④)인지,
 *                 tonal(): 조를 쓰는지(④ 조성 없이면 아님), keyChanged(): 조를 바꾼 뒤(저장·새 문제) }
 */
export function initChordSettings(hooks) {
  h = hooks;
  S = loadS();
  loadKeyed();
  S2 = S2only;
  buildSettings();
  renderSettings();
  buildSettings2();
  renderSettings2();
}

/** 기본값에 저장된 값을 덮음 — 기본값에 있는 키만 (예전에 섞여 들어간 다른 단계의 값은 버림) */
function withSaved(defaults, saved) {
  for (const k of Object.keys(defaults)) if (saved && saved[k] !== undefined) defaults[k] = saved[k];
  return defaults;
}
// 단계마다 처음 설정 (2026-12-11 — [기본값으로]·출제 설정 공유 링크가 같이 씀, ear/share.js).
// 코드 ② · ③ · ④는 같은 모양에 다른 것만 own으로: 화성 범위 처음 '모달'(5, 2026-12-04), 텐션 허용 · 분수코드 허용은 처음 꺼짐,
// ③은 자리바꿈 허용 켜짐, ④도 자리바꿈 허용 켜짐 · BPM 처음 120 (4마디 진행이라 조금 빠르게, 2026-12-04)
const KEYED_OWN = { chord2: {}, chord3: { inv: true }, chord4: { inv: true, c3bpm: 120 } };
const STORE_OF = { chord1: STORE, chord2: STORE2, chord3: STORE3, chord4: STORE4 };
/** 그 단계의 처음 설정 (새 객체) */
export function chordDefaults(lv) {
  if (lv === "chord1") return { types: DEFAULT_TYPES.slice(), inv: false, tens: false, tenMax: 1, tenOmit: true, slash: false };
  return { root: "C", minor: false, range: 5, cats: DEFAULT_CATS.slice(), degs: [1, 2, 3, 4, 5, 6, 7], inv: false, tonicEach: true, tens: false, tenMax: 1, tenOmit: true, slash: false, slashRoot: true,
    c3count: 1, c3bpm: BPM_DEFAULT, c3metro: false, c4split: "mid", atonal: false, ...KEYED_OWN[lv] };
}
/** 그 단계의 출제 설정을 기기에 저장하는 이름 */
export const chordStoreKey = lv => STORE_OF[lv];
/** 그 단계의 지금 출제 설정 (코드 ①은 S, ②·③·④는 S2 — 단계를 바꿀 때 S2가 그 단계 것으로 바뀌어 있음) */
export const chordSettingsOf = lv => (lv === "chord1" ? S : S2);
/**
 * 그 단계의 출제 설정을 p로 바꿈 (2026-12-11, [기본값으로]·공유 링크). 기기에 저장한 뒤 다시 읽어서 값 검사는 평소 읽기와 같게.
 * 다음 문제부터 — 다만 조(조성 없이 포함)가 바뀌면 조를 손으로 바꿨을 때처럼(h.keyChanged — 시작한 뒤라면 새 문제)
 */
export function applyChordSettings(lv, p) {
  const cur = chordSettingsOf(lv);
  store.setJSON(STORE_OF[lv], { ...cur, ...p });
  if (lv === "chord1") { S = loadS(); renderSettings(); return; }
  const keyMoved = p.root !== cur.root || p.minor !== cur.minor || !!p.atonal !== !!cur.atonal;
  loadKeyed(); useKeyedSettings(lv);
  if (keyMoved) h.keyChanged(); else renderSettings2();
  if (h.keyed()) setPad2();
}
function loadS() {
  const s = withSaved(chordDefaults("chord1"), store.getJSON(STORE));
  const known = new Set(GROUPS.flatMap(g => g.ids));
  s.types = s.types.filter(id => known.has(id));
  if (!s.types.length) s.types = DEFAULT_TYPES.slice();
  s.tenMax = s.tenMax === 2 ? 2 : 1;
  return s;
}
export const saveS = () => store.setJSON(STORE, S);
/** 코드 ② · ③ · ④ 설정 읽기 (처음 값은 chordDefaults) */
function loadS2(lv) {
  const s = withSaved(chordDefaults(lv), store.getJSON(STORE_OF[lv]));
  s.c3count = s.c3count === 2 ? 2 : 1;
  s.tenMax = s.tenMax === 2 ? 2 : 1;
  if (!["one", "mid", "two"].includes(s.c4split)) s.c4split = "mid";
  s.atonal = !!s.atonal;
  s.c3bpm = Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(+s.c3bpm) || BPM_DEFAULT));
  s.range = Math.min(5, Math.max(0, Math.round(+s.range) || 0));   // 읽을 수 없는 값이면 다이아토닉
  if (!KEY_ROOTS[s.minor ? "minor" : "major"].includes(s.root)) s.root = "C";
  s.cats = s.cats.filter(c => CATS.includes(c)); if (!s.cats.length) s.cats = DEFAULT_CATS.slice();
  s.degs = s.degs.filter(d => d >= 1 && d <= 7); if (s.degs.length < 2) s.degs = [1, 2, 3, 4, 5, 6, 7];
  if (s.range && !s.cats.includes("7")) s.range = 0;   // 세컨더리부터는 7화음이 꼭 있어야 함
  return s;
}
/** 코드 ② · ③ · ④ 설정을 기기에서 읽음 */
function loadKeyed() {
  S2only = loadS2("chord2");
  S3 = loadS2("chord3");
  S4 = loadS2("chord4");
}
/** 틀린 문제 다시 풀기가 끝나면 (ear/review.js — 조를 문제마다 바꿔 두었음) 저장된 설정으로 되돌림 */
export function reloadKeyed() {
  const lv = S2 === S4 ? "chord4" : S2 === S3 ? "chord3" : "chord2";
  loadKeyed(); useKeyedSettings(lv); renderSettings2();
}
// 다시 풀기 중에는 저장하지 않음 — 조가 그 문제의 것으로 바뀌어 있음 (2026-12-06)
export const saveS2 = () => { if (!reviewing()) store.setJSON(S2 === S4 ? STORE4 : S2 === S3 ? STORE3 : STORE2, S2); };
/** 단계를 바꿀 때: S2를 그 단계(코드 ③이면 ③, ④면 ④, 아니면 ②)의 설정으로 */
export function useKeyedSettings(lv) { S2 = lv === "chord4" ? S4 : lv === "chord3" ? S3 : S2only; }
export const key2 = () => ({ root: S2.root, minor: S2.minor });
export const keyLabel2 = () => `${S2.root} ${S2.minor ? "minor" : "Major"}`;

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

/** 코드 ②·③의 출제 설정 화면 (값은 지금 단계의 S2): 조성 · 코드 모양 [3화음 · 6화음 · 7화음 · add9] · 도수 칩 I~VII(♯·♭ 없이 — 2026-11-28) · 자리바꿈 · 기준 코드 */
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
    // 코드 ③: 3화음이나 7화음이 하나는 있어야 진행을 만들 수 있음 (2026-12-04)
    if (h.three() && !box.checked && (c === "3" || c === "7") && !canMake3(S2.cats.filter(x => x !== c))) { box.checked = true; toast(t("earC3Need37")); return; }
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
  // 도수 [전체]: I~VII를 모두 켬 (2026-12-05). 도수는 두 개 이상이어야 해서 코드 ①의 [전체]처럼 모두 끄지는 않음 — 이미 다 켜져 있으면 그대로
  $("earC2DegsAll").onclick = () => {
    if (S2.degs.length === ROMAN.length) return;
    S2.degs = ROMAN.map((_, i) => i + 1);
    saveS2(); renderSettings2();
  };
  // 화성 범위: 세컨더리 이상은 7화음 칩이 있어야 함 — 없으면 그대로 두고 안내 + 7화음 칩에 테두리
  const setRange = v => {
    if (v && !h.four() && !S2.cats.includes("7")) { toast(t("earC2Need7")); flash7(); renderSettings2(); return; }
    S2.range = v; saveS2(); renderSettings2();
    if (h.keyed()) setPad2();
  };
  $("earC2Range").oninput = e => setRange(+e.target.value);
  [...$("earC2RangeLabels").children].forEach((el, i) => { el.onclick = () => setRange(i); });
  $("earC2Root").onchange = e => { S2.root = e.target.value; h.keyChanged(); };
  $("earC2Mode").onclick = () => { S2.minor = !S2.minor; S2.root = sameRoot(S2.root, S2.minor); h.keyChanged(); };
  $("earC2Inv").onchange = e => { S2.inv = e.target.checked; saveS2(); };
  $("earC2TonicEach").onchange = e => { S2.tonicEach = e.target.checked; saveS2(); };
  $("earC2Tens").onchange = e => { S2.tens = e.target.checked; saveS2(); renderSettings2(); if (h.keyed()) setPad2(); };
  $("earC2TenMax1").onchange = () => { S2.tenMax = 1; saveS2(); };
  $("earC2TenMax2").onchange = () => { S2.tenMax = 2; saveS2(); };
  $("earC2TenOmit").onchange = e => { S2.tenOmit = e.target.checked; saveS2(); };
  $("earC2SlashOpt").onchange = e => { S2.slash = e.target.checked; saveS2(); renderSettings2(); if (h.keyed()) setPad2(); };
  $("earC2SlashRoot").onchange = e => { S2.slashRoot = e.target.checked; saveS2(); };
  // 코드 ③만: 맞힐 코드 개수, ③·④: BPM(40~160, 단음 ③과 같은 모양) · 메트로놈 — 다음 문제부터 (BPM · 메트로놈은 다시 듣기부터)
  $("earC3Count1").onchange = () => { S2.c3count = 1; saveS2(); };
  $("earC3Count2").onchange = () => { S2.c3count = 2; saveS2(); };
  const setBpm = v => { S2.c3bpm = Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(+v) || BPM_DEFAULT)); saveS2(); renderSettings2(); };
  $("earC3Bpm").onchange = e => setBpm(e.target.value);
  bpmStepButton($("earC3BpmDown"), -1, () => S2.c3bpm, setBpm);   // 누르면 1씩, 꾹 누르면 10단위로 (단음 ③과 같음)
  bpmStepButton($("earC3BpmUp"), 1, () => S2.c3bpm, setBpm);
  $("earC3Metro").onchange = e => { S2.c3metro = e.target.checked; saveS2(); };
  // 코드 ④만: 한 마디 코드 수 — 다음 문제부터. 조성 없이 연습하기 — 조를 바꿨을 때처럼(시작한 뒤라면 새 문제)
  for (const [id, v] of [["One", "one"], ["Mid", "mid"], ["Two", "two"]]) $("earC4Split" + id).onchange = () => { S2.c4split = v; saveS2(); };
  $("earC4Atonal").onclick = () => { S2.atonal = !S2.atonal; h.keyChanged(); setPad2(); };
}
export function renderSettings2() {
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
  // 코드 ③: 도수 칩 · 문제마다 기준 코드 재생 대신 맞힐 코드 개수 · BPM · 메트로놈
  // 코드 ④: 코드 모양 · 도수 · 기준 코드 · 맞힐 코드 개수 대신 한 마디 코드 수 · 조성 없이 연습하기 (진행은 코드 초견 생성기가 만듦)
  const four = h.four(), at = four && S2.atonal;
  $("earC2CatsOpt").hidden = four;
  $("earC2DegsOpt").hidden = h.prog();
  $("earC2TonicEachRow").hidden = h.prog();
  $("earC3Opts").hidden = !h.prog();
  $("earC3CountOpt").hidden = four;
  $("earC4Opts").hidden = !four;
  $("earC4Atonal").hidden = !four;
  $("earC4Atonal").setAttribute("aria-pressed", String(at));
  // 조성 없이: 조성 · 화성 범위는 회색으로 끔 (값은 남겨 둠 — 끄면 그대로, 단음 ③과 같음)
  $("earC2Root").disabled = $("earC2Mode").disabled = $("earC2Range").disabled = at;
  $("earC2RangeLabels").classList.toggle("off", at);
  for (const [id, v] of [["One", "one"], ["Mid", "mid"], ["Two", "two"]]) $("earC4Split" + id).checked = S2.c4split === v;
  // 텐션 개수: ④는 코드 초견 생성기의 [최대 1개 · 최대 2개], ②·③은 [최대 1개 · 제한 없음]
  const tm2 = $("earC2TenMax2").nextElementSibling;
  tm2.dataset.i18n = four ? "max2" : "earCTenAll"; tm2.textContent = t(tm2.dataset.i18n);
  $("earC3Count1").checked = S2.c3count !== 2; $("earC3Count2").checked = S2.c3count === 2;
  $("earC3Bpm").value = S2.c3bpm;
  $("earC3Metro").checked = S2.c3metro;
  // 텐션이 붙을 7화음을 고르지 않았으면 안내 (코드 ①·랜덤 코드 연습과 같은 문구)
  $("earC2Warn").textContent = four ? "" : [h.three() ? (canMake3(S2.cats) ? "" : t("earC3Need37")) : warn2(), S2.tens && !S2.cats.includes("7") ? t("warnC") : ""].filter(Boolean).join(" ");
  if (h.keyed()) $("earKeyName").textContent = h.tonal() ? keyLabel2() : t("earNoKey");
}
/** 고른 모양으로 낼 수 있는 도수가 고른 칩 중 둘보다 적으면 안내 (6화음·add9만 골랐을 때 — 6화음은 장조 I·II·IV, 단조 I·III·IV·VI) */
export function warn2() {
  if (S2.range) return "";   // 7화음이 있어 모든 도수에서 나옴
  const can = degsFor(key2(), S2.cats);
  if (can.filter(d => S2.degs.includes(d)).length >= 2) return "";
  return t("earC2WarnCats", { list: can.map(d => ROMAN[d - 1]).join(" · ") });
}
/** 코드 ②·③·④ 키패드: 화성 범위를 넓히면 Sub · /, 텐션 허용이면 11 · 13, 코드 ③·④면 Related. ④ 조성 없이는 코드 이름 키패드(도수 없이) */
export const setPad2 = () => setKeypadMode(!h.tonal() ? "name" : S2.range ? "romanExt" : "roman", { tens: S2.tens, slash: S2.slash, related: h.prog() && h.tonal() });
/** 7화음 칩에 잠깐 테두리 (화성 범위를 넓히려는데 7화음이 없을 때) */
function flash7() {
  const chip = $("earC2Cats").querySelector('[data-c2cat="7"]').closest(".chip");
  chip.classList.add("flash");
  chip.scrollIntoView({ block: "nearest", behavior: "smooth" });
  setTimeout(() => chip.classList.remove("flash"), 1600);
}
