// 폰 화면 레이아웃 검사 — 랜덤 코드 연습 (/trainer/chords/):  npm run audit -- chords
// 가장 무거운 상태들(괄호가 세로로 쌓인 긴 코드, 그 코드를 틀려 가장 긴 오답 힌트가 뜬 화면, 7alt 정답 확인)에서
// 버튼·건반이 잘리는지 확인해요.
// 그 문제를 만들지 못하면 실패로 셈. 기기 목록·실행 틀은 tests/audit/common.js
import { runAudit, BASE } from "./common.js";

const URL = `${BASE}/ko/trainer/chords/`;   // 한국어판 (npm run audit가 먼저 빌드함)

async function setup(page, state) {
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector(".key");   // 모듈 스크립트가 건반을 그릴 때까지
  await page.waitForTimeout(200);
  // the log-in button is hidden until Supabase is configured; check the header with it shown (long nickname)
  await page.evaluate(() => {
    const b = document.getElementById("accountBtn");
    b.hidden = false; b.classList.add("signed-in");
    document.getElementById("accountLogin").hidden = true;
    const n = document.getElementById("accountName"); n.hidden = false; n.textContent = "가나다라마바사아자차카타파하";
  });
  // 출제 설정은 칩을 '누르지' 않고 원하는 상태로 '맞춤' — 누르기만 하면 처음 설정(practice/settings.js DEFAULTS)이 바뀔 때
  // 켜려던 것이 꺼짐(2026-11-07 기본값 변경 뒤 7이 꺼져 7alt가 안 나왔음, 2026-11-10 고침)
  if (state === "long" || state === "wrong") {
    await setChecks(page, Object.fromEntries((await typeIds(page)).map(id => ["type-" + id, true])));   // 코드 종류 전부
    await setChecks(page, { optC: true, cMax2: true, optD: true });
    if (await page.getAttribute("#advToggle", "aria-expanded") !== "true") await page.click("#advToggle");   // [심화] 펼친 화면으로
    await page.waitForTimeout(400);
    for (let i = 0; i < 3000; i++) {
      const l = await page.getAttribute("#symbol", "aria-label");
      if (l && l.length >= 13 && (await page.$(".stack"))) return state === "wrong" ? makeWrong(page) : true;
      await page.evaluate(nextQuestion);
    }
  } else {
    // 7만 켜고 텐션 허용 → 약 10%가 7alt
    await setChecks(page, Object.fromEntries((await typeIds(page)).map(id => ["type-" + id, id === "dom7"])));
    await setChecks(page, { optC: true });
    await page.waitForTimeout(400);
    for (let i = 0; i < 500; i++) {
      const l = await page.getAttribute("#symbol", "aria-label");
      if (l && l.endsWith("alt")) { await page.evaluate(() => document.getElementById("btnReveal").click()); return true; }
      await page.evaluate(nextQuestion);
    }
  }
  return false;   // 검사하려던 문제를 못 만듦 → 이 상태의 결과는 믿을 수 없음
}

// [다음 문제] — 문제를 수백 번 넘기므로 비회원 하루 문제 수(account/guest-limit.js)를 매번 비워 제한·안내 창에 걸리지 않게
const nextQuestion = () => { localStorage.removeItem("chordoven.guestCount"); document.getElementById("btnNext").click(); };

// C3~B3 건반 누르기 (마우스 pointerdown = 누르는 순간 입력, keyboard.js) 뒤 [제출]
async function pressPcs(page, pcs) {
  await page.evaluate(pcs => {
    for (const pc of pcs) document.querySelector(`.key[data-midi="${48 + pc}"]`)
      .dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: "mouse" }));
    document.getElementById("btnCheck").click();
  }, pcs);
  await page.waitForTimeout(100);
  return page.textContent("#feedback");
}

/**
 * 가장 긴 오답 힌트 만들기 (2026-12-12): 구성음은 하나도 안 누르고(빠진 음 = 필수 구성음 전부) 필요 없는 음만 여러 개.
 * 문제의 구성음은 페이지 밖에서 알 수 없어서, 먼저 C~A(10개)를 눌러 채점한 힌트의 "필요 없는 음"으로 코드 밖 음을 알아냄
 */
async function makeWrong(page) {
  const LET = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pcOf = n => (LET[n[0]] + [...n.slice(1)].reduce((a, c) => a + (c === "♯" ? 1 : c === "♭" ? -1 : c === "𝄪" ? 2 : c === "𝄫" ? -2 : 0), 0) + 12) % 12;
  const first = await pressPcs(page, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const m = first.match(/필요 없는 음: (.+)$/);
  if (!m) return false;
  const outside = m[1].split(", ").map(pcOf).slice(0, 5);
  await page.click("#btnClear");
  const text = await pressPcs(page, outside);
  return /빠진 음: 근음, .+ · 필요 없는 음: /.test(text);
}

/** 출제 설정 카드의 코드 종류 id 목록 (칩의 data-type) */
const typeIds = page => page.$$eval("[data-type]", els => els.map(e => e.dataset.type));

/** 체크 상자들을 원하는 상태로: 지금과 다를 때만 눌러서(change 이벤트로 설정에 반영) 맞춤. { 요소 id: 켜짐 여부 } */
async function setChecks(page, want) {
  await page.evaluate(want => {
    for (const [id, on] of Object.entries(want)) {
      const el = document.getElementById(id);
      if (!el) throw new Error("no #" + id);
      if (el.checked !== on) el.click();
    }
  }, want);
}

runAudit({
  page: "chords",
  states: ["long", "wrong", "alt"],
  setup,
  async check(page, { orient }) {
    await page.evaluate(() => window.scrollTo(0, 0));
    const m = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      const stack = document.querySelector(".stack");
      return {
        overflowX: document.documentElement.scrollWidth - innerWidth, vh: innerHeight,
        symTop: r("#symbol").top,
        // 쌓인 괄호가 그 아래 '보이는' 첫 요소(안내 문구, 정답·오답 상자)를 덮는지. 정답 확인 뒤에는 안내 문구가
        // display:none이라 위치가 0으로 잡혀서(늘 겹침으로 나왔음, 2026-11-10 고침) 보이는 것만 비교
        stackOverHint: stack ? stack.getBoundingClientRect().bottom - Math.min(...["#hint", "#feedback"].map(r).filter(b => b.height > 0).map(b => b.top), Infinity) : -1,
        check: r("#btnCheck").bottom, next: r("#btnNext").bottom, kbBottom: r("#keyboard").bottom,
        barTop: r(".actions").top, whiteKey: r(".key.white").width,
      };
    });
    const issues = [];
    if (m.overflowX > 0) issues.push(`horizontal scroll ${m.overflowX}px`);
    if (m.symTop < 0) issues.push("chord cut off at top");
    if (m.stackOverHint > 2) issues.push("stacked tensions overlap hint");
    if (m.check > m.vh) issues.push(`check button below first screen (${Math.round(m.check - m.vh)}px)`);
    else if (m.next > m.vh) issues.push(`next button below first screen (${Math.round(m.next - m.vh)}px)`);
    if (m.kbBottom > m.vh) issues.push(`keyboard cut off (${Math.round(m.kbBottom - m.vh)}px)`);
    if (orient === "portrait" && m.kbBottom > m.barTop + 1) issues.push("bottom bar covers keyboard");
    return issues;
  },
});
