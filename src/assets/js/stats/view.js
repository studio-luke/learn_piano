// ===== 통계 — 화면 조각 (마이페이지와 선생님 화면이 같이 씀) =====
// 각 함수는 HTML 문자열을 돌려주고, 페이지 JS가 그것을 이어 붙여 그려요.
// 사용자·DB에서 온 글자(닉네임, 코드 이름 등)는 모두 esc()를 거쳐요.
import { Engine } from "../core/engine.js";
import { t, locale } from "../i18n/index.js";
import { esc, chordHTML } from "../common/dom.js";
import { localDay, parseDay, addDays, monthAdd, period, buckets, qualityRows, rootRows, tensionRows, timeText, pct, sortRows } from "./data.js";

/** "2026-11-05" → 현재 언어의 날짜 글자 (opts: toLocaleDateString 옵션) */
export const dateText = (d, opts) => parseDay(d).toLocaleDateString(locale(), { timeZone: "UTC", ...opts });
/** 평균 시간 글자 ("12.3초", "1:05") */
export const sec = ms => timeText(ms, n => t("unitSec", { n }));
/** 코드 종류 id → 보이는 이름 ("dom7" → "7") */
export const typeName = q => (q === "7alt" ? "7alt" : Engine.BY_ID[q] ? Engine.BY_ID[q].name : q);
/** 베이스 pc → 보이는 이름 (1 → "C♯/D♭") */
export const rootName = pc => Engine.PC_NAMES[pc];
/** 텐션 줄 이름: "M7(9)", "m7(♭5,9)", "7alt" */
export function tensionName(r) {
  const n = typeName(r.q);
  if (r.x === "alt") return n + "alt";
  return n.endsWith(")") ? `${n.slice(0, -1)},${r.x})` : `${n}(${r.x})`;
}

/** 숫자 카드 하나 */
export const card = (label, value, sub = "") =>
  `<div class="st-stat"><span>${esc(label)}</span><b>${value}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;

/**
 * 전체 기간 숫자 카드들: 연습한 코드, 정답, 오답, 정답률, 최고 연속, 문제당 평균 시간.
 * 청음 단계 탭(mode "ear_<단계>")은 오답 숫자가 버튼 — 누르면 그 단계의 전체 기간 오답 목록 (2026-12-06, wrongClicked "all")
 */
export function totalsHTML(data, mode) {
  const tot = data.totals || { total: 0, first: 0, streak: 0, best: 0 };
  const tm = data.time || { ms: null, t: 0 };
  const wrong = tot.total - tot.first;
  let wrongV = wrong;
  if (wrong && /^ear_/.test(mode || "")) {
    shown.all = { rows: [{ mode }], name: () => earLevelName(mode.slice(4)), firstDay: data.firstDay };
    wrongV = `<button type="button" class="st-wrong-btn" data-wrong="all:0" title="${esc(t("wrongListTip"))}">${wrong}</button>`;
  }
  return `${card(t("sTotal"), tot.total)}${card(t("sCorrect"), tot.first)}${card(t("sWrong"), wrongV)}
    ${card(t("sRate"), pct(tot.first, tot.total) + "%")}${card(t("sBest"), tot.best, t("sStreak", { n: tot.streak }))}
    ${card(t("sAvgTime"), tm.t ? esc(sec(tm.ms)) : "–", t("sTimed", { n: tm.t || 0 }))}`;
}

/** 연습량 막대그래프 (정답은 초록, 오답은 주황으로 쌓음). data.range / data.custom = 이 데이터를 불러온 기간 */
export function chartHTML(data) {
  const p = period(data.range, localDay(), data.custom);
  const b = buckets(data.range, localDay(), data.byDay, data.custom);
  if (!b.some(x => x.n)) return `<p class="st-empty">${esc(t("noData"))}</p>`;
  const max = Math.max(1, ...b.map(x => x.n));
  // 아래 날짜 글자는 7개(날짜별) 또는 12개(월별) 정도만, 가장 최근 막대부터 거꾸로 세어 붙임
  const every = Math.max(1, Math.ceil(b.length / (p.monthly ? 12 : 7)));
  const years = p.from.slice(0, 4) !== p.to.slice(0, 4);
  const label = (x, i) => {
    if ((b.length - 1 - i) % every) return "";
    if (p.monthly) return dateText(x.key, years && (i === 0 || x.key.slice(5, 7) === "01") ? { year: "2-digit", month: "short" } : { month: "short" });
    return dateText(x.key, { month: "numeric", day: "numeric" });
  };
  const tipDate = x => dateText(x.key, p.monthly ? { year: "numeric", month: "long" } : { year: years ? "numeric" : undefined, month: "long", day: "numeric" });
  // 말풍선은 색칠된 막대(.st-hit — 낮은 막대도 아래에서 8px까지) 위에서만, 바로 뜨고 마우스를 따라다님 (아래 wireChartTip, 2026-11-17)
  wireChartTip();
  const bars = b.map(x => {
    const tip = esc(t("chartTip", { date: tipDate(x), ok: x.ok, no: x.n - x.ok }));
    const hit = x.n ? `<span class="st-hit" data-tip="${tip}" style="height:max(8px, ${(x.n / max) * 100}%)"></span>` : "";
    return `<div class="st-bar" role="img" aria-label="${tip}">
    <i class="no" style="height:${((x.n - x.ok) / max) * 100}%"></i><i class="ok" style="height:${(x.ok / max) * 100}%"></i>${hit}</div>`;
  }).join("");
  const xs = b.map((x, i) => `<span>${esc(label(x, i))}</span>`).join("");
  const legend = `<div class="legend"><span><i class="dot" style="background: var(--ok)"></i>${esc(t("sCorrect"))}</span><span><i class="dot" style="background: var(--warn)"></i>${esc(t("sWrong"))}</span></div>`;
  const dense = b.length > 14 ? " dense" : "";   // 막대가 많으면 간격을 좁힘
  return `<div class="st-chart-wrap"><span class="st-max">${max}</span><div class="st-chart${dense}">${bars}</div><div class="st-x${dense}">${xs}</div></div>${legend}`;
}

/**
 * 막대그래프 말풍선 (2026-11-17 — 예전 title은 한참 뒤에야 떠서): 문서에 한 번만 연결.
 * 마우스: .st-hit 위에 있는 동안만 포인터 옆에 바로 보이고 따라다님, 벗어나면 바로 사라짐(fade 없음).
 * 터치: 막대를 누르면 누른 자리에, 다른 곳을 누르거나 스크롤하면 사라짐
 */
let tipEl = null;
function wireChartTip() {
  if (tipEl) return;
  tipEl = document.createElement("div");
  tipEl.className = "st-tip"; tipEl.hidden = true; tipEl.setAttribute("aria-hidden", "true");
  document.body.appendChild(tipEl);
  const show = (hit, x, y) => {
    tipEl.textContent = hit.dataset.tip;
    tipEl.hidden = false;
    // 포인터 오른쪽 위, 화면 밖으로 나가면 왼쪽·아래로
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight, gap = 12;
    tipEl.style.left = (x + gap + w > innerWidth - 4 ? Math.max(4, x - gap - w) : x + gap) + "px";
    tipEl.style.top = (y - gap - h < 4 ? y + gap : y - gap - h) + "px";
  };
  const hide = () => { tipEl.hidden = true; };
  document.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const hit = e.target.closest && e.target.closest(".st-hit");
    if (hit) show(hit, e.clientX, e.clientY); else if (!tipEl.hidden) hide();
  });
  document.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse") return;
    const hit = e.target.closest && e.target.closest(".st-hit");
    if (hit) show(hit, e.clientX, e.clientY); else hide();
  });
  document.documentElement.addEventListener("pointerleave", hide);
  addEventListener("scroll", hide, { passive: true });
}

// ---------- 표 정렬 상태 (2026-11-09, 계산은 data.js sortRows) ----------
// 표마다(type·root·tension) 따로 기억. 페이지에 있는 동안 기간·탭을 바꿔도 유지, 새로고침하면 기본으로.
// 같은 열을 누를 때마다: 숫자 열은 내림차순 → 오름차순 → 기본(정답률 낮은 순),
// 이름 열은 원래 순서(음악 순서) → 거꾸로 → 기본. 다른 열을 누르면 그 열의 첫 단계부터.
const sorts = {};   // 표 id → { key, dir } (없으면 기본)
function nextSort(cur, key) {
  const first = key === "name" ? "asc" : "desc";
  if (!cur || cur.key !== key) return { key, dir: first };
  if (cur.dir === first) return { key, dir: first === "asc" ? "desc" : "asc" };
  return null;
}
/** 표 머리를 눌렀으면 정렬을 바꾸고 true (페이지가 다시 그림) */
export function sortClicked(e) {
  const b = e.target.closest("[data-sort]");
  if (!b) return false;
  const [id, key] = b.dataset.sort.split(":");
  const s = nextSort(sorts[id], key);
  if (s) sorts[id] = s; else delete sorts[id];
  return true;
}

// 지금 그려진 표의 줄 (표 id → { rows, name }) — 오답 숫자를 누르면 몇 번째 줄인지로 찾음
const shown = {};

// 결과 표 하나 (코드 종류 / 베이스 / 텐션). 평균 시간이 없는 줄은 빈칸. id = 정렬 상태를 기억할 이름
// 오답 숫자는 버튼: 누르면 그 줄의 오답 목록 창 (2026-11-09, wrongClicked·wrongDialog)
function tableHTML(id, head, rows, name) {
  if (!rows.length) return "";
  const s = sorts[id];
  rows = sortRows(rows, s);
  shown[id] = { rows, name };
  const wrongCell = (r, i) => r.n - r.ok
    ? `<button type="button" class="st-wrong-btn" data-wrong="${id}:${i}" title="${esc(t("wrongListTip"))}">${r.n - r.ok}</button>` : "0";
  // 열 머리 = 정렬 버튼. 지금 정렬한 열에 ▼(내림)·▲(오름), aria-sort로 화면 낭독기에도 알림
  const th = (key, label, cls = "") => {
    const on = s && s.key === key;
    const aria = on ? ` aria-sort="${s.dir === "asc" ? "ascending" : "descending"}"` : "";
    return `<th${cls ? ` class="${cls}"` : ""}${aria}><button type="button" class="st-sort${on ? " on" : ""}" data-sort="${id}:${key}">${esc(label)}<i aria-hidden="true">${on ? (s.dir === "asc" ? "▲" : "▼") : ""}</i></button></th>`;
  };
  return `<div class="st-scroll-x"><table class="st-table">
    <thead><tr>${th("name", head)}${th("n", t("colCount"), "num")}${th("ok", t("sCorrect"), "num")}${th("no", t("sWrong"), "num")}${th("rate", t("sRate"))}${th("time", t("colTime"), "num")}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr><td class="st-type">${chordHTML(name(r))}</td><td class="num">${r.n}</td><td class="num">${r.ok}</td><td class="num">${wrongCell(r, i)}</td>
      <td><span class="st-rate"><i style="width:${pct(r.ok, r.n)}%"></i></span><span class="st-rate-n">${pct(r.ok, r.n)}%</span></td>
      <td class="num">${r.t ? esc(sec(r.ms)) : ""}</td></tr>`).join("")}</tbody></table></div>`;
}

// ---------- 입력한 답·오답 목록 (2026-11-09) ----------
// DB practice_log.answer: null = 정답이거나 이 기능 전의 기록, "" = 제출하지 않은 오답(정답 확인·넘김·5분 무입력),
// 랜덤 코드 연습 = 누른 건반 MIDI 번호("48,52,55"), 코드 추론하기 = 입력한 글자.
const KEY_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];   // 건반 이름 (검은 건반은 흔한 쪽)
/** 입력한 답 칸 (학생이 친 글자라 반드시 esc) */
export function answerHTML(r) {
  if (r.answer == null) return r.first === false || r.first === undefined ? `<span class="st-dim" title="${esc(t("answerOld"))}">–</span>` : "";
  if (r.answer === "") return `<span class="st-dim">${esc(t("notSubmitted"))}</span>`;
  // 코드 추론하기는 입력한 글자 그대로, 청음은 쉼표·음 길이만 언어별 글자로 (멜로디·진행은 "맞힌 칸/전체 · #자리 정답→입력" — ear/record.js)
  if (isName(r.mode)) return `<span class="st-answer">${esc(r.answer)}</span>`;
  if (isEar(r.mode)) return `<span class="st-answer">${esc(earText(r.answer))}</span>`;
  return `<span class="st-answer">${esc(r.answer.split(",").map(m => KEY_NAMES[+m % 12]).join(" "))}</span>`;
}

/**
 * 오답 숫자를 눌렀으면 { title(줄 이름), filter(DB 조건), mode?(청음 전체 탭에서 누른 단계), range?·custom?·sub?(기간이 표와 다를 때) }, 아니면 null.
 * 표 id: "type" | "root" | "tension", 청음 전체 탭은 앞에 단계("ear_chord1.type"), "all" = 청음 단계 탭의 오답 카드(전체 기간)
 */
export function wrongClicked(e) {
  const b = e.target.closest("[data-wrong]");
  if (!b) return null;
  const [id, i] = b.dataset.wrong.split(":");
  const tb = shown[id], r = tb && tb.rows[+i];
  if (!r) return null;
  if (id === "all") return { title: tb.name(r), filter: {}, mode: r.mode, range: "custom", custom: { from: tb.firstDay || localDay(), to: localDay() }, sub: t("sAllTime") };
  const [lv, kind] = id.includes(".") ? id.split(".") : [null, id];
  const filter = kind === "type" ? { quals: [r.q] } : kind === "root" ? { root: r.pc } : { quals: r.qs, tension: r.x };
  return { title: tb.name(r), filter, ...(lv ? { mode: lv } : {}) };
}

/** 문제 칸: 코드 이름, 청음 멜로디·진행은 "조 | 음·코드들"(symbol "D:F♯4 G4", 조성 없이 "-:…", 쉼표 r — ear/note.js recSym) */
export function questionHTML(r) {
  const m = isEar(r.mode) && /^([^:]*):(.*)$/.exec(r.symbol || "");
  if (!m) return chordHTML(r.symbol);
  return `${m[1] !== "-" ? `<span class="st-tag">${esc(m[1])}</span> ` : ""}${esc(earText(m[2]))}`;
}

/**
 * 청음 기록 글자의 쉼표·음 길이를 지금 언어로 (2026-12-06, 단음 ③ — ear/note-dictation.js recTok):
 * "r" → 쉼표, "E4~4" → "E4 4분", "~8." → "점8분", "r~4" → "4분쉼표". 음이름·코드 이름·"#자리"는 그대로
 */
export function earText(s) {
  const dur = (n, dot) => (dot ? t("durDotted", { d: t("dur" + n) }) : t("dur" + n));
  return String(s)
    .replace(/(^|[\s,→])(r|[A-G][^\s,→~]*)?~(\d+)(\.?)(?=[\s,→]|$)/g, (_, pre, name, n, dot) =>
      pre + (name === "r" ? t("durRest", { d: dur(n, dot) }) : (name ? name + " " : "") + dur(n, dot)))
    .replace(/(^|[\s,→])r(?=[\s,→]|$)/g, (_, pre) => pre + t("restWord"));
}

/** 최근 푼 문제 (청음의 표 없는 단계 — 멜로디·진행, 2026-12-06): 고른 기간 안에서 최근 20개, 날짜 | 문제 | 결과 | 입력한 답 */
function recentHTML(rows) {
  if (!rows.length) return "";
  return `<div class="st-part"><h4>${esc(t("recentEarH"))}</h4><div class="st-scroll"><table class="st-table"><thead><tr><th class="num">${esc(t("colDate"))}</th><th>${esc(t("colQuestion"))}</th><th>${esc(t("colResult"))}</th><th>${esc(t("colAnswer"))}</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td class="num st-dim">${esc(dateText(r.d, { month: "numeric", day: "numeric" }))}</td><td class="st-type">${questionHTML(r)}</td>
      <td><span class="st-res ${r.first ? "ok" : "no"}">${esc(t(r.first ? "sCorrect" : "sWrong"))}</span></td><td>${answerHTML(r)}</td></tr>`).join("")}</tbody></table></div></div>`;
}

/**
 * 오답 목록 창 (가운데 팝업 — 2026-11-09). 열자마자 "불러오는 중", load()가 끝나면 목록.
 * 열: 날짜 | (전체 통계 탭이면) 연습 종류 | 문제 | 입력한 답. 다시 풀기·힌트 문제는 문제 옆 작은 표. 최근 50개까지.
 * @param w      wrongClicked의 결과
 * @param sub    제목 아래 작은 글자 (기간)
 * @param mode   지금 탭 "all" | "play" | "name"
 * @param load   () => Promise<{ data, error }> (Account.wrongAnswers)
 */
let wrongSeq = 0;
export async function wrongDialog(w, sub, mode, load) {
  let dlg = document.getElementById("wrongDlg");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "wrongDlg"; dlg.className = "st-dlg";
    document.body.appendChild(dlg);
    // 닫기 버튼 또는 창 바깥(뒤 배경)을 누르면 닫힘. Esc는 브라우저가 닫아 줌
    dlg.addEventListener("click", e => { if (e.target === dlg || e.target.closest("[data-close]")) dlg.close(); });
  }
  const head = `<div class="st-dlg-head"><div><h3>${esc(t("wrongListH"))} · <span class="st-type">${chordHTML(w.title)}</span></h3><small>${esc(sub)}</small></div>
    <button type="button" class="icon-btn" data-close aria-label="${esc(t("close"))}">✕</button></div>`;
  dlg.innerHTML = `${head}<div class="st-dlg-body"><p class="st-empty">${esc(t("loading"))}</p></div>`;
  if (!dlg.open) dlg.showModal();
  const n = ++wrongSeq;
  const res = await load();
  if (n !== wrongSeq) return;   // 그사이 다른 줄을 눌렀음
  const body = dlg.querySelector(".st-dlg-body");
  if (res.error || !res.data) { body.innerHTML = `<p class="st-empty">${esc(t("errLoad"))}</p>`; return; }
  const { total, items } = res.data;
  if (!items.length) { body.innerHTML = `<p class="st-empty">${esc(t("noData"))}</p>`; return; }
  const all = mixedMode(mode);
  const rows = items.map(r => `<tr><td class="num st-dim">${esc(dateText(r.d, { month: "numeric", day: "numeric" }))}</td>
    ${all ? `<td class="st-dim st-nowrap">${esc(modeTag(r.mode))}</td>` : ""}
    <td class="st-type">${questionHTML(r)}${r.review ? ` <span class="st-tag">${esc(t("reviewTag"))}</span>` : ""}${r.hint ? ` <span class="st-tag">${esc(t("hintBtn"))}</span>` : ""}</td>
    <td>${answerHTML({ ...r, first: false })}</td></tr>`).join("");
  body.innerHTML = `${total > items.length ? `<p class="note">${esc(t("wrongListMore", { n: items.length, total }))}</p>` : ""}
    <div class="st-scroll"><table class="st-table"><thead><tr><th class="num">${esc(t("colDate"))}</th>${all ? `<th>${esc(t("colMode"))}</th>` : ""}<th>${esc(t("colQuestion"))}</th><th>${esc(t("colAnswer"))}</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

/** 도움말(?) 버튼 — 마우스를 올리거나 누르면 설명 (동작은 common/layout.js) */
export const helpHTML = (labelKey, textKey) =>
  `<span class="help"><button class="help-btn" type="button" aria-expanded="false" aria-label="${esc(t(labelKey))}">?</button><span class="help-pop left" role="tooltip">${esc(t(textKey))}</span></span>`;

/**
 * 기간별 표 (선택한 기간). 코드 이름이 남는 연습(랜덤 코드·코드 추론·청음 코드 ①②, 전체)은 코드 종류(텐션 제외)·베이스·텐션,
 * 청음 단음 ①은 도수 표 하나, 그 밖의 청음 단계(멜로디·진행)는 최근 푼 문제 목록 (2026-12-06).
 * 청음 전체 탭("ear")은 단계마다 제목 아래 그 단계의 표·목록을 차례로 (DB가 줄마다 단계 m을 붙여 줌)
 */
export function tablesHTML(data, mode) {
  if (mode !== "ear") return levelHTML(data, mode, "");
  const of = (rows, m) => (rows || []).filter(r => r.m === m);
  return EAR_LEVELS.map(l => {
    const m = "ear_" + l;
    const inner = levelHTML({ byQuality: of(data.byQuality, m), byRoot: of(data.byRoot, m), byTension: of(data.byTension, m), recent: data.recent }, m, m + ".");
    return inner ? `<div class="st-level"><h4 class="st-level-h">${esc(earLevelName(l))}</h4>${inner}</div>` : "";
  }).join("");
}
// 한 연습(단계)의 표들. pre = 표 id 앞에 붙일 단계 (청음 전체 탭에서 같은 표가 단계마다 있어서)
function levelHTML(data, mode, pre) {
  if (mode === "ear_note1") {
    const table = tableHTML(pre + "type", t("colDegree"), degreeRows(data.byQuality), r => degreeName(r.q));
    return table && `<div class="st-part"><h4>${esc(t("byDegreeH"))}</h4>${table}</div>`;
  }
  if (isEar(mode) && !CHORD_EAR.includes(mode)) return recentHTML((data.recent || []).filter(r => r.mode === mode));
  const parts = [
    ["byTypeH", tableHTML(pre + "type", t("colType"), qualityRows(data.byQuality, Engine.TYPES), r => typeName(r.q)), `<small>${esc(t("byTypeNote"))}</small>`],
    ["byRootH", tableHTML(pre + "root", t("colRoot"), rootRows(data.byRoot), r => rootName(r.pc)), ""],
    // 텐션을 어떻게 세는지는 ? 버튼 설명으로
    ["byTensionH", tableHTML(pre + "tension", t("colTension"), tensionRows(data.byTension, Engine.TYPES), tensionName), helpHTML("tensionHelpLabel", "byTensionNote")],
  ].filter(p => p[1]);
  return parts.map(([h, table, extra]) => `<div class="st-part"><h4>${esc(t(h))} ${extra}</h4>${table}</div>`).join("");
}

// ---------- 연습 탭 [전체 통계 | 랜덤 코드 연습 | 코드 추론하기 | 청음 연습] (4-3 2026-11-08, 전체 통계 2026-11-09) ----------
// 마이페이지·학생 목록·학생 기록이 함께 써요. 고른 탭은 주소 ?mode=play / ?mode=name에 남겨서 새로고침·뒤로 가기·링크 공유 때 그대로.
// 메뉴로 들어오면(주소에 mode가 없으면) 전체 통계부터. "play"·"name"은 DB practice_log.mode와 같은 값, "all"은 둘을 합친 것
// 청음 연습 탭 (2026-12-06): "ear" = 모든 단계 합산, 탭 아래 단계 버튼으로 "ear_note1" … "ear_chord4"(DB mode와 같은 값)
// 코드 추론하기 탭 (2026-12-06): 탭 아래 [전체 "name_all" | 양손 "name2" | 오른손만 "name"] 버튼 — 탭을 누르면 전체(두 탭 합산, DB mode_in)
export const MODES = ["all", "play", "name_all", "ear"];
/** 코드 추론하기의 탭·기록인지 ("name" 오른손만 · "name2" 양손 · "name_all" 두 탭 합산) */
export const isName = m => m === "name" || m === "name2" || m === "name_all";
/** 여러 연습(탭)이 섞인 화면인지 — 최근 문제·오답 목록에 "연습 종류" 열 */
export const mixedMode = m => m === "all" || m === "name_all";
const handName = m => t(m === "name_all" ? "groupAll" : m === "name2" ? "nameTabBoth" : "nameTabRight");
export const EAR_LEVELS = ["note1", "note2", "note3", "chord1", "chord2", "chord3", "chord4"];
const CHORD_EAR = ["ear_chord1", "ear_chord2"];   // 코드 이름을 남기는 청음 단계 (DB chord_mode와 같게)
/** 청음 연습의 탭·기록인지 ("ear" 또는 "ear_<단계>") */
export const isEar = m => m === "ear" || /^ear_/.test(m || "");
const CIRCLED = { 1: "①", 2: "②", 3: "③", 4: "④" };
/** 청음 단계 이름 "단음 ① 음 하나" (lv = "note1" …) */
const earLevelName = lv => {
  const [, track, n] = /^(note|chord)(\d)$/.exec(lv);
  return `${t(track === "note" ? "earTrackNote" : "earTrackChord")} ${CIRCLED[n]} ${t((track === "note" ? "earN" : "earC") + n)}`;
};
/** 연습 이름 (탭 글자·틀린 문제 묶음 제목) */
export const modeName = m => (m === "name_all" ? t("navNameTrainer") : isName(m) ? `${t("navNameTrainer")} · ${handName(m)}` : t(m === "all" ? "statsAll" : isEar(m) ? "navEar" : "navTrainer"));
/** "연습 종류" 열의 짧은 이름 (전체 탭의 최근 문제·오답 목록) */
export const modeTag = m => (isEar(m) ? `${t("tagEar")} · ${earLevelName(m.slice(4))}` : isName(m) ? `${t("tagName")} · ${handName(m)}` : t("tagPlay"));
/** 주소의 ?mode → 지금 고른 연습 */
export const currentMode = () => {
  const m = new URLSearchParams(location.search).get("mode");
  return ["play", "name", "name2", "name_all", "ear", ...EAR_LEVELS.map(l => "ear_" + l)].includes(m) ? m : "all";
};
// 청음 단음 ①의 도수 표 (DB quality = 으뜸음에서 반음 몇 개, ear/note.js recBegin) — 장조 기준 이름
const DEGREES = ["1", "♭2", "2", "♭3", "3", "4", "♯4", "5", "♭6", "6", "♭7", "7"];
export const degreeName = q => DEGREES[+q] ?? q;
const degreeRows = rows => (rows || []).slice().sort((a, b) => a.q - b.q);
/** 표·약점·최근 문제의 "종류" 글자: 청음 단음 ①은 도수, 다른 청음 멜로디·진행은 없음, 그 밖은 코드 종류 */
export const qualityName = (q, mode) => (mode === "ear_note1" ? degreeName(q) : isEar(mode) && !CHORD_EAR.includes(mode) ? "" : typeName(q));
/** 고른 연습을 주소에 남김 (기록을 새로 쌓지 않고 지금 주소만 바꿈) */
export function setModeInUrl(mode) {
  const u = new URL(location.href);
  if (mode === "all") u.searchParams.delete("mode"); else u.searchParams.set("mode", mode);
  history.replaceState(history.state, "", u.pathname + u.search + u.hash);
}
/** 탭 버튼 줄 (청음 탭이면 그 아래 단계 버튼 줄 — 같은 data-mode라 modeClicked가 함께 받음) */
export function modeTabsHTML(mode) {
  const tabs = `<div class="st-modes" role="tablist" aria-label="${esc(t("modeTabsAria"))}">${MODES.map(m =>
    `<button type="button" role="tab" class="st-mode" data-mode="${m}" aria-selected="${m === mode || (m === "ear" && isEar(mode)) || (m === "name_all" && isName(mode))}">${esc(modeName(m))}</button>`).join("")}</div>`;
  const lv = (m, label) => `<button type="button" class="chip-btn" data-mode="${m}" aria-pressed="${m === mode}">${esc(label)}</button>`;
  if (isName(mode)) return `${tabs}<div class="st-levels" role="group" aria-label="${esc(t("nameTabsAria"))}">${["name_all", "name2", "name"].map(m => lv(m, handName(m))).join("")}</div>`;
  if (!isEar(mode)) return tabs;
  return `${tabs}<div class="st-levels" role="group" aria-label="${esc(t("earLevelsAria"))}">${lv("ear", t("earAllLevels"))}${EAR_LEVELS.map(l => lv("ear_" + l, earLevelName(l))).join("")}</div>`;
}
/** 탭·단계 버튼을 눌렀으면 그 연습("all" | "play" | "name" | "ear" | "ear_<단계>"), 아니면 null */
export const modeClicked = e => { const b = e.target.closest("[data-mode]"); return b ? b.dataset.mode : null; };

/**
 * 틀린 문제 카드 (●는 다시 풀기에서 처음 채점에 맞힌 횟수, 2번이면 목록에서 빠짐).
 * 전체 통계 탭(mode "all")은 연습별로 나눠 보여주고 연습마다 [다시 풀기] (2026-11-09).
 * withButton: [다시 풀기] 버튼 (마이페이지만) — 버튼의 data-review-mode = 이동할 연습
 */
export function reviewHTML(data, withButton, mode) {
  const rv = data.review || [];
  // 칩: 코드 이름, 청음은 "조 | 음·코드들" (2026-12-06 — 청음 단계도 다시 풀기). 툴팁은 코드 종류 · 단음 ①은 도수
  const chips = list => list.map(r => {
    const m = r.mode || "play", tip = isEar(m) ? qualityName(r.q, m) : typeName(r.q);
    return `<span class="st-chip"${tip ? ` title="${esc(tip)}"` : ""}>${questionHTML({ symbol: r.symbol, mode: m })}<i aria-hidden="true">${"●".repeat(r.hits)}${"○".repeat(Math.max(0, 2 - r.hits))}</i></span>`;
  }).join("");
  const button = m => `<button class="btn primary" type="button" data-review-mode="${m}">${esc(t("reviewStart"))}</button>`;
  // 여러 연습(단계)이 섞인 탭은 연습별로 나눠 [다시 풀기] — 청음 전체 탭은 단계별 (다시 풀기는 단계마다 그 페이지에서)
  const ears = EAR_LEVELS.map(l => "ear_" + l);
  const groups = mode === "all" ? ["play", "name2", "name", ...ears] : mode === "name_all" ? ["name2", "name"] : mode === "ear" ? ears : null;
  const groupName = m => (isEar(m) ? `${t("navEar")} · ${earLevelName(m.slice(4))}` : modeName(m));
  let inner;
  if (!rv.length) inner = `<p class="st-empty">${esc(t("reviewEmpty"))}</p>`;
  else if (groups) {
    inner = `<p class="note">${esc(t("reviewNote"))}</p>` + groups.map(m => {
      const list = rv.filter(r => (r.mode || "play") === m);
      if (!list.length) return "";
      return `<div class="st-review-group"><div class="st-head"><h4>${esc(groupName(m))} <span class="st-count">${list.length}</span></h4>${withButton ? button(m) : ""}</div><div class="st-chips">${chips(list)}</div></div>`;
    }).join("");
  } else inner = `<p class="note">${esc(t("reviewNote"))}</p><div class="st-chips">${chips(rv)}</div>`;
  const headBtn = withButton && rv.length && !groups ? button(mode) : "";
  return `<section class="st-card"><div class="st-head"><h3>${esc(t("reviewH"))} <span class="st-count">${rv.length}</span></h3>${headBtn}</div>${inner}</section>`;
}

/**
 * 기간 고르기: [7일] [30일] [1년] [기간 설정] 버튼과, [기간 설정] 아래에 뜨는 작은 달력.
 * 달력에서 첫 번째로 누른 날 = 시작일, 두 번째 = 종료일. 첫 연습일 이전·오늘 이후는 고를 수 없음.
 * 날짜를 고르면 버튼 글자가 "10. 20. ~ 11. 3."처럼 그 기간으로 바뀌고, 7일·30일·1년을 누르면 "기간 설정"으로 돌아감.
 *
 * 쓰는 법: html(firstDay, practiceDays)로 그리고, 페이지의 click 이벤트를 click(e)에 넘겨요.
 *   click(e)의 결과: "load"(기간이 바뀜 → 다시 불러오기), "render"(달력만 바뀜 → 다시 그리기), null(상관없는 클릭)
 */
export class PeriodPicker {
  constructor() {
    this.range = "7d";      // "7d" | "30d" | "1y" | "custom"
    this.custom = null;     // { from, to } — range가 custom일 때
    this.cal = null;        // 달력이 열려 있으면 { month: 보이는 달의 1일, from: 고른 시작일(종료일을 기다리는 중) }
  }
  reset() { this.range = "7d"; this.custom = null; this.cal = null; }

  // [기간 설정] 버튼 글자
  label() {
    if (this.range !== "custom" || !this.custom) return t("rangecustom");
    const thisYear = localDay().slice(0, 4);
    const { from, to } = this.custom;
    const opts = from.slice(0, 4) !== thisYear || to.slice(0, 4) !== thisYear ? { year: "2-digit", month: "numeric", day: "numeric" } : { month: "numeric", day: "numeric" };
    return from === to ? dateText(from, opts) : `${dateText(from, opts)} ~ ${dateText(to, opts)}`;
  }

  /** 버튼들 + (열려 있으면) 달력. firstDay = 첫 연습일, practiceDays = 연습한 날 목록 (달력의 초록 점) */
  html(firstDay, practiceDays) {
    const btn = r => `<button type="button" class="chip-btn${r === "custom" ? " st-custom" : ""}" data-range="${r}" aria-pressed="${r === this.range}"${r === "custom" ? ` aria-expanded="${!!this.cal}" aria-haspopup="dialog"` : ""}>${esc(r === "custom" ? this.label() : t("range" + r))}</button>`;
    return `<div class="st-tabs" role="group">${["7d", "30d", "1y", "custom"].map(btn).join("")}${this.calHTML(firstDay, practiceDays)}</div>`;
  }

  calHTML(firstDay, practiceDays) {
    const cal = this.cal;
    if (!cal) return "";
    const min = firstDay ? String(firstDay).slice(0, 10) : localDay(), max = localDay();
    const m = parseDay(cal.month);
    const days = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).getUTCDate();
    // 강조할 범위: 시작일만 고른 상태면 그날, 아니면 지금 설정된 기간
    const sel = cal.from ? { from: cal.from, to: cal.from } : this.range === "custom" && this.custom ? this.custom : null;
    const practiced = new Set((practiceDays || []).map(d => String(d).slice(0, 10)));
    // 요일 머리글, 일요일부터 (2023-01-01이 일요일)
    const heads = Array.from({ length: 7 }, (_, i) => `<span>${esc(dateText(addDays("2023-01-01", i), { weekday: "narrow" }))}</span>`).join("");
    let cells = "<span></span>".repeat(m.getUTCDay());   // 1일 앞의 빈칸
    for (let d = 1; d <= days; d++) {
      const k = cal.month.slice(0, 8) + String(d).padStart(2, "0");
      const cls = [sel && k >= sel.from && k <= sel.to ? "in" : "", sel && (k === sel.from || k === sel.to) ? "end" : "",
        k === max ? "today" : "", practiced.has(k) ? "has" : ""].filter(Boolean).join(" ");
      const tip = practiced.has(k) ? ` title="${esc(t("calPracticed"))}"` : "";
      cells += `<button type="button" data-cal-day="${k}" class="${cls}"${tip}${k < min || k > max ? " disabled" : ""}>${d}</button>`;
    }
    const canPrev = cal.month > min.slice(0, 8) + "01", canNext = cal.month < max.slice(0, 8) + "01";
    return `<div class="st-cal" role="dialog" aria-label="${esc(t("rangecustom"))}">
      <div class="st-cal-head"><button type="button" class="icon-btn" data-cal-nav="-1" aria-label="${esc(t("calPrev"))}"${canPrev ? "" : " disabled"}>‹</button>
        <b>${esc(dateText(cal.month, { year: "numeric", month: "long" }))}</b>
        <button type="button" class="icon-btn" data-cal-nav="1" aria-label="${esc(t("calNext"))}"${canNext ? "" : " disabled"}>›</button></div>
      <div class="st-cal-grid st-cal-week">${heads}</div><div class="st-cal-grid">${cells}</div>
      <p class="st-cal-hint">${esc(t(cal.from ? "calPickEnd" : "calPickStart"))}</p>
      <p class="st-cal-legend"><i aria-hidden="true"></i>${esc(t("calPracticed"))}</p>
      <p class="note">${esc(t("periodNote", { date: dateText(min, { year: "numeric", month: "long", day: "numeric" }) }))}</p></div>`;
  }

  click(e) {
    const inCal = e.target.closest(".st-cal");
    const r = e.target.closest("[data-range]");
    let result = null;
    // 달력 밖을 누르면 달력을 닫음
    if (this.cal && !inCal && !(r && r.dataset.range === "custom")) { this.cal = null; result = "render"; }
    if (r) {
      if (r.dataset.range !== "custom") { this.range = r.dataset.range; this.custom = null; this.cal = null; return "load"; }
      // [기간 설정]: 달력을 열거나 닫음. 기간은 두 날짜를 다 고른 뒤에 바뀜
      if (this.cal) this.cal = null;
      else this.cal = { month: (this.range === "custom" && this.custom ? this.custom.to : localDay()).slice(0, 8) + "01", from: null };
      return "render";
    }
    const nav = e.target.closest("[data-cal-nav]");
    if (nav && this.cal) { this.cal.month = monthAdd(this.cal.month, +nav.dataset.calNav); return "render"; }
    const day = e.target.closest("[data-cal-day]");
    if (day && this.cal) {
      const k = day.dataset.calDay;
      if (!this.cal.from) { this.cal.from = k; return "render"; }
      this.custom = this.cal.from <= k ? { from: this.cal.from, to: k } : { from: k, to: this.cal.from };
      this.range = "custom"; this.cal = null;
      return "load";
    }
    return result;
  }
  /** Esc: 달력이 열려 있으면 달력만 닫고 true */
  escape() { if (!this.cal) return false; this.cal = null; return true; }
}
