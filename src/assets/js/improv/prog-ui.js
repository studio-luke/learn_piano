// ===== 8마디 코드 진행 만들기 — 악보 위에서 고치기 (2026-12-12) =====
// 악보를 누르면 그 자리에 작은 창(.pg-pop)이 뜸 — 규칙(지우면 앞 코드가 이어받음 등)은 improv/prog-edit.js.
//   - 코드: [▶ 여기부터 들어보기] [코드 변경하기] [코드 삭제하기](마디 첫 코드에는 없음). 변경하기 → 같은 창이 제목 + 입력칸으로
//   - 빈 칸(코드가 시작하지 않는 박): 바로 "코드 추가하기" 입력칸
//   - 박자표: 바꿀 수 있는 박자표 목록 (prog-edit.js meterChoices)
//   - 악보 우클릭·길게 누르기: [이미지 복사] [이미지 저장]
//   입력은 Enter로 제출, Esc·창 밖을 누르면 닫힘. 읽을 수 없는 코드는 창 안에 코드 추론하기와 같은 안내.
// 실행 취소·다시 실행: Ctrl+Z / Ctrl+Y·Ctrl+Shift+Z (맥 ⌘Z / ⌘⇧Z·⌘Y) — 글자 칸에 초점이 있으면 그 칸의 실행 취소. 새 진행을 만들면 기록을 비움
import { t } from "../i18n/index.js";
import { $, esc } from "../common/dom.js";
import { chordFromText, setChord, deleteChord, addChord, meterChoices, changeMeter } from "./prog-edit.js";

const ERR_KEY = { empty: "errEmpty", lowerRoot: "errLowerRoot", noParen: "errNoParen", unknown: "errUnknown" };   // 코드 추론하기와 같은 문구
const LONG_PRESS = 550;   // 길게 누르기 (ms)

/**
 * @param o.get()            지금 진행
 * @param o.apply(p)         고친 진행을 화면에 (다시 그리기 등 — 기록은 여기서 함)
 * @param o.listenFrom(b,i)  [여기부터 들어보기]
 * @param o.copyImg() o.saveImg()  이미지 복사·저장
 * @returns { reset(), edited() }
 */
export function initProgUI(o) {
  const sheet = $("progSheet");
  let undo = [], redo = [];
  let pop = null, picked = null;

  /** 고친 진행 반영 + 실행 취소 기록 */
  function commit(n) {
    if (!n) return;
    undo.push(o.get()); redo = [];
    o.apply(n);
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(o.get());
    close();
    o.apply(from.pop());
  }

  // ---------- 작은 창 ----------
  function close() {
    pop?.remove(); pop = null;
    picked?.classList.remove("is-picked"); picked = null;
  }
  /**
   * 창 열기. anchor = 누른 요소(그 아래에) 또는 { x, y }(그 자리에)
   * @param html  창 안 내용
   */
  function open(anchor, html, cls = "") {
    close();
    pop = document.createElement("div");
    pop.className = "pg-pop " + cls;
    pop.setAttribute("role", "dialog");
    pop.innerHTML = html;
    document.body.append(pop);
    if (anchor instanceof Element) { picked = anchor; anchor.classList.add("is-picked"); }
    const r = anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
    const w = pop.offsetWidth, h = pop.offsetHeight, vw = innerWidth, vh = innerHeight;
    pop.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + "px";
    pop.style.top = (r.bottom + 6 + h <= vh - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - h)) + "px";
    (pop.querySelector("input") || pop.querySelector("button"))?.focus();
    return pop;
  }
  const btn = (act, key, extra = "") => `<button type="button" data-act="${act}" ${extra}>${esc(t(key))}</button>`;

  /** 코드 이름 입력 창 — onOk(q)가 진행을 돌려주면 반영 */
  function askChord(anchor, titleKey, value, onOk) {
    const el = open(anchor, `<p class="pg-pop-title">${esc(t(titleKey))}</p>
      <form class="pg-pop-form"><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${esc(t(titleKey))}" value="${esc(value)}"><button class="btn primary" type="submit">${esc(t("progApply"))}</button></form>
      <p class="pg-pop-err" role="alert"></p>`, "is-form");
    const input = el.querySelector("input");
    input.select();
    el.querySelector("form").onsubmit = e => {
      e.preventDefault();
      const r = chordFromText(input.value, o.get().style);
      if (r.error) { el.querySelector(".pg-pop-err").textContent = t(ERR_KEY[r.error]); input.focus(); return; }
      close();
      commit(onOk(r.q));
    };
  }

  function chordMenu(el) {
    const b = +el.dataset.bar, i = +el.dataset.i;
    const c = o.get().bars[b][i];
    const m = open(el, btn("listen", "progFromHere") + btn("edit", "progEditChord") + (i > 0 ? btn("delete", "progDeleteChord") : ""), "is-menu");
    m.onclick = e => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act === "listen") { close(); o.listenFrom(b, i); }
      else if (act === "edit") askChord(el, "progEditChord", c.q.symbol, q => setChord(o.get(), b, i, q));
      else if (act === "delete") { close(); commit(deleteChord(o.get(), b, i)); }
    };
  }
  function meterMenu(el) {
    const list = meterChoices(o.get());
    const m = open(el, `<p class="pg-pop-title">${esc(t("progMeterTitle"))}</p>`
      + (list.length ? `<div class="pg-pop-meters">${list.map(x => `<button type="button" data-meter="${x.id}">${x.id}</button>`).join("")}</div>` : `<p class="pg-pop-note">${esc(t("progMeterNone"))}</p>`)
      + (list.length && Math.max(...o.get().bars.map(b => b.length)) > 2 ? `<p class="pg-pop-note">${esc(t("progMeterLimited"))}</p>` : ""), "is-menu");
    m.onclick = e => {
      const id = e.target.closest("[data-meter]")?.dataset.meter;
      if (id) { close(); commit(changeMeter(o.get(), id)); }
    };
  }
  function imageMenu(x, y) {
    const m = open({ x, y }, btn("copy", "progCopyImg") + btn("save", "progSaveImg"), "is-menu");
    m.onclick = e => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (act) { close(); act === "copy" ? o.copyImg() : o.saveImg(); }
    };
  }

  // ---------- 악보 누르기 ----------
  let suppressClick = false;   // 길게 누른 뒤 따라오는 click은 무시
  sheet.addEventListener("click", e => {
    if (suppressClick) { suppressClick = false; return; }
    const hit = e.target.closest(".pg-hit");
    const chord = e.target.closest(".pg-chord") || (hit && labelOf(hit)), slot = e.target.closest(".pg-slot"), meter = e.target.closest(".pg-meter-btn");
    if (chord) chordMenu(chord);
    else if (slot) askChord(slot, "progAddChord", "", q => addChord(o.get(), +slot.dataset.bar, +slot.dataset.beat, q));
    else if (meter) meterMenu(meter);
    else close();
  });
  // 코드 자리(오선 위)에 마우스를 올리면 그 코드 기호도 파랑
  const labelOf = hit => sheet.querySelector(`.pg-chord[data-bar="${hit.dataset.bar}"][data-i="${hit.dataset.i}"]`);
  sheet.addEventListener("pointerover", e => { const h = e.target.closest(".pg-hit"); if (h) labelOf(h)?.classList.add("is-hover"); });
  sheet.addEventListener("pointerout", e => { const h = e.target.closest(".pg-hit"); if (h) labelOf(h)?.classList.remove("is-hover"); });
  // 코드 기호는 <span role=button>이라 Enter를 직접 받음
  sheet.addEventListener("keydown", e => {
    if (e.key === "Enter" && e.target.classList?.contains("pg-chord")) { e.preventDefault(); chordMenu(e.target); }
  });
  // 우클릭(컴퓨터·안드로이드 길게 누르기) · 길게 누르기(iPhone은 contextmenu가 없어서 직접 셈)
  sheet.addEventListener("contextmenu", e => { e.preventDefault(); imageMenu(e.clientX, e.clientY); });
  let press = null;
  sheet.addEventListener("pointerdown", e => {
    if (e.pointerType !== "touch") return;
    clearTimeout(press?.timer);
    press = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { suppressClick = true; imageMenu(press.x, press.y); }, LONG_PRESS) };
  });
  const cancelPress = () => { clearTimeout(press?.timer); press = null; };
  sheet.addEventListener("pointermove", e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress(); });
  for (const ev of ["pointerup", "pointercancel"]) sheet.addEventListener(ev, cancelPress);

  // 창 밖을 누르거나 Esc·화면 크기 바뀜 → 닫기
  document.addEventListener("pointerdown", e => { if (pop && !pop.contains(e.target) && !sheet.contains(e.target)) close(); });
  addEventListener("resize", close);
  addEventListener("scroll", () => { if (pop && !pop.classList.contains("is-form")) close(); }, { passive: true });   // 입력 중에는 폰 키보드가 화면을 밀어도 그대로

  // ---------- 단축키 ----------
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && pop) { close(); return; }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const el = e.target, tag = (el.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || el.isContentEditable || document.querySelector("dialog[open]")) return;
    if (!o.get()) return;
    if (e.code === "KeyZ" && !e.shiftKey) { e.preventDefault(); step(undo, redo); }
    else if (e.code === "KeyY" || (e.code === "KeyZ" && e.shiftKey)) { e.preventDefault(); step(redo, undo); }
  });

  return {
    /** 새 진행 — 기록 비우기 */
    reset() { undo = []; redo = []; close(); },
    /** 손으로 고친 적이 있는지 (되돌린 끝이면 아님) */
    edited: () => undo.length > 0,
    close,
  };
}
