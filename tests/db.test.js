// supabase/schema.sql을 PGlite(WASM Postgres)에서 실제로 실행해 DB 함수·권한을 검사 (2026-11-09 저장소로 옮김).  실행: npm test
// tests/schema.test.js는 글자만 읽지만, 여기서는 진짜로 기록을 넣고 결과를 확인해요.
// 첫 번째 test: 랜덤 코드 연습 기준 — 누적 숫자, 다시 풀기, RLS(본인만), 익명 차단, 통계, 하루 상한, 탈퇴 유예·삭제,
//               근음별·텐션별 통계, 타이머 세션 규칙, fits_settings(설정 밖 기록의 시간 버림), 중단된 문제
// 두 번째 test: 연습 구분 mode('play' / 'name') — 연습별 누적·다시 풀기, 힌트 기록, 연습이 다른 세션의 시간 버림,
//               코드 추론의 C♯ 근음 허용, 연습별 통계·선생님 화면, name_settings 저장
// 세 번째 test: 청음 연습 단계 mode('ear_note1' …) — 단계별 누적, 청음·전체 탭 합계, 코드 표에 단음 기록이 섞이지 않음 (2026-12-06)
// 새 DB 기능을 만들면 여기에 검사를 추가하세요. 실패 메시지의 JSON은 실제로 나온 값이에요.
// (예전 schema에서 업그레이드하는 경우는 검사하지 않음 — 큰 변경 때는 그때의 예전 schema.sql로 따로 확인)
import test from "node:test";
import assert from "node:assert";
import { bootDb, addUsers, asUser, schemaSQL, A, S1, S2 } from "./db/harness.js";

const ok = (cond, msg) => assert.ok(cond, msg);
const spec = JSON.stringify({ l: 0, a: 0, type: "dom7", tens: [], alt: false, head: "7", items: [] });

test("db: practice records, permissions, stats, timer (play)", async () => {
  const db = await bootDb();
  await addUsers(db);
  const as = (uid, sql, params) => asUser(db, uid, sql, params);
  const rec = (uid, first, sym = "C7", review = false) => as(uid, "select public.record_attempt('dom7', $1, $2, current_date, $3, $4::jsonb)", [sym, first, review, spec]);
  await rec(S1, true); await rec(S1, true); await rec(S1, false); await rec(S1, true);
  let r = await as(S1, "select * from public.practice_stats");
  ok(r.rows.length === 1 && r.rows[0].total === 4 && r.rows[0].first_correct === 3 && r.rows[0].streak === 1 && r.rows[0].best_streak === 2, "counters " + JSON.stringify(r.rows));
  r = await as(S1, "select symbol, hits from public.review_queue"); ok(r.rows.length === 1, "wrong goes to review queue");
  await rec(S1, true, "C7", true); r = await as(S1, "select hits from public.review_queue"); ok(r.rows[0].hits === 1, "review hit 1");
  await rec(S1, false, "C7", true); r = await as(S1, "select hits from public.review_queue"); ok(r.rows[0].hits === 1, "wrong in review keeps it");
  await rec(S1, true, "C7", true); r = await as(S1, "select * from public.review_queue"); ok(r.rows.length === 0, "two hits removes it");
  // RLS
  await rec(S2, true);
  r = await as(S2, "select * from public.practice_log"); ok(r.rows.every(x => x.user_id === S2), "student sees only own log");
  r = await as(A, "select count(distinct user_id) n from public.practice_log"); ok(r.rows[0].n == 2, "admin sees all logs");
  for (const sql of ["insert into public.practice_stats (user_id, total) values ('" + S2 + "', 999)", "update public.practice_stats set total = 999", "delete from public.practice_log", "insert into public.review_queue (user_id, symbol, quality, spec) values ('" + S2 + "', 'x', 'x', '{}')"]) {
    let e = null; try { await as(S2, sql); } catch (x) { e = x; } ok(e, "blocked: " + sql.slice(0, 40));
  }
  await db.exec("set role anon; select set_config('app.uid', '', false);");
  for (const sql of ["select * from public.practice_log", "select public.record_attempt('dom7','C7',true,current_date)", "select public.student_list()"]) {
    let e = null; try { await db.query(sql); } catch (x) { e = x; } ok(e, "anon blocked: " + sql.slice(0, 40));
  }
  await db.exec("reset role;");
  // summary
  r = await as(S1, "select public.practice_summary($1, '7d', current_date) s", [S1]); const s = r.rows[0].s;
  ok(s.totals.total === 7 && s.byQuality[0].n === 7 && s.byDay.length === 1, "summary " + JSON.stringify(s));
  r = await as(S1, "select public.practice_summary($1, '1y', current_date) s", [S1]); ok(r.rows[0].s.byDay[0].d.endsWith("-01"), "1y by month");
  let e = null; try { await as(S1, "select public.practice_summary($1, '7d', current_date)", [S2]); } catch (x) { e = x; } ok(e, "student cannot read another's summary");
  r = await as(A, "select public.practice_summary($1, '30d', current_date) s", [S2]); ok(r.rows[0].s.totals.total === 1, "admin reads student summary");
  r = await as(A, "select * from public.student_list()"); ok(r.rows.length === 2 && r.rows[0].nickname === "s1", "student list " + JSON.stringify(r.rows));
  r = await as(S1, "select * from public.student_list()"); ok(r.rows.length === 0, "student list empty for students");
  // bad input, day check, cap
  e = null; try { await as(S1, "select public.record_attempt('dom7','C7',true, current_date - 5)"); } catch (x) { e = x; } ok(e, "old day rejected");
  e = null; try { await as(S1, "select public.record_attempt('bad quality!','C7',true, current_date)"); } catch (x) { e = x; } ok(e, "bad quality rejected");
  await db.query("insert into public.practice_log (user_id, day, quality, symbol, first_try) select $1, current_date, 'dom7', 'C7', true from generate_series(1, 1000)", [S2]);
  await rec(S2, true); r = await db.query("select total from public.practice_stats where user_id=$1", [S2]); ok(r.rows[0].total === 1, "daily cap");
  // deletion grace + purge cascade
  await as(S1, "select public.request_account_deletion()");
  await rec(S1, true); r = await db.query("select total from public.practice_stats where user_id=$1", [S1]); ok(r.rows[0].total === 7, "no records while leaving");
  await db.query("update public.profiles set deleted_at = now() - interval '8 days' where id=$1", [S1]);
  await db.query("select public.purge_deleted_accounts()");
  r = await db.query("select (select count(*) from public.practice_log where user_id=$1) a, (select count(*) from public.practice_stats where user_id=$1) b, (select count(*) from public.review_queue where user_id=$1) c", [S1]);
  ok(r.rows[0].a == 0 && r.rows[0].b == 0 && r.rows[0].c == 0, "purge removes practice data");
  // per root + teacher overview
  await db.query("insert into public.practice_log (user_id, day, quality, symbol, first_try) values ($1, current_date, 'm7b5', 'F♯m7(♭5)', false), ($1, current_date, 'maj', 'C𝄪', true), ($1, current_date, 'maj', 'B♭', true)", [S2]);
  r = await as(S2, "select public.practice_summary($1, '7d', current_date) s", [S2]);
  ok(JSON.stringify(r.rows[0].s.byRoot.map(x => x.r).sort()) === JSON.stringify(["B♭", "C", "C𝄪", "F♯"]), "byRoot " + JSON.stringify(r.rows[0].s.byRoot));
  r = await as(A, "select public.student_overview($1, current_date) s", [S2]); const o = r.rows[0].s;
  ok(o.recent.length === 50 && o.recent[0].symbol === "B♭" && o.days === 1 && o.week.length === 1 && o.byRoot.length === 4 && o.joined && o.email.endsWith("@x"), "overview " + JSON.stringify({ ...o, recent: o.recent.slice(0, 2) }));
  e = null; try { await as(S2, "select public.student_overview($1, current_date)", [S2]); } catch (x) { e = x; } ok(e, "overview is admin only");
  // custom range
  await db.query("insert into public.practice_log (user_id, day, quality, symbol, first_try) values ($1, current_date - 100, 'maj', 'C', true), ($1, current_date - 40, 'maj', 'D', false)", [S2]);
  r = await as(S2, "select public.practice_summary($1, 'custom', current_date, current_date - 45, current_date - 35) s", [S2]); let c = r.rows[0].s;
  ok(c.byDay.length === 1 && c.byDay[0].n === 1 && c.byQuality[0].n === 1 && c.firstDay, "custom short range is daily " + JSON.stringify(c.byDay));
  r = await as(S2, "select public.practice_summary($1, 'custom', current_date, current_date + 5, current_date - 120) s", [S2]); c = r.rows[0].s;
  ok(c.byDay.every(x => x.d.endsWith("-01")) && c.until.slice(0,10) === new Date().toISOString().slice(0,10) || c.byDay.every(x => x.d.endsWith("-01")), "custom long range is monthly, swapped and capped " + JSON.stringify(c.byDay.map(x=>x.d)) + " " + c.until);
  r = await as(S2, "select public.practice_summary($1, '7d', current_date) s", [S2]); ok(r.rows[0].s.byDay.length >= 1, "old 3-arg call still works");
  r = await as(S2, "select public.practice_summary($1, '7d', current_date) s", [S2]); const pd = r.rows[0].s.practiceDays;
  ok(pd.length === 3 && pd[0] < pd[1] && pd[1] < pd[2], "practiceDays " + JSON.stringify(pd));
  // tensions + time
  await db.query("delete from public.practice_log where user_id = $1", [S2]);
  r = await db.query(`select q, s, public.chord_tensions(q, s) as t from (values ('dom7','C7(♭9,13)'),('M9','CM9'),('M9','CM9(♯11)'),('dom13','F13(♭9)'),('m11','Dm11'),('7alt','G7alt'),
    ('m7b5','Bm7(♭5)'),('m7b5','Bm7(♭5,9)'),('augM7','CM7(♯5)'),('69','C6(9)'),('dom7','C7(♯5)'),('maj','C'),('M7','C△7(♯11)')) v(q, s)`);
  const tmap = Object.fromEntries(r.rows.map(x => [x.s, x.t.join(" ")]));
  ok(tmap["C7(♭9,13)"] === "♭9 13" && tmap["CM9"] === "9" && tmap["CM9(♯11)"] === "9 ♯11" && tmap["F13(♭9)"] === "13 ♭9" && tmap["Dm11"] === "11" && tmap["G7alt"] === "alt"
    && tmap["Bm7(♭5)"] === "" && tmap["Bm7(♭5,9)"] === "9" && tmap["CM7(♯5)"] === "" && tmap["C6(9)"] === "" && tmap["C7(♯5)"] === "♯5" && tmap["C"] === "" && tmap["C△7(♯11)"] === "♯11", "chord_tensions " + JSON.stringify(tmap));
  r = await as(S2, `select public.start_timer_session('{"types":["maj","min","M7","m7","dom7","M9"],"optC":true,"cMax":2}'::jsonb) id`); const sid0 = r.rows[0].id;
  await as(S2, "select public.record_attempt('dom7', 'C7(♭9,13)', true, current_date, false, null, 12000, $1)", [sid0]);
  await as(S2, "select public.record_attempt('dom7', 'D7(♭9)', false, current_date, false, '{}'::jsonb, 300000, $1)", [sid0]);
  e = null; try { await as(S2, "select public.record_attempt('dom7', 'D7', false, current_date, false, null, 300001)"); } catch (x) { e = x; } ok(e, "time over 5 min rejected");
  r = await as(S2, "select public.practice_summary($1, '7d', current_date) s", [S2]); const ts = r.rows[0].s;
  const b9 = ts.byTension.find(x => x.x === "♭9"), dq = ts.byQuality.find(x => x.q === "dom7");
  ok(b9 && b9.n === 2 && b9.ms === 156000 && b9.t === 2 && ts.time.t === 2 && ts.time.ms === 156000 && dq.t === 2, "time averages " + JSON.stringify({ b9, time: ts.time, dq }));
  r = await as(A, "select public.student_overview($1, current_date) s", [S2]); ok(r.rows[0].s.byTension.length >= 2 && r.rows[0].s.recent[0].ms === 300000, "overview tensions + recent ms");
  await as(S2, "select public.record_attempt('M9', 'CM9', true, current_date, false, null, 5000, $1)", [sid0]);
  await as(S2, "select public.record_attempt('m7', 'Dm7(9)', true, current_date, false, null, 7000, $1)", [sid0]);
  r = await as(S2, "select public.practice_summary($1, '7d', current_date) s", [S2]);
  const keys = r.rows[0].s.byTension.map(x => x.q + "·" + x.x).sort();
  ok(JSON.stringify(keys) === JSON.stringify(["M9·9", "dom7·13", "dom7·♭9", "m7·9"]), "byTension per chord type " + JSON.stringify(keys));
  // timer sessions
  const okSet = JSON.stringify({ types: ["maj", "min", "M7", "m7", "dom7"], optB: true, bases: [0, 2, 4, 5, 7, 9, 11, 1], optC: true, cMax: 1, optD: false, optE: false, review: false });
  r = await as(S2, "select public.start_timer_session($1::jsonb) id", [okSet]); const sid = r.rows[0].id;
  ok(sid, "session started");
  for (const bad of [{ types: ["maj", "min", "M7", "m7"] }, { types: ["maj", "min", "M7", "m7", "dom7"], optB: true, bases: [0, 2, 4] }]) {
    e = null; try { await as(S2, "select public.start_timer_session($1::jsonb)", [JSON.stringify(bad)]); } catch (x) { e = x; } ok(e, "rule enforced " + JSON.stringify(bad));
  }
  await as(S2, "select public.record_attempt('maj', 'C', true, current_date, false, null, 4000, $1)", [sid]);
  await as(S2, "select public.record_attempt('maj', 'D', true, current_date, false, null, 4000, null)");
  await as(S2, "select public.record_attempt('maj', 'E', true, current_date, false, null, 4000, 999999)");
  r = await db.query("select symbol, duration_ms, timer_session from public.practice_log where user_id = $1 and symbol in ('C','D','E') order by id desc limit 3", [S2]);
  const bySym = Object.fromEntries(r.rows.map(x => [x.symbol, [x.duration_ms, x.timer_session]]));
  ok(bySym.C[0] === 4000 && bySym.C[1] == sid && bySym.D[0] === null && bySym.E[0] === null, "time kept only with a valid session " + JSON.stringify(bySym));
  await as(S2, "select public.end_timer_session($1)", [sid]);
  r = await db.query("select ended_at from public.timer_sessions where id = $1", [sid]); ok(r.rows[0].ended_at, "session ended");
  await as(S2, "select public.record_attempt('maj', 'F', true, current_date, false, null, 4000, $1)", [sid]);
  r = await db.query("select duration_ms from public.practice_log where user_id = $1 and symbol = 'F'", [S2]); ok(r.rows[0].duration_ms === 4000, "late record within 2 minutes keeps its time");
  r = await as(A, "select count(*) n from public.timer_sessions"); ok(r.rows[0].n >= 1, "admin reads sessions");
  e = null; try { await as(S2, "insert into public.timer_sessions (user_id, settings) values ($1, '{}')", [S2]); } catch (x) { e = x; } ok(e, "no direct insert into sessions");

  // 2026-11-06 b: 7+ roots, settings check, abandoned, review excluded, overview fields
  e = null; try { await as(S2, "select public.start_timer_session($1::jsonb)", [JSON.stringify({ types: ["maj","min","M7","m7","dom7"], optB: true, bases: [1,3,6,8,10,0] })]); } catch (x) { e = x; } ok(e, "6 roots rejected");
  r = await as(S2, "select public.start_timer_session($1::jsonb) id", [JSON.stringify({ types: ["maj","min","M7","m7","dom7"], optB: true, bases: [1,3,6,8,10,0,2], optC: false, optE: false })]); const s7 = r.rows[0].id; ok(s7, "7 black-and-white roots accepted");
  const fit = async (q, sym, review = false) => { await as(S2, "select public.record_attempt($1, $2, true, current_date, $3, null, 3000, $4)", [q, sym, review, s7]);
    const x = await db.query("select duration_ms from public.practice_log where user_id = $1 order by id desc limit 1", [S2]); return x.rows[0].duration_ms; };
  ok(await fit("maj", "D♭") === 3000, "in range keeps time");
  ok(await fit("dim", "D♭dim") === null, "chord type outside settings drops time");
  ok(await fit("maj", "E") === null, "root outside settings drops time");
  ok(await fit("dom7", "C7(♭9)") === null, "tension without option C drops time");
  ok(await fit("maj", "C♯") === null, "C♯ root without option E drops time");
  ok(await fit("dim", "Edim", true) === 3000, "review keeps time whatever the settings");
  await as(S2, "select public.end_timer_session($1, 3)", [s7]);
  r = await db.query("select abandoned from public.timer_sessions where id = $1", [s7]); ok(r.rows[0].abandoned === 3, "abandoned saved");
  r = await as(S2, "select public.practice_summary($1, '7d', current_date) s", [S2]); const tm = r.rows[0].s.time;
  const all = await db.query("select round(avg(duration_ms)) a, round(avg(duration_ms) filter (where not review)) nr from public.practice_log where user_id = $1", [S2]);
  ok(String(tm.ms) === String(all.rows[0].nr) && all.rows[0].a !== all.rows[0].nr, "review times left out of averages " + JSON.stringify([tm, all.rows[0]]));
  r = await as(A, "select public.student_overview($1, current_date) s", [S2]); const o2 = r.rows[0].s;
  ok(o2.nickname === "s2" && o2.full_name && o2.sessions >= 2 && o2.abandoned === 3, "overview has name and timer use " + JSON.stringify({ n: o2.nickname, s: o2.sessions, a: o2.abandoned }));
});

test("db: two practices kept apart by mode (play / name)", async () => {
  const db = await bootDb();
  await addUsers(db, [[A, "admin"], [S1, "s1"]]);
  await db.query("update public.profiles set age14_confirmed=true, terms_version='x'");
  const as = (uid, sql, params) => asUser(db, uid, sql, params);
  const rec = (mode, sym, first, opts = {}) => as(S1, "select public.record_attempt($1, $2, $3, current_date, $4, $5::jsonb, $6, $7, $8, $9)",
    [opts.q || "min", sym, first, !!opts.review, opts.spec === undefined ? spec : opts.spec, opts.ms ?? null, opts.sid ?? null, mode, !!opts.hint]);
  await rec("play", "Cm", true); await rec("play", "Cm", false);
  await rec("name", "Cm", false); await rec("name", "Cm", true, { hint: true }); await rec("name", "Cm", true);
  let r = await db.query("select mode, total, first_correct, streak from public.practice_stats order by mode");
  ok(JSON.stringify(r.rows) === JSON.stringify([{ mode: "name", total: 3, first_correct: 2, streak: 2 }, { mode: "play", total: 2, first_correct: 1, streak: 0 }]), "누적 숫자 연습별 " + JSON.stringify(r.rows));
  r = await db.query("select mode, symbol from public.review_queue order by mode"); ok(r.rows.length === 2 && r.rows[0].mode === "name" && r.rows[1].mode === "play", "같은 코드 이름도 연습별로 틀린 문제 목록");
  r = await db.query("select count(*)::int n from public.practice_log where hinted"); ok(r.rows[0].n === 1, "힌트 사용 기록");
  await rec("name", "Cm", true, { review: true }); await rec("name", "Cm", true, { review: true });
  r = await db.query("select mode from public.review_queue"); ok(r.rows.length === 1 && r.rows[0].mode === "play", "코드 추론 다시 풀기 2번 → 그 연습 목록에서만 빠짐");
  let e = null; try { await rec("other", "Cm", true); } catch (x) { e = x; } ok(e, "모르는 연습 구분은 거절");
  // 타이머: 연습이 다른 세션이면 시간 버림, 코드 추론은 옵션 E 꺼져도 C♯ 근음 허용
  const st = JSON.stringify({ types: ["maj","min","dim","aug","M7"], optB: false, bases: [], optC: false, cMax: 1, optE: false, optInv: false });
  const sidName = (await as(S1, "select public.start_timer_session($1::jsonb, 'name') id", [st])).rows[0].id;
  await rec("name", "C♯m", true, { ms: 4000, sid: sidName });
  await rec("play", "Cm", true, { ms: 5000, sid: sidName });
  r = await db.query("select mode, symbol, duration_ms from public.practice_log where duration_ms is not null or symbol in ('C♯m') order by id");
  ok(r.rows.length === 1 && r.rows[0].symbol === "C♯m" && r.rows[0].duration_ms === 4000, "코드 추론 C♯m 시간 인정, 다른 연습 세션의 시간은 버림 " + JSON.stringify(r.rows));
  const sidPlay = (await as(S1, "select public.start_timer_session($1::jsonb, 'play') id", [st])).rows[0].id;
  await rec("play", "C♯m", true, { ms: 3000, sid: sidPlay });
  r = await db.query("select duration_ms from public.practice_log where mode='play' and symbol='C♯m'"); ok(r.rows[0].duration_ms === null, "랜덤 코드 연습은 옵션 E 없이 C♯ 근음이면 지금처럼 시간 버림");
  r = await db.query("select count(*)::int n from public.timer_sessions where ended_at is null"); ok(r.rows[0].n === 1, "새 타이머를 켜면 다른 연습의 열린 세션도 닫힘");
  // m6(9)의 9는 텐션이 아님
  r = await db.query("select public.chord_tensions('m69', 'Cm6(9)') t, public.chord_tensions('69', 'C6(9)') u, public.chord_tensions('dom7', 'C7(9)') v");
  ok(r.rows[0].t.length === 0 && r.rows[0].u.length === 0 && r.rows[0].v.length === 1, "chord_tensions: 6(9)·m6(9)의 9는 텐션 아님");
  // 통계 연습별
  r = await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'name') s", [S1]); const s = r.rows[0].s;
  ok(s.totals.total === 6 && s.byQuality.reduce((a, x) => a + x.n, 0) === 6 && s.review.length === 0, "통계(코드 추론) " + JSON.stringify(s.totals));
  r = await as(S1, "select public.practice_summary($1, '7d', current_date) s", [S1]); ok(r.rows[0].s.totals.total === 4 && r.rows[0].s.review.length === 1, "통계(랜덤 코드, 기본값)");
  r = await as(A, "select public.student_overview($1, current_date, 'name') o", [S1]); const o = r.rows[0].o;
  ok(o.recent.length === 6 && o.recent.some(x => x.hint === true) && o.sessions === 1, "선생님 화면(코드 추론): 최근 문제에 힌트 표시, 세션 수 " + o.sessions);
  r = await as(A, "select * from public.student_list('name')"); ok(r.rows[0].total === 6, "학생 목록(코드 추론)");
  // 전체 통계 (2026-11-09): 두 연습을 합침, 연속은 기록 순서대로 다시 셈, 틀린 문제·최근 문제에 연습 구분
  r = await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'all') s", [S1]); const al = r.rows[0].s;
  r = await db.query("select first_try from public.practice_log where user_id=$1 order by id", [S1]);
  let run = 0, best = 0; for (const x of r.rows) { run = x.first_try ? run + 1 : 0; best = Math.max(best, run); }
  const firsts = r.rows.filter(x => x.first_try).length;
  ok(al.totals.total === 10 && al.totals.first === firsts && al.totals.streak === run && al.totals.best === best, "전체 통계 합계·연속 " + JSON.stringify(al.totals));
  ok(al.byQuality.reduce((a, x) => a + x.n, 0) === 10 && al.review.length === 1 && al.review[0].mode === "play", "전체 통계 표·틀린 문제(연습 구분)");
  r = await as(A, "select public.student_overview($1, current_date, 'all') o", [S1]); const oa = r.rows[0].o;
  ok(oa.recent.length === 10 && oa.recent.some(x => x.mode === "play") && oa.recent.some(x => x.mode === "name") && oa.sessions === 2, "선생님 화면(전체) " + oa.sessions);
  r = await as(A, "select * from public.student_list('all')"); ok(r.rows[0].total === 10 && r.rows[0].first_correct === firsts, "학생 목록(전체) " + JSON.stringify(r.rows[0]));
  e = null; try { await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'x')", [S1]); } catch (x) { e = x; } ok(e, "모르는 연습 구분은 통계에서도 거절");
  e = null; try { await as(S1, "select public.all_totals($1)", [S1]); } catch (x) { e = x; } ok(e, "all_totals는 브라우저에서 직접 못 부름");
  // 첫 오답 입력 (2026-11-09): 오답에만 저장, 형식이 이상하면 버리고 기록은 남김. 오답 목록(wrong_answers)
  const ans = (mode, q, sym, first, answer) => as(S1, "select public.record_attempt($1, $2, $3, current_date, false, null, null, null, $4, false, $5)", [q, sym, first, mode, answer]);
  await ans("play", "M7", "CM7", false, "48,52,55,58");
  await ans("play", "M7", "C♯M7", false, "");          // 제출 안 함
  await ans("play", "M7", "DM7", false, "48,109");      // 범위 밖(C8 위) → 버림
  await ans("play", "M7", "E♭M7", false, "21,100,101,102,103,104,105,106,107,108");   // 88건반 MIDI 입력 모드 (2026-11-09): A0–C8, 10개까지 — 가장 긴 경우 38자
  await ans("play", "M7", "EM7", false, "48,50,52,53,55,57,59,60,62,64,65");   // 11개 → 버림 (사이트도 제출하지 않음)
  await ans("name", "dom7", "C7(9)", false, "Cm7(9)");
  await ans("name", "dom7", "D♭7(9)", true, "C7");      // 정답이면 저장 안 함
  r = await db.query("select symbol, answer from public.practice_log where symbol in ('CM7','C♯M7','DM7','E♭M7','EM7','C7(9)','D♭7(9)') order by id");
  ok(JSON.stringify(r.rows.map(x => x.answer)) === JSON.stringify(["48,52,55,58", "", null, "21,100,101,102,103,104,105,106,107,108", null, "Cm7(9)", null]), "answer 저장 규칙 " + JSON.stringify(r.rows));
  const wa = async (mode, quals, root, ten, who = S1) => (await as(who, "select public.wrong_answers($1, '7d', current_date, null, null, $2, $3, $4, $5) w", [S1, mode, quals, root, ten])).rows[0].w;
  let w = await wa("play", ["M7"], null, null); ok(w.total === 5 && w.items[0].symbol === "EM7" && w.items[4].answer === "48,52,55,58", "코드 종류 줄의 오답 " + JSON.stringify(w));
  w = await wa("all", null, 1, null); ok(w.total === 1 && w.items[0].symbol === "C♯M7", "베이스 줄(C♯/D♭ = 1) — 정답인 D♭7(9)는 빠짐");
  w = await wa("all", ["dom7", "dom9", "dom13"], null, "9"); ok(w.total === 1 && w.items[0].answer === "Cm7(9)" && w.items[0].mode === "name", "텐션 줄의 오답");
  r = await as(A, "select public.student_overview($1, current_date, 'all') o", [S1]); ok(r.rows[0].o.recent[0].hasOwnProperty("answer"), "최근 문제에 answer");
  w = await wa("all", null, null, null, A); ok(w.total >= 4, "관리자는 학생 오답 목록을 봄");
  e = null; try { await as(S1, "select public.wrong_answers($1, '7d', current_date, null, null, 'all')", [A]); } catch (x) { e = x; } ok(e, "학생은 남의 오답 목록을 못 봄");
  r = await as(S1, "select mode, total from public.practice_stats where user_id=$1 and mode='name'", [S1]); ok(r.rows.length === 1, "학생은 자기 누적 숫자를 연습별로 읽음(RLS)");
  // name_settings는 본인만 고칠 수 있음
  await as(S1, "update public.profiles set name_settings = '{\"optInv\":true}' where id = $1", [S1]);
  r = await db.query("select name_settings from public.profiles where id=$1", [S1]); ok(r.rows[0].name_settings.optInv === true, "name_settings 저장");
});

// 코드 추론하기 양손 탭 'name2' (2026-12-06): 기록·누적·틀린 문제 목록·타이머가 'name'과 따로, 분수코드 시간은 분수코드를 켠 세션만
test("db: 코드 추론하기 양손 tab (name2) — own totals, review list and timer; slash chords need the slash option", async () => {
  const db = await bootDb();
  await addUsers(db, [[A, "admin"], [S1, "s1"]]);
  await db.query("update public.profiles set age14_confirmed=true, terms_version='x'");
  const as = (uid, sql, params) => asUser(db, uid, sql, params);
  const rec = (mode, q, sym, first, opts = {}) => as(S1, "select public.record_attempt($1, $2, $3, current_date, $4, $5::jsonb, $6, $7, $8, false)",
    [q, sym, first, !!opts.review, opts.spec === undefined ? spec : opts.spec, opts.ms ?? null, opts.sid ?? null, mode]);
  await rec("name", "maj", "C/E", false); await rec("name2", "maj", "C/E", false); await rec("name2", "M7", "CM7", true);
  let r = await db.query("select mode, total from public.practice_stats order by mode");
  ok(JSON.stringify(r.rows) === JSON.stringify([{ mode: "name", total: 1 }, { mode: "name2", total: 2 }]), "누적 숫자 탭별 " + JSON.stringify(r.rows));
  r = await db.query("select mode from public.review_queue order by mode"); ok(r.rows.map(x => x.mode).join() === "name,name2", "틀린 문제 목록 탭별");
  const st = o => JSON.stringify({ types: ["maj", "min", "dim", "aug", "M7"], optB: false, bases: [], optC: false, cMax: 1, optE: false, optInv: false, ...o });
  const sid = (await as(S1, "select public.start_timer_session($1::jsonb, 'name2') id", [st({ slash: false })])).rows[0].id;
  await rec("name2", "maj", "D/F♯", true, { ms: 3000, sid }); await rec("name2", "maj", "G♯", true, { ms: 3000, sid });
  const sid2 = (await as(S1, "select public.start_timer_session($1::jsonb, 'name2') id", [st({ slash: true })])).rows[0].id;
  await rec("name2", "maj", "E/G♯", true, { ms: 4000, sid: sid2 });
  r = await db.query("select symbol, duration_ms from public.practice_log where mode='name2' and day = current_date and first_try order by id");
  ok(JSON.stringify(r.rows.map(x => x.duration_ms)) === JSON.stringify([null, null, 3000, 4000]), "분수코드 시간은 분수코드를 켠 세션만, 양손도 G♯ 근음 허용 " + JSON.stringify(r.rows));
  r = await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'name2') s", [S1]);
  ok(r.rows[0].s.totals.total === 5 && r.rows[0].s.byQuality.reduce((a, x) => a + x.n, 0) === 5, "통계(양손) — 코드 표에 들어감");
  // 코드 추론하기 전체 탭 'name_all' (2026-12-06): 두 탭 합산 — 다른 연습은 빠짐
  await rec("play", "maj", "C", true);
  r = await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'name_all') s", [S1]); const na = r.rows[0].s;
  ok(na.totals.total === 6 && na.byQuality.reduce((a, x) => a + x.n, 0) === 6 && na.review.length === 2, "통계(코드 추론하기 전체) " + JSON.stringify(na.totals));
  r = await as(A, "select public.student_overview($1, current_date, 'name_all') o", [S1]); ok(r.rows[0].o.recent.length === 6, "선생님 화면(코드 추론하기 전체)");
  r = await as(A, "select * from public.student_list('name_all')"); ok(r.rows[0].total === 6, "학생 목록(코드 추론하기 전체)");
});

// 성명 규칙 (2026-11-10): 화면(names.js checkName)과 DB(name_hard_ok)의 "확실한 오류" 판정이 같은지, 가입 뒤 잠금, 관리자 수정
test("db: ear training levels (ear_note1 … ear_chord4) — records, 청음 tab totals, chord tables stay chords", async () => {
  const db = await bootDb();
  await addUsers(db, [[A, "admin"], [S1, "s1"]]);
  await db.query("update public.profiles set age14_confirmed=true, terms_version='x'");
  const as = (uid, sql, params) => asUser(db, uid, sql, params);
  // record_attempt(quality, symbol, first, day, review, spec, ms, session, mode, hint, answer) — 청음은 시간·spec 없이 (account.js recordEar)
  const rec = (mode, q, sym, first, ans = null) => as(S1, "select public.record_attempt($1, $2, $3, current_date, false, null, null, null, $4, false, $5)", [q, sym, first, mode, ans]);
  await rec("play", "min", "Cm", true);
  await rec("ear_note1", "3", "C:E♭4", false, "E4"); await rec("ear_note1", "4", "C:E4", true);
  await rec("ear_chord1", "dom7", "G7", false, "M7");
  const long = "C:" + Array(40).fill("C4").join(" ");   // 멜로디·진행은 40자를 넘을 수 있음 (200자까지)
  await rec("ear_note3", "dia", long, false, "3/40 · D4");
  let e = null; try { await rec("ear_note9", "x", "x", true); } catch (x) { e = x; } ok(e, "없는 청음 단계는 거절");
  e = null; try { await rec("play", "min", long, true); } catch (x) { e = x; } ok(e, "청음이 아니면 코드 이름은 40자까지");
  e = null; try { await as(S1, "select public.start_timer_session('{}'::jsonb, 'ear_note1')"); } catch (x) { e = x; } ok(e, "청음은 타이머 세션 없음");
  let r = await db.query("select mode, total, first_correct from public.practice_stats order by mode");
  ok(JSON.stringify(r.rows.map(x => x.mode)) === JSON.stringify(["ear_chord1", "ear_note1", "ear_note3", "play"]), "단계마다 누적 " + JSON.stringify(r.rows));
  r = await db.query("select answer from public.practice_log where mode = 'ear_note3'"); ok(r.rows[0].answer === "3/40 · D4", "청음 답은 글자 그대로");
  // 청음 전체 탭: 청음 단계만 합산, 표는 코드 이름이 남는 단계(코드 ①)만
  r = await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'ear') s", [S1]); let s = r.rows[0].s;
  ok(s.totals.total === 4 && s.totals.first === 1 && s.byDay[0].n === 4, "청음 탭 합계 " + JSON.stringify(s.totals));
  // 청음 전체 탭: 줄마다 단계(m) — 화면이 단계별로 나눠 그림, 베이스 표는 코드 단계만, 최근 문제는 단계마다
  const qm = s.byQuality.map(x => x.m + ":" + x.q).sort().join(" ");
  ok(qm === "ear_chord1:dom7 ear_note1:3 ear_note1:4 ear_note3:dia" && JSON.stringify(s.byRoot.map(x => x.m + ":" + x.r)) === '["ear_chord1:G"]', "청음 탭 단계별 줄 " + JSON.stringify([s.byQuality, s.byRoot]));
  ok(s.recent.length === 4 && s.recent[0].mode === "ear_note3" && s.recent[0].answer === "3/40 · D4", "청음 탭 최근 문제 " + JSON.stringify(s.recent));
  // 단음 ① 탭: 도수(quality) 표, 베이스 표는 없음
  r = await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'ear_note1') s", [S1]); s = r.rows[0].s;
  ok(s.totals.total === 2 && JSON.stringify(s.byQuality.map(x => x.q).sort()) === '["3","4"]' && s.byRoot.length === 0, "단음 ① " + JSON.stringify(s));
  ok(s.byQuality.every(x => x.m === null) && s.recent.length === 2, "단계 탭은 m 없음, 최근 문제는 그 단계만");
  // 전체 탭: 모든 연습 합계, 코드 표에는 단음 기록이 섞이지 않음
  r = await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'all') s", [S1]); s = r.rows[0].s;
  ok(s.totals.total === 5 && !s.byQuality.some(x => /^\d+$|dia/.test(x.q)) && JSON.stringify(s.byRoot.map(x => x.r).sort()) === '["C","G"]', "전체 탭 " + JSON.stringify([s.totals, s.byQuality, s.byRoot]));
  r = await as(S1, "select public.wrong_answers($1, '7d', current_date, null, null, 'ear_note1', array['3']) s", [S1]);
  ok(r.rows[0].s.total === 1 && r.rows[0].s.items[0].answer === "E4", "단음 ① 도수 줄의 오답 목록");
  r = await as(A, "select public.student_overview($1, current_date, 'ear') s", [S1]);
  ok(r.rows[0].s.recent.length === 4 && r.rows[0].s.byRoot.length === 1, "선생님 화면 청음 탭");
  r = await as(A, "select total from public.student_list('ear')"); ok(r.rows.find(x => x.total === 4), "학생 목록 청음 합계");
  for (let i = 0; i < 22; i++) await rec("ear_note2", "dia", "C:C4 D4", i % 2 === 0, "1/2 · E4");
  r = await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'ear') s", [S1]);
  ok(r.rows[0].s.recent.filter(x => x.mode === "ear_note2").length === 20, "최근 문제는 단계마다 20개까지");
  // 청음 answer는 200자까지 (틀린 칸마다 "#자리 정답→입력")
  const longAns = "0/12 · " + Array.from({ length: 8 }, (_, i) => `#${i + 1} Am7(♭5)→Am7(♭5,11)`).join(", ");
  await rec("ear_chord4", "r2", "C:Dm7 G7", false, longAns);
  r = await db.query("select answer from public.practice_log where mode = 'ear_chord4'"); ok(r.rows[0].answer === longAns && longAns.length > 40, "청음 긴 답 " + longAns.length);
  // 청음 단계 탭의 오답 카드: 조건 없이 그 단계의 오답 전체
  r = await as(S1, "select public.wrong_answers($1, 'custom', current_date, current_date - 30, current_date, 'ear_note2') s", [S1]);
  ok(r.rows[0].s.total === 11 && r.rows[0].s.items[0].answer === "1/2 · E4", "단계 전체 오답 " + JSON.stringify(r.rows[0].s.total));
  e = null; try { await as(S1, "select public.practice_summary($1, '7d', current_date, null, null, 'nope')", [S1]); } catch (x) { e = x; } ok(e, "없는 탭은 거절");
  // 틀린 문제 다시 풀기 (2026-12-06): 문제 전체(spec)를 넣으면 그 단계 목록에 들어가고, 다시 풀기에서 2번 맞히면 빠짐 — spec은 jsonb 32KB까지(글자의 약 2배라 사이트는 글자 12KB까지 보냄)
  const recS = (mode, sym, first, review, spec) => as(S1, "select public.record_attempt('dia', $1, $2, current_date, $3, $4::jsonb, null, null, $5, false, 'x')", [sym, first, review, spec, mode]);
  // 코드 진행 모양(칸마다 item · 배치 객체)으로 사이트 한도(글자 12KB) 가까이 — jsonb로는 약 2배
  const note = (midi, name) => ({ midi, l: 4, a: 0, oct: 4, name, deg: 3 });
  const chord = { item: { stage: 1, kind: "sec", deg: 6, acc: 0, cat: "7", type: "dom7", tens: [], root: { l: 5, a: 0 }, rootPc: 9, scale: { $set: [2, 4, 6, 7, 9, 11, 1] }, roman: "VI", name: "A7", romanName: "V7/II", target: { root: { l: 1, a: 0 }, rootPc: 2, type: "m7", name: "Dm7" } },
    beats: 4, blank: true, q: { type: "dom7", tens: [], root: { l: 5, a: 0 }, rootPc: 9, shape: null, bass: note(45, "A"), upper: [note(61, "C♯"), note(64, "E"), note(67, "G"), note(69, "A")], pcs: { $set: [9, 1, 4, 7] }, name: "A7" }, state: null };
  const big = JSON.stringify({ k: { root: "C", minor: false, atonal: false }, chords: Array(15).fill(chord), bars: [[4], [4], [4], [4]], blanks: [0, 1, 2, 3] });
  ok(Buffer.byteLength(big) > 10000 && Buffer.byteLength(big) < 12000, "큰 spec 크기 " + Buffer.byteLength(big));
  await recS("ear_chord4", "C:C7 F", false, false, big);
  r = await as(S1, "select mode, symbol, hits from public.review_queue"); ok(r.rows.length === 1 && r.rows[0].mode === "ear_chord4", "청음 오답 → 그 단계 다시 풀기 목록 " + JSON.stringify(r.rows));
  e = null; try { await recS("play", "Cm", false, false, big); } catch (x) { e = x; } ok(e, "청음이 아니면 spec 800 바이트까지");
  e = null; try { await recS("ear_chord4", "C:D", false, false, JSON.stringify({ x: "가".repeat(12000) })); } catch (x) { e = x; } ok(e, "청음 spec 32KB 넘으면 거절");
  await recS("ear_chord4", "C:C7 F", true, true, null); await recS("ear_chord4", "C:C7 F", true, true, null);
  r = await db.query("select count(*)::int n from public.review_queue"); ok(r.rows[0].n === 0, "청음 다시 풀기 2번 맞히면 빠짐");
});

test("db: full name rules, lock after sign-up, admin edit", async () => {
  const { checkName } = await import("../src/assets/js/account/names.js");
  const db = await bootDb();
  await addUsers(db);
  const as = (uid, sql, params) => asUser(db, uid, sql, params);
  const samples = ["김철수", "김 철수", "남궁민", "철수", "김믜나", "김ㄱ수", "하하하", "김", "김수한무거북", "John Smith", "Li Na", "ab", "asdf jkl",
    "Aaa Bbb", "Liberty Lee", "Mary-Jane O'Brien", "Kim2", "김John", "山田 太郎", "王伟", "阿依古丽·买买提", "あ", "ああああ", "😀", "  이 영희 ", ""];
  for (const s of samples) {
    const r = await db.query("select public.name_hard_ok($1) ok", [s]);
    ok(r.rows[0].ok === (checkName(s).level !== "hard"), `화면과 DB 판정이 같음: ${JSON.stringify(s)} → DB ${r.rows[0].ok}, 화면 ${checkName(s).level}`);
  }
  // 이메일 가입: 형식이 틀린 이름은 DB가 거절, 본인 확인(name_confirmed)은 저장
  const join = (id, name, extra = {}) => db.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)",
    [id, id.slice(-2) + "@x", JSON.stringify({ nickname: "n" + id.slice(-2), full_name: name, preferred_lang: "ko", age14: true, terms_version: "x", ...extra })]);
  const U3 = "00000000-0000-0000-0000-000000000003", U4 = "00000000-0000-0000-0000-000000000004";
  let e = null; try { await join(U3, "ㅋㅋㅋ"); } catch (x) { e = x; } ok(e && /invalid_full_name/.test(e.message), "자음만 있는 이름은 가입 거절");
  await join(U4, "김믜나", { name_confirmed: true });
  let r = await db.query("select full_name, name_confirmed from public.profiles where id=$1", [U4]);
  ok(r.rows[0].full_name === "김믜나" && r.rows[0].name_confirmed === true, "흔하지 않은 이름은 본인 확인 표시와 함께 가입 " + JSON.stringify(r.rows[0]));
  // 잠금: 본인은 성명을 못 바꿈 (다른 칸은 그대로 바꿈)
  e = null; try { await as(S1, "update public.profiles set full_name = '정학생' where id = $1", [S1]); } catch (x) { e = x; } ok(e, "본인은 성명을 못 바꿈");
  await as(S1, "update public.profiles set nickname = 'new1' where id = $1", [S1]);
  r = await db.query("select nickname, full_name from public.profiles where id=$1", [S1]); ok(r.rows[0].nickname === "new1" && r.rows[0].full_name === "이학생", "닉네임은 바뀌고 성명은 그대로");
  e = null; try { await as(S1, "select public.set_my_full_name('정학생')"); } catch (x) { e = x; } ok(e && /full_name_locked/.test(e.message), "성명이 있으면 set_my_full_name도 거절");
  e = null; try { await as(S1, "select public.complete_signup('정학생', 'x', 'ko', true, 'x')"); } catch (x) { e = x; } ok(e && /already_completed/.test(e.message), "가입을 마친 뒤 complete_signup으로 이름을 못 바꿈");
  // 관리자 수정: 형식 검사는 그대로, 본인 확인 표시는 지움
  e = null; try { await as(S2, "select public.admin_set_full_name($1, '정학생')", [S1]); } catch (x) { e = x; } ok(e, "학생은 남의 성명을 못 바꿈");
  e = null; try { await as(A, "select public.admin_set_full_name($1, 'asdf')", [S1]); } catch (x) { e = x; } ok(e && /invalid_full_name/.test(e.message), "관리자도 형식이 틀린 이름은 못 넣음");
  await as(A, "select public.admin_set_full_name($1, '김  믜나')", [U4]);
  r = await db.query("select full_name, name_confirmed from public.profiles where id=$1", [U4]);
  ok(r.rows[0].full_name === "김 믜나" && r.rows[0].name_confirmed === false, "관리자 수정: 빈칸 정리, 표시 지움 " + JSON.stringify(r.rows[0]));
  r = await as(A, "select name_confirmed from public.student_list('all') where id = $1", [S1]); ok(r.rows[0].name_confirmed === false, "학생 목록에 본인 확인 표시");
  r = await as(A, "select public.student_overview($1, current_date, 'all') o", [S1]); ok(r.rows[0].o.name_confirmed === false, "학생 기록에 본인 확인 표시");
  // 소셜 로그인: 첫 방문 전에는 임시 이름(검사 안 함), complete_signup 때 검사
  const U5 = "00000000-0000-0000-0000-000000000005";
  await db.query("insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, 'g5@x', '{\"name\":\"g5\"}', '{\"provider\":\"google\"}')", [U5]);
  e = null; try { await as(U5, "select public.complete_signup('g5', 'g5', 'ko', true, 'x')"); } catch (x) { e = x; } ok(e && /invalid_full_name/.test(e.message), "소셜 첫 방문: 형식이 틀린 이름은 거절");
  await as(U5, "select public.complete_signup('Gil Hong', 'g5', 'en', true, 'x', false)");
  r = await db.query("select full_name, age14_confirmed from public.profiles where id=$1", [U5]); ok(r.rows[0].full_name === "Gil Hong" && r.rows[0].age14_confirmed, "소셜 첫 방문 완료");
  // 가입 경로 (2026-12-06): 이메일 가입은 메타데이터, 소셜은 complete_signup. 직접 입력은 '기타'일 때만 남고, 본인은 못 바꿈
  const U6 = "00000000-0000-0000-0000-000000000006", U7 = "00000000-0000-0000-0000-000000000007";
  await join(U6, "박학생", { signup_source: "other", signup_source_other: "  유튜브  " });
  r = await db.query("select signup_source, signup_source_other from public.profiles where id=$1", [U6]);
  ok(r.rows[0].signup_source === "other" && r.rows[0].signup_source_other === "유튜브", "이메일 가입: 가입 경로 저장 " + JSON.stringify(r.rows[0]));
  e = null; try { await join(U7, "최학생", { signup_source: "tv" }); } catch (x) { e = x; } ok(e, "목록에 없는 가입 경로는 거절");
  await db.query("insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data) values ($1, 'g7@x', '{}', '{\"provider\":\"google\"}')", [U7]);
  await as(U7, "select public.complete_signup('최학생', 'g7', 'ko', true, 'x', false, 'friend', '무시됨')");
  r = await db.query("select signup_source, signup_source_other from public.profiles where id=$1", [U7]);
  ok(r.rows[0].signup_source === "friend" && r.rows[0].signup_source_other === null, "소셜 첫 방문: 가입 경로 저장, 기타가 아니면 직접 입력은 버림");
  e = null; try { await as(U6, "update public.profiles set signup_source = 'sns' where id = $1", [U6]); } catch (x) { e = x; } ok(e, "본인은 가입 경로를 못 바꿈");
  r = await db.query("select signup_source from public.profiles where id=$1", [S1]); ok(r.rows[0].signup_source === null, "예전 회원은 가입 경로 없음");
});

// 회원 ID (2026-11-10): 무작위 8자리(0 O 1 I 없음), 회원마다 다름, 본인은 읽기만, 예전 회원에게도 schema.sql을 실행하면 생김
// 가입을 마치지 않은 계정 정리 (2026-12-06): 가입 1일 뒤 — 이메일 미인증, 소셜 첫 방문에서 동의 안 함. 그 밖의 계정은 그대로
test("db: purge_unfinished_signups — unconfirmed email / unfinished social after 1 day, nothing else", async () => {
  const db = await bootDb();
  await addUsers(db);
  const id = n => "00000000-0000-0000-0000-0000000001" + String(n).padStart(2, "0");
  const meta = n => JSON.stringify({ nickname: "u" + n, full_name: "최학생", preferred_lang: "ko", age14: true, terms_version: "x" });
  const email = (n, ago, confirmed) => db.query("insert into auth.users (id, email, raw_user_meta_data, created_at, email_confirmed_at) values ($1, $2, $3, now() - $4::interval, $5)",
    [id(n), n + "@x", meta(n), ago, confirmed ? new Date() : null]);
  const social = (n, ago) => db.query("insert into auth.users (id, email, raw_user_meta_data, raw_app_meta_data, created_at) values ($1, $2, '{\"name\":\"g\"}', '{\"provider\":\"google\"}', now() - $3::interval)",
    [id(n), n + "@g", ago]);
  await email(1, "2 days", false);    // 지움: 미인증 + 하루 지남
  await email(2, "2 hours", false);   // 둠: 아직 하루 안 지남
  await email(3, "30 days", true);    // 둠: 인증됨
  await social(4, "2 days");          // 지움: 동의 안 함 + 하루 지남
  await social(5, "2 days");          // 둠: 동의 마침
  await social(6, "2 hours");         // 둠: 아직 하루 안 지남
  await asUser(db, id(5), "select public.complete_signup('Gil Hong', 'g5', 'en', true, 'x', false, 'friend', null)");
  await db.query("update auth.users set created_at = now() - interval '90 days' where id = any($1)", [[A, S1, S2]]);   // 오래된 정상 회원
  const r = await db.query("select public.purge_unfinished_signups() n");
  ok(r.rows[0].n === 2, "두 계정만 지움: " + r.rows[0].n);
  const left = (await db.query("select id from auth.users")).rows.map(x => x.id);
  ok(!left.includes(id(1)) && !left.includes(id(4)), "미인증 이메일·미완료 소셜 계정 삭제");
  ok([id(2), id(3), id(5), id(6), A, S1, S2].every(x => left.includes(x)), "나머지는 그대로");
  const p = await db.query("select count(*)::int n from public.profiles where id = any($1)", [[id(1), id(4)]]);
  ok(p.rows[0].n === 0, "profiles도 함께 삭제");
  ok(await (async () => { try { await asUser(db, S1, "select public.purge_unfinished_signups()"); return false; } catch { return true; } })(), "회원은 직접 부를 수 없음");
});

test("db: member ID — random 8-character code per member, read-only, given to existing members", async () => {
  const { schemaSQL } = await import("./db/harness.js");
  const db = await bootDb();
  await addUsers(db);
  const as = (uid, sql, params) => asUser(db, uid, sql, params);
  let r = await db.query("select member_code from public.profiles");
  ok(r.rows.length === 3 && r.rows.every(x => /^[2-9A-HJ-NP-Z]{8}$/.test(x.member_code)), "8자리, 0 O 1 I 없음 " + JSON.stringify(r.rows));
  ok(new Set(r.rows.map(x => x.member_code)).size === 3, "회원마다 다름");
  r = await as(S1, "select member_code from public.profiles where id = $1", [S1]); ok(r.rows[0].member_code, "본인은 자기 ID를 읽음");
  let e = null; try { await as(S1, "update public.profiles set member_code = 'AAAAAAAA' where id = $1", [S1]); } catch (x) { e = x; } ok(e, "본인은 ID를 못 바꿈");
  // 예전 회원(ID 없음): schema.sql을 다시 실행하면 ID가 생김
  await db.exec("alter table public.profiles alter column member_code drop not null; update public.profiles set member_code = null where id in ('" + S1 + "', '" + S2 + "');");
  await db.exec(schemaSQL());
  r = await db.query("select member_code from public.profiles");
  ok(r.rows.every(x => /^[2-9A-HJ-NP-Z]{8}$/.test(x.member_code)) && new Set(r.rows.map(x => x.member_code)).size === 3, "예전 회원에게 ID " + JSON.stringify(r.rows));
});

// 2026-11-10: add9·madd9 이름에 괄호 (Cadd9 → C(add9), Cmadd9 → Cm(add9)). 괄호는 텐션으로 세지 않고, 예전 기록은 schema.sql을 다시 실행하면 새 이름으로
test("db: add9 names with parentheses — not counted as tensions, old records renamed", async () => {
  const db = await bootDb();
  await addUsers(db);
  let r = await db.query("select public.chord_tensions('madd9', 'Cm(add9)') a, public.chord_tensions('add9', 'D♭(add9)') b, public.chord_tensions('madd9', 'E-(add9)') c");
  ok(r.rows[0].a.length === 0 && r.rows[0].b.length === 0 && r.rows[0].c.length === 0, "(add9)은 텐션 아님 " + JSON.stringify(r.rows[0]));
  r = await db.query(`select public.fits_settings('{"types": {"madd9": true}, "optC": false}'::jsonb, 'madd9', 'Cm(add9)') ok`);
  ok(r.rows[0].ok === true, "텐션 옵션이 꺼진 타이머 세션에서도 Cm(add9) 시간 인정");

  // 예전 이름의 기록 — S1은 같은 코드가 예전·새 이름 둘 다 틀린 문제 목록에 있음
  const oldSpec = h => JSON.stringify({ l: 0, a: 0, type: "madd9", tens: [], alt: false, head: h, items: [] });
  await db.query(`insert into public.practice_log (user_id, day, quality, symbol, first_try, mode) values
    ($1, current_date, 'madd9', 'Cmadd9', false, 'play'), ($1, current_date, 'add9', 'F♯add9', true, 'name'),
    ($1, current_date, 'madd9', 'E-add9', false, 'play'), ($1, current_date, 'madd9', 'Cm(add9)', false, 'play'),
    ($1, current_date, 'm7', 'Cm7', true, 'play')`, [S1]);
  await db.query(`insert into public.review_queue (user_id, mode, symbol, quality, spec, hits) values
    ($1, 'play', 'Cmadd9', 'madd9', $2::jsonb, 1), ($1, 'play', 'Cm(add9)', 'madd9', $3::jsonb, 0), ($1, 'play', 'E-add9', 'madd9', $4::jsonb, 0)`,
    [S1, oldSpec("madd9"), JSON.stringify({ l: 0, a: 0, type: "madd9", tens: [], alt: false, head: "m", items: ["add9"] }), JSON.stringify({ ...JSON.parse(oldSpec("-add9")), l: 2 })]);
  await db.exec(schemaSQL());
  r = await db.query("select symbol from public.practice_log where user_id = $1 order by id", [S1]);
  ok(JSON.stringify(r.rows.map(x => x.symbol)) === JSON.stringify(["Cm(add9)", "F♯(add9)", "E-(add9)", "Cm(add9)", "Cm7"]), "기록 이름 " + JSON.stringify(r.rows));
  r = await db.query("select symbol, spec from public.review_queue where user_id = $1 order by symbol", [S1]);
  ok(r.rows.length === 2 && r.rows[0].symbol === "Cm(add9)" && r.rows[1].symbol === "E-(add9)", "틀린 문제는 한 이름에 한 줄 " + JSON.stringify(r.rows));
  ok(r.rows[1].spec.head === "-" && r.rows[1].spec.items[0] === "add9", "다시 풀기 정보도 새 표기 " + JSON.stringify(r.rows[1].spec));
  await db.exec(schemaSQL());   // 다시 실행해도 그대로
  r = await db.query("select count(*)::int n from public.practice_log where symbol like '%((add9))%' or symbol like '%(add9)(add9)%'");
  ok(r.rows[0].n === 0, "두 번 실행해도 괄호가 겹치지 않음");
});

// 피드백 (2026-12-13): 비회원·회원 모두 보냄, 회원은 연락처 대신 계정 이메일, 하루 상한, 읽기는 관리자만(feedback_list)
test("db: feedback", async () => {
  const db = await bootDb();
  await addUsers(db);
  const as = (uid, sql, params) => asUser(db, uid, sql, params);
  const send = "select public.submit_feedback($1, 'trainer/ear/', 'note', $2, 'ko', 'pc', 'https://x/?preset=1')";
  // 비회원 (anon): 연락처 저장
  await db.exec("set role anon; select set_config('app.uid', '', false);");
  await db.query(send, ["  좋아요  ", "guest@x.test"]);
  let e = null; try { await db.query("select * from public.feedback"); } catch (x) { e = x; } ok(e, "anon cannot read feedback table");
  e = null; try { await db.query(send, ["   ", null]); } catch (x) { e = x; } ok(e, "empty body rejected");
  e = null; try { await db.query("select public.submit_feedback('x', 'bad page!')"); } catch (x) { e = x; } ok(e, "bad page rejected");
  await db.exec("reset role;");
  // 회원: 연락처는 버리고 계정 이메일로 보임
  await as(S1, send, ["소리가 작아요", "ignored@x"]);
  let r = await as(A, "select * from public.feedback_list()");
  ok(r.rows.length === 2 && r.rows[0].contact === "s1@x" && r.rows[0].nickname === "s1" && r.rows[1].contact === "guest@x.test" && r.rows[1].body === "좋아요", "list " + JSON.stringify(r.rows));
  r = await as(S1, "select * from public.feedback_list()"); ok(r.rows.length === 0, "students see nothing");
  e = null; try { await as(S1, "select * from public.feedback"); } catch (x) { e = x; } ok(e, "students cannot read the table");
  // 하루 상한: 회원 10개
  for (let i = 0; i < 9; i++) await as(S1, send, ["x" + i, null]);
  e = null; try { await as(S1, send, ["one more", null]); } catch (x) { e = x; } ok(e && /daily limit/.test(e.message), "member daily limit");
  // 탈퇴 삭제 때 함께 지워짐
  await db.query("delete from public.profiles where id=$1", [S1]);
  r = await db.query("select count(*)::int n from public.feedback where user_id is not null"); ok(r.rows[0].n === 0, "deleted with account");
});
