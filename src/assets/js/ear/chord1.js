// ===== 청음 연습 — 코드 ① 코드 종류 · 코드 ② 조 안의 코드: 화면 (pages/ear.js가 단계를 고를 때 켜고 끔) =====
// 두 단계가 같은 패널(#panelChord — 큰보표·입력칸·키패드·건반)을 씀. 다른 점은 level("chord1" | "chord2")로 나눔.
// 코드 ① 흐름 (2026-11-25, chordoven-spec.md "청음 연습" 코드 ①):
//   [▶ 시작] → 코드(베이스 + 위 화음)를 한 번에 "짠" — 미리 들려주는 기준 소리 없음
//   근음 글자는 문제에 보여 주고, 그 뒤에 코드 종류만 입력(코드 추론하기의 입력칸·키패드, 근음 글자 키 없음) → [제출]·Enter
//   틀리면: 다시 쓸 수 있고 [▶ 펼쳐 듣기](아래부터 한 음씩)·[▶ 내 답 듣기](쓴 코드를 같은 베이스로) 버튼이 나옴.
//   틀릴 때마다 내 답을 바로 한 번 들려줌 (2026-12-03, 코드 ①·②)
//   맞히거나 [정답 확인]: 코드 이름·건반의 구성음(베이스 제외)·큰보표. 틀린 답이 있었으면 [▶ 정답 듣기]·[▶ 내 답 듣기]로 비교
//   큰 ▶·Space는 언제든 문제 다시 듣기(울리는 동안은 ■ — 누르면 멈춤). 건반은 눌러서 소리만 (답은 키패드)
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
// 출제 설정(S · S2 — 저장 · 설정 화면)은 ear/chord-settings.js (2026-12-04 나눔), 코드 ③의 진행 · 악보는 ear/chord3.js
import { $, esc, toast, chordHTML } from "../common/dom.js";
import { t } from "../i18n/index.js";
import { Engine as E } from "../core/engine.js";
import * as Ins from "./instruments.js";
import { makeChord, makeChordOf, makeSlashOf, judgeChord, voiceLike, chordName, rootText } from "./chords.js";
import { judgeDiatonic, readAnswer, shapeDiff, scalePairs, ascendingChords, cadenceChords, altPlayTens } from "./diatonic.js";
import { pickInRange, rangeItems, resolveVoicing, allowedTens, withTens, inversionOf, hybridItems } from "./nondiatonic.js";
import { signature, otherKey } from "./theory.js";
import { drawGrand } from "./grand.js";
import { makeChordKeys } from "./chord-keys.js";
import { initKeypad, setKeypadMode, answerText, clearAnswer, setPadEnabled, type, backspace, deleteForward, moveCaret, extendCaret, caretTo, caretAtEnd, selectAll, undo, redo } from "../naming/keypad.js";
import { menuOpen } from "../naming/answer-menu.js";
import { relatedIIs, readRelated, shownRoman } from "./blanks.js";   // 코드 ③의 빈칸엔 Related II도 (오답 안내 "범위에 없는 코드"를 따질 때)
import { initChord3, resetChord3, newQuestion3, playAll, follow, advance3, revealAll3, renderSheet3, blankCount, blankNames } from "./chord3.js";
import * as Rec from "./record.js";
import { initChordSettings, useKeyedSettings, S, S2, saveS2, key2, keyLabel2, renderSettings2, warn2, setPad2 } from "./chord-settings.js";   // 출제 설정 (2026-12-04 나눔)

const DUR = 2.2, VEL = 0.42, BASS_VEL = 0.5;   // 코드 한 번 "짠"의 길이(초)·세기
const ARP_STEP = 0.32;                         // 펼쳐 듣기: 음 사이 간격(초)
// 코드 ② 기준 소리의 박자(초): 스케일 음 간격(단음과 같음) · 다이아토닉 상행 코드 간격(2026-11-28 0.5초) ·
// 1-6-2-5-1 코드 간격 · 묶음 사이 쉼 · 문제마다 으뜸화음 길이
const SCALE_STEP = 0.42, ASC_STEP = 0.5, CAD_STEP = 0.9, PART_GAP = 0.45, TONIC_DUR = 1.2;
const RES_STEP = 1.1, RES_LAST = 1.8;   // 해결 듣기: 문제 코드 길이 · 목적 코드 길이(초)
let ctx = null;          // pages/ear.js가 넘겨주는 것 { inst(), authOpen(), cardTopIntoView(), revealNextButton(), setInstLocked() }
let level = null;        // 지금 단계 "chord1" | "chord2" | "chord3" | "chord4" | null(다른 단계 — 단축키·MIDI 소리 끔)
const SLASH_RATE = 0.25, SLASH_INV_SHARE = 0.9;   // 코드 ②의 분수코드 비율 · 그 안의 전위형 몫 (코드 ①과 같음)
let keys = null;         // 건반
// 문제 상태: q 문제(배치까지), item 코드 ②의 표 항목(도수·이름), phase "idle"(시작 전) | "ask"(푸는 중) | "done"(맞힘·정답 확인),
// wrong 틀린 답 { chord }(마지막 것), tries 틀린 횟수(코드 ② 버튼), solved 맞혔는지, intro 기준 소리(필수 재생) 중 — 입력 잠금, introKey 그때의 안내 문구
// introParts 남은 기준 소리 묶음 [[만드는 함수, 안내 키]] — [생략하기]는 지금 묶음(맨 앞)만 건너뜀 (2026-11-29)
const C = { q: null, item: null, phase: "idle", wrong: null, tries: 0, solved: false, intro: false, introKey: "", introParts: [] };
const active = () => level !== null;
const two = () => level === "chord2";
const three = () => level === "chord3";       // 코드 ③ 빈칸 맞히기 (2026-12-04, ear/chord3.js) — 코드 ②의 출제 설정·답 방식을 함께 씀
const four = () => level === "chord4";        // 코드 ④ 코드 진행 (2026-12-04, ear/prog4.js · chord3.js) — ③과 같은 흐름, 모든 칸이 빈칸
const prog = () => three() || four();         // 진행을 듣는 단계 (칸 악보 · BPM)
const keyed = () => two() || prog();          // 코드 ②의 답 방식(도수 · 코드 이름)을 쓰는 단계
const tonal = () => keyed() && !(four() && S2.atonal);   // 조가 있는지 — ④ "조성 없이"는 도수 답 · 조표 · 스케일 없음

/** 조를 바꿈 → 저장·화면, 시작한 뒤라면 기준 소리(스케일부터)를 다시 들려주고 새 문제 */
function keyChanged2() {
  saveS2(); renderSettings2();
  if (keyed() && C.phase !== "idle") newQuestion(true);
  else render();
}

// 읽을 수 없는 답의 안내 (judgeChord·readAnswer error → 문구 키) — 제출과 내 답 듣기가 같이 씀
const ERR_KEY = { root: "earCRootTyped", noParen: "errNoParen", unknown: "errUnknown", lowerRoot: "errLowerRoot",
  romanSlash: "earC2RomanSlash", romanAcc: "earC2RomanAcc", nameOnly: "earC2NameOnly", relatedType: "earC3RelatedType" };
/**
 * 지금 입력한 답 — 코드 ③에서 "Related IIm7"이면 빈칸의 근음 이름으로 바꾼 답(Gm7), 안내 · 오답이면 그 결과 (blanks.js readRelated)
 * @returns { text } · { error } · { notRelated: true }
 */
function answerNow() {
  const r = prog() && tonal() ? readRelated(answerText(), C.item, key2()) : null;
  return r || { text: answerText() };
}

// ---------- 소리 ----------
// 이어서 울리는 소리(코드 ②의 기준 소리)는 끝나는 시각에 할 일을 setTimeout으로 — 새 소리를 내면 앞의 것을 취소(seq 번호)
let seq = 0, timers = [];
function stopSound() { seq++; timers.forEach(clearTimeout); timers = []; Ins.stopAll(); setReplaying(false); }
/** 큰 ▶ ↔ ■: 문제 소리(코드 · ③④ 진행)가 울리는 동안 ■ — 누르면 멈춤, 다 울리면 ▶로 (2026-12-04, 단음 단계와 같은 모양) */
let replaying = false;
function setReplaying(on) {
  replaying = on;
  $("btnCReplay").classList.toggle("stop", on);
  $("btnCReplay").setAttribute("aria-label", t(on ? "earStop" : "earReplay"));
  $("btnCReplay").title = t(on ? "earStop" : "earReplay");
}
/** 문제 소리 내기 — 끝날 때(len초 뒤) ▶로 돌아옴. 다른 소리를 내거나 멈추면(stopSound) 바로 ▶ */
function playQ(notes, len) {
  play(notes, len, () => setReplaying(false));
  setReplaying(true);
}
function play(notes, len = 0, onEnd = null) {
  stopSound();
  const my = seq;
  Ins.play(ctx.inst(), notes);
  if (onEnd) timers.push(setTimeout(() => { if (my === seq) onEnd(); }, len * 1000));
}
const chordAt = (bass, upper, at, dur) => [{ m: bass, at, dur, vel: BASS_VEL }, ...upper.map(m => ({ m, at, dur, vel: VEL }))];
const notesOf = (q, at = 0) => chordAt(q.bass.midi, q.upper.map(n => n.midi), at, DUR);
function playChord(bass, upper) { play(chordAt(bass, upper, 0, DUR)); }
// 문제 소리: 코드 ③ · ④는 진행 전체
const playQuestion = () => { if (prog()) playAll(); else if (C.q && !C.intro) playQ(notesOf(C.q), DUR); };
/** 큰 ▶ · Space: 울리는 중(■)이면 멈추고, 아니면 문제 소리 */
const toggleQuestion = () => { if (replaying) stopSound(); else playQuestion(); };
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
  const a = answerNow();
  if (a.notRelated) return;   // Related II 자리가 아니라 들려줄 코드가 없음
  const r = a.error ? a : keyed() ? readAnswer(a.text, key2()) : judgeChord(a.text, C.q, opt1());
  if (r.error) { toast(t(ERR_KEY[r.error]), 2000); return; }
  // 7alt는 문제의 텐션에 맞춰 바꾼 alt 텐션으로 들려줌 (diatonic.js altPlayTens, 2026-12-02)
  const chord = r.chord.alt ? { ...r.chord, alt: false, tens: altPlayTens(C.q.tens) } : r.chord;
  const v = voiceLike(chord, keyed() ? movedTo(C.q, chord.root) : C.q);
  if (keyed()) v.bass = bassNear(C.q.bass.midi, chord.bass || chord.root);   // 베이스는 내 답의 베이스(분수코드면 슬래시 뒤 음)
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
// 정답 이름 "Dm7 (IIm7)". 도수 이름이 없는 하이브리드(G/C)는 코드 이름만. Related II 자리는 shownRoman — 다이아토닉이 아니면 "Gm7 (Related IIm7)"
const labelHTML = q => (q.romanName ? `${nameHTML(q.name, q.type)} (${nameHTML(shownRoman(q), q.type)})` : nameHTML(q.name, q.type));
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
  $("earCRoot").textContent = !keyed() && C.q ? rootText(C.q.root) : "";
  $("earCSlash").textContent = !keyed() && C.q?.slash ? "/" + C.q.slash.name : "";
  // 틀린 뒤: 펼쳐 듣기·내 답 듣기. 끝난 뒤(틀린 답이 있었으면): 정답 듣기·내 답 듣기
  $("btnCArp").hidden = !started || (!C.wrong && !done);
  $("btnCMine").hidden = !C.wrong;
  // 코드 ②: [▶ IM7]은 늘, 한 번 틀리면 [▶ 스케일]·[▶ 1-6-2-5], 두 번 틀리면 [▶ 1-6-2-5] 자리가 [▶ 다이아토닉]으로 바뀜 (2026-11-28)
  $("btnC2Tonic").hidden = !tonal() || !started;
  $("btnC2Tonic").textContent = "▶ " + (S2.minor ? "Im7" : "IM7");
  $("btnC2Scale").hidden = !tonal() || !started || C.tries < 1;
  // 목적 코드가 있는 문제(세컨더리·SubV7·디미니시드)는 [▶ 1-6-2-5] 자리에 [▶ 해결 듣기]
  const res = !!C.item?.target;
  $("btnC2Cad").hidden = !two() || !started || C.tries !== 1 || res;
  $("btnC2Res").hidden = !two() || !started || C.tries !== 1 || !res;
  $("btnC2Dia").hidden = !two() || !started || C.tries < 2;
  for (const id of ["btnC2Tonic", "btnC2Scale", "btnC2Cad", "btnC2Res", "btnC2Dia", "btnCArp"]) $(id).disabled = C.intro;
  $("btnCSubmit").disabled = !asking;
  $("btnCReveal").disabled = !asking;
  // 맞힐 칸이 여럿(코드 ③ 빈칸 2개 · ④): [정답(1개)](지금 칸만 → 다음 칸) · [전체 정답](남은 칸 모두) — 2026-12-04
  const many = split();
  $("panelChord").classList.toggle("split", many);
  $("btnCRevealOne").hidden = !many;
  $("btnCRevealOne").disabled = !asking;
  const revKey = many ? "revealAll" : "reveal";
  if ($("btnCReveal").dataset.i18n !== revKey) { $("btnCReveal").dataset.i18n = revKey; $("btnCReveal").textContent = t(revKey); }
  $("btnCNext").disabled = !done;
  setPadEnabled(asking);
  // 안내 문구: 기준 소리 중에는 "… 재생 중이에요." + [생략하기]
  $("btnCSkip").hidden = !C.intro;
  // 필수 재생 중에는 건반(마우스·터치·MIDI)과 악기 고르기도 잠금 — 단음과 같음 (2026-11-28)
  $("earCKeyboard").classList.toggle("locked", C.intro);
  if (active()) ctx.setInstLocked(C.intro);   // 다른 단계에서는 그 단계가 정함 (언어를 바꿔 다시 그릴 때 단음 재생 중 잠금을 풀지 않게)
  $("earCHintText").textContent = C.intro ? t(C.introKey, { key: keyLabel2() })
    // 문제를 푸는 동안(재생 중이 아닐 때)은 입력을 이끄는 짧은 질문 (2026-12-04): ①② "이 코드는 무엇일까요?", ③④ "다음에 올 코드를 입력해주세요."
    : four() ? (!started ? t(tonal() ? "earC4Intro" : "earC4IntroAtonal") : done ? "" : t("earAskChordNext"))
    : three() ? (!started ? t("earC3Intro") : done ? "" : t("earAskChordNext"))
    : two() ? (!started ? t("earC2Intro") : done ? "" : t("earAskChord"))
    // 메이저 3화음이 나올 수 있으면 "그대로 [제출]" 안내도 (빈칸 = 메이저 3화음)
    : !started ? t("earC1Intro") : done ? "" : t(S.types.includes("maj") ? "earAskChordMaj" : "earAskChord");
  $("panelChord").classList.toggle("c2", keyed());
  $("panelChord").classList.toggle("c3", prog());   // ④도 ③의 배치를 씀
  $("panelChord").classList.toggle("c4", four());
  $("answer").setAttribute("aria-label", t(keyed() ? "earC2AnswerAria" : "earCAnswerAria"));
  if (keyed()) $("earKeyName").textContent = tonal() ? keyLabel2() : t("earNoKey");
  if (keyed()) { $("earKeyNowLabel").hidden = !tonal(); $("earOtherKey").hidden = !tonal(); }   // 조성 없이: "조성 없음"만
  renderSheet3(prog(), done);
  // 정답 표시: 끝난 뒤에만 (큰보표·건반). 그전에는 빈 오선과 점 없는 건반. 코드 ②는 조표도
  const cls = C.solved ? "good" : "";
  drawGrand($("earCStaff"), done ? C.q.upper : [], done ? C.q.bass : null, cls, tonal() ? signature(key2()) : null);
  keys.draw(done ? C.q.upper : []);   // 정답 음에 초록 점 (고른 건반 색과 함께 보이게 — 2026-12-04)
}

/**
 * 새 문제.
 * @param intro  코드 ②: 기준 소리를 처음부터(스케일 → 다이아토닉 상행 → 1-6-2-5-1) — 시작·조 바꿈
 */
/**
 * 기록 시작 (2026-12-06, ear/record.js). ①② symbol = 코드 이름, quality = 코드 종류 id(통계의 코드 종류·베이스·텐션 표),
 * ③④ symbol = 조 + 빈칸 코드들("C:Dm7 G7", 조성 없이는 "-:…"), quality = 화성 범위 r0~r5 · 조성 없이 atonal
 */
function recBegin() {
  if (prog()) {
    const names = blankNames();
    Rec.begin(level, tonal() ? "r" + S2.range : "atonal", `${tonal() ? S2.root + (S2.minor ? "m" : "") : "-"}:${names.join(" ")}`, names.length);
  } else Rec.begin(level, C.q.alt ? "7alt" : C.q.type, C.q.name);
}

function newQuestion(intro = false) {
  clearKeys();   // 고른 건반은 문제마다 지움 (2026-12-04)
  if (prog()) {   // 코드 ③ · ④: 진행 (ear/chord3.js)
    // 입력칸 · 안내를 먼저 비움 (2026-12-04 — 예전엔 ③에서 비우지 않아 앞 문제의 답이 남았음)
    clearAnswer();
    setFeedback("", "");
    const ok = newQuestion3(intro);
    if (ok) recBegin();
    return ok;
  }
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
  recBegin();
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
  let progAt = null;   // 코드 ③④: 진행 묶음(필수 재생 — chord3.js progPart)의 { start, beat } — 울리는 칸에 밑줄
  parts.forEach(([make], i) => {
    marks.push(at);
    const p = make(at);
    notes.push(...p.notes);
    if (make.isProg) progAt = p;
    at += p.len + (i < parts.length - 1 ? PART_GAP : 0);
  });
  // 코드 ③④는 진행까지가 필수 재생이라 끝까지 잠금 (2026-12-04). ①②는 기준 소리 뒤에 문제 코드 — 문제 소리가 시작되면 풀림
  if (!progAt) {
    at += parts.length > 1 ? 0.7 : 0.5;
    notes.push(...notesOf(C.q, at));
  }
  Object.assign(C, { intro: true, introParts: parts.slice(), introKey: parts[0][1] });
  play(notes, at, () => { C.intro = false; render(); });
  if (progAt) follow(progAt.start, progAt.beat, 0);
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
  const wasProg = C.introParts[0]?.[0].isProg;
  C.intro = false;
  if (wasProg) { stopSound(); render(); return; }   // 코드 ③④ 진행을 건너뛰면 멈추고 입력을 풂 (다시 듣기는 큰 ▶)
  render();
  playQuestion();
}

/** 코드 ①의 채점 설정 (채점 · 내 답 듣기가 같이 씀) */
const opt1 = () => ({ tenOmit: S.tens && S.tenOmit });

function submit() {
  if (C.phase !== "ask" || C.intro) return;
  const a = answerNow();
  if (a.notRelated) {   // "Related IIm7"인데 다음 코드가 그 V7이 아님 → 오답 (내 답 듣기는 없음)
    C.wrong = { chord: null }; C.tries++;
    Rec.miss(answerText());   // 학생이 쓴 글자 그대로
    setFeedback("no", esc(t("earC3NotRelated")));
    render();
    return;
  }
  // 코드 ①: "텐션을 입력하지 않아도 정답 인정"을 채점에도 넘김 (2026-12-05 — 전에는 내 답 듣기에만 넘겨서 텐션을 빼면 오답이었음)
  const r = a.error ? a : keyed() ? judgeNow(a.text) : judgeChord(a.text, C.q, opt1());
  if (r.error) {
    setFeedback("info", esc(t(ERR_KEY[r.error])));
    return;   // 시도로 치지 않음
  }
  if (r.correct) {
    // 코드 ③: 다음 빈칸이 있으면 그리로 (입력칸을 비우고, 틀린 횟수는 빈칸마다 새로)
    const name = keyed() ? labelHTML(C.item) : nameHTML(C.q.name, C.q.type);
    const solvedQ = C.q;   // 코드 ③ · ④: advance3가 다음 빈칸으로 바꾸기 전에 맞힌 빈칸을 잡아 둠
    if (prog() && advance3()) {
      Rec.item();
      setFeedback("ok", t("earC3RightNext", { name }));
      Object.assign(C, { wrong: null, tries: 0 });
      clearAnswer();
      render();
      play(notesOf(solvedQ));   // 맞힌 빈칸 코드만 (2026-12-04)
      return;
    }
    C.phase = "done"; C.solved = true;
    Rec.finish();
    setFeedback("ok", t("earRight", { name }));
    render();
    play(notesOf(solvedQ));   // 맞히면 문제 소리를 한 번 더 (▶ 다시 듣기와 같은 소리, 2026-11-25 — 코드 ③은 맞힌 빈칸 코드만, 2026-12-04)
    ctx.revealNextButton();
    return;
  }
  C.wrong = { chord: r.chord };
  C.tries++;
  Rec.miss(answerText());   // 학생이 쓴 글자 그대로
  if (keyed()) {
    // 코드 ②·③: 근음(맞음 + 무엇이 다른지 / 더 높음·낮음) · 다이아토닉이 아님 · 철자만 다름 — 이어 붙임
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
  Rec.finish(true);
  // 코드 ③: 남은 빈칸을 모두 — "정답은 Dm7 (IIm7) · G7 (V7)". 코드 ④는 칸이 많아 짧게 "정답을 악보에 표시했어요." (2026-12-04)
  if (four()) { revealAll3(); setFeedback("info", t("earC4RevealedAll")); }
  else setFeedback("info", t("earReveal", { name: prog() ? revealAll3().map(labelHTML).join(" · ") : two() ? labelHTML(C.item) : nameHTML(C.q.name, C.q.type) }));
  render();
  if (prog()) playAll(false); else playQuestion();   // 정답 확인도 문제 소리를 한 번 더
  ctx.revealNextButton();
}
/** 맞힐 칸이 여럿인지 — ③은 지금 문제의 빈칸 수(시작 전이면 설정의 맞힐 코드 개수), ④는 늘 */
const split = () => four() || (prog() && (blankCount() || S2.c3count) > 1);
/** [정답(1개)]: 지금 칸만 보여 주고 다음 칸으로 (마지막 칸이면 문제 끝) — 그 코드만 들려줌 (2026-12-04, ③ 빈칸 2개 · ④) */
function revealOne() {
  if (C.phase !== "ask" || C.intro || !split()) return;
  const item = C.item, q = C.q;
  if (advance3("shown")) {
    Rec.item(true);
    setFeedback("info", t("earC4ShownNext", { name: labelHTML(item) }));
    Object.assign(C, { wrong: null, tries: 0 });
    clearAnswer();
  } else {
    C.phase = "done";
    Rec.finish(true);
    setFeedback("info", t("earReveal", { name: labelHTML(item) }));
    ctx.revealNextButton();
  }
  render();
  play(notesOf(q));
}

/**
 * 코드 ②·③·④ 채점 (diatonic.js judgeDiatonic). ③은 Related II도 범위 안의 코드로(오답 안내 "범위에 없는 코드"),
 * ④는 화성 범위와 생성기 난이도가 한 칸씩 맞지 않아서 "범위에 없는 코드" 안내를 하지 않음.
 * ④ 조성 없이: 도수로 답하면 "코드 이름으로 답해 주세요."(시도로 안 침), 근음은 같은 음이면 어느 철자든 정답
 */
function judgeNow(text) {
  const opt = { slashRoot: S2.slashRoot, tenOmit: S2.tens && S2.tenOmit, fullRange: S2.range === 5 || four() };
  if (!tonal()) {
    const r = readAnswer(text, key2());
    if (!r.error && r.roman) return { correct: false, error: "nameOnly" };
    return judgeDiatonic(text, C.item, key2(), [], { ...opt, anySpell: true });   // 조가 없으니 같은 음이면 철자는 상관없음 (G♯m7 = A♭m7)
  }
  const extra = prog() ? [...rangeItems(key2(), S2.range), ...relatedIIs(key2(), S2.range)] : rangeItems(key2(), S2.range);
  return judgeDiatonic(text, C.item, key2(), extra, opt);
}

/**
 * [제출] 자리: 보통은 입력칸 줄의 ⌫ 오른쪽, 폰 가로(높이 520px 이하 — ear.css 폰 가로와 같은 기준)에서는 오른쪽 버튼 열 맨 위
 * (2026-12-04 — 가로에서는 입력칸 줄이 좁아 ⌫ 옆에 두면 키패드가 빽빽해져서). 화면을 돌리면 다시 옮김
 */
const PHONE_LANDSCAPE = window.matchMedia ? matchMedia("(orientation: landscape) and (max-height: 520px)") : { matches: false };
function placeSubmit() {
  const btn = $("btnCSubmit");
  if (PHONE_LANDSCAPE.matches) $("panelChord").querySelector(".ear-actions").prepend(btn);
  else $("padBack").after(btn);
  btn.classList.toggle("ear-c-submit", !PHONE_LANDSCAPE.matches);   // ⌫ 옆 모양(줄 높이에 맞춤)은 입력칸 줄에서만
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
    if (!e.repeat && C.phase !== "idle") toggleQuestion();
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
  initChordSettings({ three, four, prog, keyed, tonal, keyChanged: keyChanged2 });
  initKeypad(() => {}, { noRoot: true });
  initChord3({ C, S2: () => S2, key2, tonal, level: () => level, seq: () => seq, chordAt, play, playQ, render, lowest: () => Ins.lowest(ctx.inst()),
    playIntro: parts => playIntro(parts.map(([k, txt]) => [k === "scale" ? scalePart : k, txt])) });
  // 건반: 누르면 골라지고 그 음이 한 번 울림(앞 음을 끄지 않음), 다시 누르면 풀림 — 랜덤 코드 연습과 같음 (2026-12-04)
  keys = makeChordKeys($("earCKeyboard"), {
    // 풀면 울리던 그 음을 끔 (2026-12-04)
    toggle: (m, on) => { if (!fromMidi) on ? Ins.latchOn(ctx.inst(), m) : Ins.latchOff(m); renderKbTools(); },
  });
  $("btnCKbClear").onclick = clearKeys;
  $("btnCKbPlay").onclick = playKeys;
  renderKbTools();
  $("btnCStart").onclick = start;
  $("btnCReplay").onclick = toggleQuestion;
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
  placeSubmit();
  PHONE_LANDSCAPE.addEventListener?.("change", placeSubmit);
  PHONE_LANDSCAPE.addEventListener?.("change", portraitTip);
  $("btnCReveal").onclick = reveal;
  $("btnCRevealOne").onclick = revealOne;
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

/** 코드 단계로 들어오거나 나갈 때 (lv = "chord1" | "chord2" | "chord3" | "chord4" | null) — 바뀌면 소리를 멈추고 시작 전으로 */
export function setChordLevel(lv) {
  if (lv === level) return;
  if (C.intro) ctx.setInstLocked(false);   // 기준 소리 중에 다른 단계로 가면 악기 잠금을 풂
  const entering = lv && !level;
  level = lv;
  if (entering) portraitTip();   // 코드 갈래에 들어올 때 폰 가로면 세로 권유
  stopSound();
  Object.assign(C, { q: null, item: null, phase: "idle", wrong: null, tries: 0, solved: false, intro: false });
  // 코드 ②는 근음 글자 + Ⅰ Ⅴ(화성 범위를 넓히면 Sub · /도), 코드 ①은 근음 글자 없음
  resetChord3();
  clearKeys();
  useKeyedSettings(lv);   // ②·③은 설정 화면은 같고 값은 따로 (2026-12-04)
  if (lv === "chord2" || lv === "chord3" || lv === "chord4") setPad2(); else if (lv) setKeypadMode("noRoot");
  renderSettings2();   // ②·③이 같은 설정 화면을 쓰되 보이는 줄이 다름
  clearAnswer();
  setFeedback("", "");
  render();
}

/** 코드 ②·③·④ 단계의 [다른 조로 바꾸기] (맨 윗줄 — pages/ear.js가 넘겨줌) */
export function chord2OtherKey() {
  S2.root = otherKey(key2()).root;
  keyChanged2();
}

// 폰 가로: 코드 갈래는 세로를 권함 — 가로로 돌릴 때마다(코드 갈래에 있을 때) 잠깐 알림 (2026-12-04).
// 가로 배치는 그대로 두되 권하지는 않음(건반 위 "가로로 돌리면…" 안내도 코드 갈래에서는 숨김 — ear-chord.css). 화면 회전을 막는 방법은 없음
function portraitTip() { if (level && PHONE_LANDSCAPE.matches) toast(t("earCPortrait"), 3000); }

// ---------- 건반에서 고른 음: [지우기] · [눌린 건반 재생] (2026-12-04 — 건반 오른쪽 위, 폰 가로는 건반 오른쪽에 아이콘) ----------
let fromMidi = false;   // MIDI 건반으로 고를 때는 고르기 소리(Ins.tap)를 내지 않음 — 건반을 누르는 소리(noteOn)가 따로 나서
function renderKbTools() {
  const none = !keys || !keys.selected.size;
  $("btnCKbClear").disabled = none;
  $("btnCKbPlay").disabled = none;
}
/** 고른 건반을 모두 풀기 — 다음 문제·다른 단계로 갈 때도 */
function clearKeys() {
  if (!keys) return;
  for (const m of keys.selected) Ins.latchOff(m);   // 울리던 고른 음도 끔
  keys.clear();
  renderKbTools();
}
/** 고른 건반을 한꺼번에 들려줌 (문제 소리처럼 다른 소리는 멈춤) */
function playKeys() {
  if (!keys.selected.size || C.intro) return;
  play([...keys.selected].sort((a, b) => a - b).map(m => ({ m, at: 0, dur: DUR, vel: VEL })));
}

/** MIDI 건반 (pages/ear.js가 넘겨줌): 코드 초견과 같이 세기·떼기·서스테인 페달 — kind "on" | "off" | "pedal".
 *  누르면 화면 건반처럼 고르기 ↔ 풀기도 (2026-12-04 — 떼어도 골라진 채로) */
export function chord1Midi(kind, m, vel) {
  if (!active()) return false;
  if (C.intro && kind !== "off") return true;   // 필수 재생 중에는 소리 없음 (떼기는 받아서 누르던 음을 끔)
  if (kind === "pedal") Ins.pedal(m);
  else if (kind === "on") { Ins.noteOn(ctx.inst(), m, vel); keys.hold(m, true); fromMidi = true; keys.toggle(m); fromMidi = false; }
  else { Ins.noteOff(m); keys.hold(m, false); }
  return true;
}

/** 언어가 바뀌면 다시 그림 */
export function chord1Lang() {
  $("earCTypes").querySelectorAll("[data-i18n]").forEach(h => { h.textContent = t(h.dataset.i18n); });
  renderSettings2();
  render();
}
