// ===== 청음 연습 — 출제 설정 공유 링크 · [↺ 기본값으로] (2026-12-11) =====
// 다른 연습과 같은 common/share-settings.js를 씀. 다른 점:
//   - 단계(?mode)마다 출제 설정 모양이 달라 링크 형식은 ?mode=<단계>&epreset=… (common/preset.js encodeEar — 처음 설정과 다른 값만)
//   - 출제 설정 카드가 셋(단음 #sheetNote · 코드 ① #sheetChord · 코드 ②③④ #sheetChord2)이라 카드마다 같은 두 버튼
//   - 출제 설정은 이 기기에만 저장(계정에 올리지 않음) → 링크로 바꾼 설정을 계정에 올리는 consume()은 쓰지 않음
// 바꾼 설정은 다음 문제부터 — 다만 조(조성 없이 포함)가 바뀌면 조를 손으로 바꿨을 때처럼 (시작한 뒤라면 기준 소리부터 새 문제)
import { initPresetLink } from "../common/share-settings.js";
import { EAR_PARAM, encodeEar, decodeEar, sameEar } from "../common/preset.js";
import { ROUTES } from "../common/sitemap.js";
import { store } from "../common/storage.js";
import { ctx, isNoteMode, S as noteS, S_DEFAULTS, reloadS, noteStoreKey } from "./note-state.js";
import { renderSettings, keyChanged } from "./note-settings.js";
import { chordDefaults, chordSettingsOf, applyChordSettings, chordStoreKey } from "./chord-settings.js";

/** 지금 단계의 처음 설정 (새 객체) */
const defaults = () => (isNoteMode() ? structuredClone(S_DEFAULTS) : chordDefaults(ctx.mode));
/** 지금 단계의 출제 설정 */
const current = () => (isNoteMode() ? noteS : chordSettingsOf(ctx.mode));

/** 단음 단계: 기기에 저장한 뒤 다시 읽음(값 검사는 note-state.js loadS가 평소처럼) */
function applyNote(p) {
  const keyMoved = p.root !== noteS.root || p.minor !== noteS.minor || !!p.atonal !== !!noteS.atonal;
  store.setJSON(noteStoreKey(), { ...noteS, ...p });
  reloadS();
  if (keyMoved) keyChanged(); else renderSettings();
}

/** 페이지 준비가 끝난 뒤 한 번 (pages/ear.js) — 단계·출제 설정 화면이 그려진 다음이어야 링크 설정을 바로 넣을 수 있음 */
export function initEarShare() {
  initPresetLink({
    // query는 단계를 바꿀 때마다 달라서 getter로
    spec: { route: ROUTES.ear, get query() { return "mode=" + ctx.mode; }, defaults },
    codec: { param: EAR_PARAM, encode: encodeEar, decode: decodeEar, same: sameEar },
    btnId: "presetBtnE", extraBtns: ["presetBtnE1", "presetBtnE2"],
    S: current,
    defaults,
    apply: p => (isNoteMode() ? applyNote(p) : applyChordSettings(ctx.mode, p)),
    // 덮어쓸 원래 설정: 이 기기에 그 단계의 설정이 저장돼 있음
    hasPrior: () => store.getJSON(isNoteMode() ? noteStoreKey() : chordStoreKey(ctx.mode)) != null,
  });
}
