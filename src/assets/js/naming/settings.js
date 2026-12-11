// ===== 코드 추론하기 — 출제 설정 =====
// 오른쪽 "출제 설정" 카드의 상태(S)와 화면. 랜덤 코드 연습(practice/settings.js)과 모양은 같지만 고를 수 있는 옵션이 달라서
// 따로 저장해요: 이 기기 localStorage chordoven.nameSettings.v1, 로그인했으면 계정 profiles.name_settings (2026-11-08).
// 양손 탭(2026-12-06, naming/tab.js)은 또 따로: 이 기기 chordoven.nameBothSettings.v1, 계정은 같은 name_settings 안의 both
//   (오른손만 탭의 값은 예전처럼 name_settings 바로 아래 — 열을 늘리지 않으려고)
//
// S의 항목
//   types        코드 종류별 출제 여부 { maj: true, M7: false, … } (텐션 코드 종류 M9 M13 m9 m11 9 13은 없음)
//   optB, bases  옵션 B(특정 베이스만) 켜짐, 건반(pc 0~11)별 선택
//   optC, cMax   옵션 C(세븐코드에 텐션) 켜짐, 텐션 최대 개수(1 또는 2)
//   optInv       자리바꿈 허용
//   optE         옵션 E(복잡한 표현이 포함된 코드 출제) — 자리바꿈을 켜면 쓰지 않음(비활성화, 값은 그대로 둠)
//   slash        분수코드 허용 (양손 탭만)
//   adv          [심화] 묶음 펼침
//   labels       건반에 음이름 표시
import { Engine } from "../core/engine.js";
import { NAME_TYPES } from "../core/naming.js";
import { Account } from "../account/account.js";
import { t, applyI18n } from "../i18n/index.js";
import { $, toast, chipHTML } from "../common/dom.js";
import { store } from "../common/storage.js";
import { BOTH } from "./tab.js";
import { setKeypadMode } from "./keypad.js";

const KEY = BOTH ? "nameBothSettings.v1" : "nameSettings.v1";

export const DEFAULTS = {
  // 처음 방문의 코드 종류: 랜덤 코드 연습의 기본값과 같음 (3화음·sus·7화음·6화음 전부 + add9, madd9)
  types: {
    maj: true, min: true, dim: true, aug: true,
    sus4: true, sus2: true,
    M7: true, m7: true, dom7: true, "7sus4": true, aug7: true, dim7: true, m7b5: true, mM7: true, augM7: true,
    "6": true, m6: true,
    add9: true, madd9: true,
  },
  optB: false, bases: Array(12).fill(false), optC: false, cMax: 1, optInv: false, optE: false, slash: false,
  adv: false, labels: false,
};

/** 지금 출제 설정. 다른 파일이 이 객체를 계속 참조하므로 새 객체로 바꾸지 말 것 */
export const S = structuredClone(DEFAULTS);
const saved = store.getJSON(KEY);
/** 이 기기에 저장된 설정이 있었는지 (페이지를 열 때) — 출제 설정 공유 링크를 묻지 않고 적용할지 정할 때 씀 */
export const HAD_SAVED = !!(saved && typeof saved === "object");
{
  if (HAD_SAVED) Object.assign(S, saved);
}
const saveLocal = () => store.setJSON(KEY, S);
/** 저장: 이 기기 + (로그인했으면) 계정의 name_settings (다른 탭의 값은 그대로 두고 이 탭 몫만 바꿈) */
export function save() {
  saveLocal();
  const cur = (Account.profile && Account.profile.name_settings) || {};
  const { both, ...right } = cur;
  Account.settingsChanged(BOTH ? { ...right, both: { ...S } } : { ...S, ...(both ? { both } : {}) }, "name_settings");
}
/** 계정 name_settings 중 이 탭의 값 (없으면 null) */
export function remoteSettings(ns) {
  if (!ns) return null;
  if (BOTH) return ns.both || null;
  const { both, ...right } = ns;
  return Object.keys(right).length ? right : null;
}
/** S의 내용을 통째로 바꿈 (기본값 + 계정의 값). 로그인 때 계정 설정을 받을 때 씀 */
export function replaceSettings(remote) {
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, structuredClone(DEFAULTS), remote);
  saveLocal();
}

// 출제 설정 묶음 (화면에 이 순서대로). 텐션 코드 묶음은 없음
const GROUPS = ["triad", "seventh", "other"];   // 2026-11-28 네 페이지 통일 (텐션 코드는 이 페이지에 없음)
const allWhite = () => Engine.WHITE.every(i => S.bases[i]);

let onChange = () => {};

/**
 * 출제 설정 카드 만들기.
 * @param changed  출제 범위가 바뀌면 부를 함수 (다음 문제부터 적용 — practice/apply-next.js)
 */
export function initSettings(changed) {
  onChange = changed;
  const tg = $("typeGroups");
  for (const g of GROUPS) {
    const types = NAME_TYPES.filter(x => x.group === g);
    const box = document.createElement("div");
    box.className = "group";
    box.innerHTML = `<div class="group-head"><h3 data-i18n="g_${g}"></h3><button class="linkbtn" type="button" data-group="${g}" data-i18n="groupAll"></button></div>` +
      `<div class="chips">${types.map(x => `<label class="chip"><input type="checkbox" id="type-${x.id}" data-type="${x.id}"><span>${chipHTML(x.name)}</span></label>`).join("")}</div>`;
    tg.appendChild(box);
  }
  applyI18n(tg);
  tg.addEventListener("change", e => { const id = e.target.dataset.type; if (id) { S.types[id] = e.target.checked; settingsChanged(); } });
  // 묶음의 [전체]: 모두 켜져 있으면 모두 끄고, 아니면 모두 켬
  tg.addEventListener("click", e => {
    const g = e.target.dataset.group; if (!g) return;
    const types = NAME_TYPES.filter(x => x.group === g);
    const allOn = types.every(x => S.types[x.id]);
    types.forEach(x => { S.types[x.id] = !allOn; });
    settingsChanged();
  });

  // 옵션 B: 베이스 12개
  $("bases").innerHTML = Engine.PC_NAMES.map((n, i) => `<label class="chip"><input type="checkbox" id="base-${i}" data-base="${i}"><span>${n.replace("/", "<br>")}</span></label>`).join("");
  $("bases").addEventListener("change", e => { const i = e.target.dataset.base; if (i != null) { S.bases[+i] = e.target.checked; settingsChanged(); } });
  $("basesAll").onclick = () => { S.bases = Array(12).fill(true); settingsChanged(); };
  $("basesNone").onclick = () => { S.bases = Array(12).fill(false); settingsChanged(); };
  $("basesWhite").onclick = () => { const on = !allWhite(); Engine.WHITE.forEach(i => { S.bases[i] = on; }); settingsChanged(); };

  $("optB").onchange = e => { S.optB = e.target.checked; settingsChanged(); };
  $("optC").onchange = e => { S.optC = e.target.checked; settingsChanged(); };
  $("cMax1").onchange = () => { S.cMax = 1; settingsChanged(); };
  $("cMax2").onchange = () => { S.cMax = 2; settingsChanged(); };
  $("optInv").onchange = e => { S.optInv = e.target.checked; settingsChanged(); };
  $("optE").onchange = e => { S.optE = e.target.checked; settingsChanged(); };
  $("optSlash").onchange = e => { S.slash = e.target.checked; settingsChanged(); };
  $("advToggle").onclick = () => { S.adv = !S.adv; syncSettingsUI(); save(); };
  // 잠긴 설정을 누르면 왜 잠겼는지 알려줌
  $("sheetLock").onclick = () => { if (lockReason) toast(t(lockReason)); };
}

// 출제 범위가 바뀜: 화면 맞추고 저장, 0.25초 뒤 페이지에 알림 (칩을 연달아 누를 때 한 번만)
let timer;
function settingsChanged() { syncSettingsUI(); save(); clearTimeout(timer); timer = setTimeout(onChange, 250); }

/** S에 맞게 출제 설정 카드의 체크 상태·펼침·경고를 다시 그림 */
export function syncSettingsUI() {
  NAME_TYPES.forEach(x => { $("type-" + x.id).checked = !!S.types[x.id]; });
  S.bases.forEach((v, i) => { $("base-" + i).checked = v; });
  $("optB").checked = S.optB; $("basesBox").hidden = !S.optB;
  $("basesWhite").setAttribute("aria-pressed", String(allWhite()));
  $("optC").checked = S.optC; $("cBox").hidden = !S.optC;
  $("cMax1").checked = S.cMax !== 2; $("cMax2").checked = S.cMax === 2;
  $("optInv").checked = S.optInv;
  $("slashLabel").hidden = !BOTH; $("optSlash").checked = !!S.slash;
  if (BOTH) setKeypadMode("full", { slash: !!S.slash });   // 분수코드 허용이면 키패드에 / 키
  // 자리바꿈을 켜면 옵션 E는 비활성화 + 이유 안내 (2026-11-08)
  $("optE").checked = S.optE; $("optE").disabled = S.optInv;
  $("optELabel").classList.toggle("off", S.optInv); $("optELocked").hidden = !S.optInv;
  $("advToggle").setAttribute("aria-expanded", String(S.adv)); $("advBox").hidden = !S.adv;
  // 옵션 C를 켰는데 7화음이 하나도 없으면 텐션이 붙을 코드가 없음
  const has7 = NAME_TYPES.some(x => x.seventh && S.types[x.id]);
  $("settingsWarn").textContent = S.optC && !has7 ? t("warnC") : "";
}

// ---------- 잠금 (랜덤 코드 연습과 같음, practice/settings.js) ----------
// 틀린 문제 다시 풀기 중(출제 설정이 적용되지 않음)과 타이머 실행 중(타이머 세션에 저장한 설정을 지키려고)에는
// 출제 설정을 회색으로 잠가요. 위에 투명한 막(#sheetLock)이 클릭을 받아 이유를 알려줘요.
// 공유 링크 버튼(.preset-btn)은 설정을 바꾸지 않고 읽기만 하므로 잠그지 않아요.
let lockReason = null;
/** reason: 안내 문구 키("lockNote" | "lockTimer") 또는 null(잠금 해제) */
export function setLocked(reason) {
  lockReason = reason;
  const sheet = document.querySelector(".sheet");
  sheet.classList.toggle("locked", !!reason);
  $("lockNote").hidden = !reason; $("sheetLock").hidden = !reason;
  if (reason) $("lockNote").textContent = t(reason);
  sheet.querySelectorAll("input, button:not(.sheet-lock):not(.preset-btn)").forEach(el => { el.disabled = !!reason; });
  if (!reason) syncSettingsUI();   // 옵션 E는 자리바꿈일 때 계속 꺼져 있어야 해서 다시 맞춤
}
