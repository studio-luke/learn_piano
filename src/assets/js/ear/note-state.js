// ===== 청음 연습 — 단음 화면의 상태 (지금 단계·악기, 출제 설정 S, 문제 N, 화면 상태 V) =====
// 2026-12-03 pages/ear.js에서 나눔 (코드는 옮기기만 함). 단음 조각(ear/note*.js)과 pages/ear.js가 같은 객체를 읽고 바꿈.
// 이 파일은 다른 조각을 import하지 않음(다시 풀기 여부 review.js만 — 그 파일도 맨 아래층) — 어느 파일이 먼저 불려도 값이 준비돼 있음
import { t } from "../i18n/index.js";
import { $ } from "../common/dom.js";
import { store } from "../common/storage.js";
import { NO_KEY } from "./atonal.js";
import { KEY_ROOTS } from "./theory.js";
import { reviewing } from "./review.js";

// 지금 단계(주소 ?mode — pages/ear.js가 정함)와 고른 악기
export const ctx = { mode: "note1", inst: "piano" };
/** 단음 단계(①·②·③)인지 — 같은 화면·출제 설정을 씀 */
export const isNoteMode = () => ctx.mode === "note1" || ctx.mode === "note2" || ctx.mode === "note3";
/** 단음 ②(멜로디의 마지막 음)인지 */
export const melodic = () => ctx.mode === "note2";
/** 단음 ③(멜로디 받아쓰기 — 리듬 악보, 메트로놈)인지 */
export const dictation = () => ctx.mode === "note3";

// ---------- 단음 출제 설정 — 레벨마다 따로 기억 (기기에 저장: chordoven.ear.<mode>.v1, 2026-11-24) ----------
//   root·minor 조성, chromatic 조 밖의 음 포함, tonicEach 문제마다 기준음 재생(처음 켜짐),
//   speed 멜로디 재생 속도 0 느리게·1 보통·2 빠르게·3 매우 빠르게, count 맞힐 음 개수 1·2 (speed·count는 단음 ②만)
//   min 최소 박자 4·2·1(4분·8분·16분, 처음 8분), bars 마디 수 1·2, bpm 40~160(처음 60 — 2026-11-24, 처음엔 80),
//   write 받아쓸 것 "both" 음높이와 리듬(처음) · "pitch" 음높이만 · "rhythm" 리듬만,
//   chance 멜로디 개연성 "high"·"mid"(처음)·"low"·"random", atonal 조성 없이 연습하기(처음 꺼짐 — 2026-12-03, ear/atonal.js)
//   (min·bars·bpm·write·chance·atonal은 단음 ③만). 받아쓸 것 처음 값: "both" → "pitch" (2026-12-03 — 음높이와 리듬을 함께 적기
//   어려워하는 경우가 많아서. 이미 저장된 설정은 그대로)
// 예전에 단음 단계끼리 같이 쓰던 값(chordoven.earNote.v1)이 있으면 그 레벨을 처음 열 때 시작값으로 씀
export const S_DEFAULTS = { root: "C", minor: false, chromatic: false, tonicEach: true, speed: 1, count: 1, min: 2, bars: 1, bpm: 60, write: "pitch", chance: "high", atonal: false };   // 멜로디 개연성 처음 "높음" (2026-11-25)
export const S = loadS();
export function loadS() {
  const s = Object.assign({}, S_DEFAULTS, store.getJSON("earNote.v1") || {}, store.getJSON(`ear.${ctx.mode}.v1`) || {});
  if (!KEY_ROOTS[s.minor ? "minor" : "major"].includes(s.root)) s.root = "C";
  // 허용 값 밖이면 처음 값 (2026-12-11 — 출제 설정 공유 링크로 들어온 값도 여기서 거름, ear/share.js)
  const oneOf = (k, ok) => { if (!ok.includes(s[k])) s[k] = S_DEFAULTS[k]; };
  oneOf("speed", [0, 1, 2, 3]); oneOf("count", [1, 2]); oneOf("min", [4, 2, 1]); oneOf("bars", [1, 2]);
  oneOf("write", ["both", "pitch", "rhythm"]); oneOf("chance", ["high", "mid", "low", "random"]);
  s.bpm = Math.min(160, Math.max(40, Math.round(+s.bpm) || S_DEFAULTS.bpm));
  return s;
}
/** 지금 단계의 출제 설정을 저장하는 이름 (chordoven.ear.<단계>.v1) */
export const noteStoreKey = () => `ear.${ctx.mode}.v1`;
/** 단계를 바꿨을 때 그 단계의 설정으로 (S는 여러 파일이 같은 객체를 쥐고 있어서 내용만 바꿈) */
export function reloadS() {
  const s = loadS();
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, s);
}
// 단음 단계일 때만 (2026-12-04 — 코드 단계에서도 불려 "ear.chord1.v1" 등에 단음 설정이 섞여 들어갔음).
// 틀린 문제 다시 풀기 중에도 저장하지 않음 — 조가 그 문제의 것으로 바뀌어 있음 (2026-12-06, ear/review.js)
export const saveS = () => { if (isNoteMode() && !reviewing()) store.setJSON(noteStoreKey(), S); };
// 조성 없이 연습하기(단음 ③만): 조표 없는 자리(NO_KEY)를 씀 — 스케일·기준음은 들려주지 않음 (2026-12-03)
export const atonal = () => ctx.mode === "note3" && !!S.atonal;
export const key = () => (atonal() ? NO_KEY : { root: S.root, minor: S.minor });
export const keyLabel = () => (atonal() ? t("earNoKey") : `${S.root} ${S.minor ? "minor" : "Major"}`);

// ---------- 단음 ① 음 하나 ----------
// phase: "idle"(시작 전) | "ask"(풀고 있음) | "done"(맞힘·정답 확인)
// wrong = 이 문제를 틀린 적이 있음([스케일] 버튼), life = 첫 오답을 한 번 봐주는 기회가 남았음
//   ("문제마다 기준음 재생"을 끈 문제만 — 기준음 없이 듣는 만큼 첫 입력은 오답으로 치지 않음, 2026-11-24.
//    나중에 기록을 붙일 때도 이 첫 오답은 "첫 결과"로 세지 않을 것)
// melody = 단음 ②의 멜로디(앞 SHOWN음은 보여 주고 그 뒤가 문제 — 맞힐 음 1개면 4음, 2개면 5음),
// ans = 지금 맞히는 숨은 음의 순서(0부터 — q = melody[SHOWN + ans]), revealed = 악보에 보여 준 자리 수(처음 들려줄 때
// 하나씩 늘어남 — 앞 3자리는 음표, 그 뒤는 "?")
// playing = 지금 울리고 있는 멜로디 음의 자리(악보에서 파랗게 — 건반처럼, 2026-11-24), 없으면 -1
// dict = 단음 ③ 문제(rhythm.js makeDictation — 리듬 + 음높이), playTok = 지금 울리는 ③ 악보의 토큰 번호(파랗게), 없으면 -1
// dAns = 단음 ③에서 다음에 적을 토큰 번호(앞에서부터 순서대로), dTry = 방금 틀린 입력(악보에 빨갛게, 없으면 null)
// dictBars = 지금 ③ 문제의 마디 수, replaying = 큰 ▶로 다시 듣는 중(버튼이 ■ 중지로 바뀜)
// write = 지금 ③ 문제의 받아쓸 것 (출제 설정을 바꿔도 지금 문제는 그대로 — 마디 수와 같음)
export const N = { write: "both", phase: "idle", q: null, wrong: false, life: false, melody: null, ans: 0, revealed: 0, playing: -1, dict: null, playTok: -1, dAns: 0, dTry: null, dictBars: 1, replaying: false, gave: new Set() };
// gave = [정답(1개)]로 보여 준 자리(단음 ② 멜로디 번호 · ③ 받아쓰기 토큰 번호) — 초록 대신 보통 색으로 (2026-12-04)
export const SHOWN = 3;           // 단음 ②에서 보여 주는 앞 음 수

// 여러 조각이 함께 읽고 바꾸는 화면 상태 (2026-12-03 pages/ear.js를 나누면서 한곳에 모음)
//   refText 필수 재생 중의 안내 문구("" = 필수 재생 아님 — 이때만 건반·오선지를 잠금), refSkip 지금 [생략하기]를 보일지 (note-sound.js가 바꿈)
//   acc 오선지 변화표 "key"(조표대로) | 1 | 0 | -1 (note.js setAcc)
//   curDur 고른 음표 길이(16분 단위), dotOn 점(다음 음표 하나에만), scoreGhost ③ 악보에 마우스를 올린 줄·칸 번호(없으면 null) (note-dictation.js)
export const V = { refText: "", refSkip: false, acc: "key", curDur: 4, dotOn: false, scoreGhost: null };
