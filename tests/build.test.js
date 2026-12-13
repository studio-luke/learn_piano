// 빌드(tools/build.js) 검사: 언어별 페이지·입구 페이지·검색엔진용 파일이 제대로 만들어지는지.  실행: npm test
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build, localize, fillFrame, addPreloads, moduleDeps, PAGES, LANGS, SITE, SRC, OLD_HOST, MOVE_SCRIPT, ANALYTICS } from "../tools/build.js";
import * as F from "../src/assets/js/common/frame.js";
import { LOCALIZED, movedTo } from "../src/assets/js/common/sitemap.js";
import ko from "../src/assets/js/i18n/ko.js";
import en from "../src/assets/js/i18n/en.js";

// 임시 폴더에 한 번 만들어 두고 여러 검사에서 씀
const out = await build(fs.mkdtempSync(path.join(os.tmpdir(), "chordoven-build-")));
const read = p => fs.readFileSync(path.join(out, p), "utf8");

test("build: every localized page exists in every language, with its own text", () => {
  for (const l of LANGS) {
    const about = read(`${l}/about.html`);
    assert.match(about, new RegExp(`<html lang="${l === "zh" ? "zh-Hans" : l}" data-page-lang="${l}"`));
    assert.ok(fs.existsSync(path.join(out, l, "index.html")), `${l}/index.html`);
    assert.ok(fs.existsSync(path.join(out, l, "trainer/chords/index.html")), `${l}/trainer/chords/`);
  }
  assert.ok(read("ko/about.html").includes(ko.aboutName));
  assert.ok(read("en/about.html").includes(en.aboutName));
  assert.ok(!read("en/about.html").includes(ko.aboutName));
  assert.ok(read("en/trainer/chords/index.html").includes(`<title>${en.seoTrainerTitle}</title>`));
});

test("build: canonical and hreflang point at every language and the entry page", () => {
  const html = read("ja/trainer/chords/index.html");
  assert.ok(html.includes(`<link rel="canonical" href="${SITE}/ja/trainer/chords/">`));
  for (const l of LANGS) assert.ok(html.includes(`href="${SITE}/${l}/trainer/chords/"`), l);
  assert.ok(html.includes(`hreflang="x-default" href="${SITE}/trainer/chords/"`));
  assert.strictEqual((html.match(/<meta name="description"/g) || []).length, 1);   // 원본 설명은 빠지고 언어별 설명 하나만
});

test("build: old addresses become language entry pages (old shared links keep working)", () => {
  for (const f of ["index.html", "about.html", "trainer/chords/index.html"]) {
    const html = read(f);
    assert.match(html, /location\.replace\("\/" \+ l \+ "\//, f);
    assert.ok(!html.includes("data-page-lang"), f);
  }
  assert.ok(read("trainer/chords/index.html").includes('"/trainer/chords/" + location.search'));   // ?review=1도 그대로 넘김
});

test("build: pages that are not per language are copied as they are (plus header/footer, JS preloads, the old-address and analytics scripts)", () => {
  for (const f of ["mypage.html", "teacher/index.html", "teacher/student.html", "terms.html", "privacy.html", "assets/js/config.js", "favicon.svg"])
    assert.strictEqual(read(f).replace(MOVE_SCRIPT + "\n", "").replace(ANALYTICS + "\n", ""), addPreloads(fillFrame(fs.readFileSync(path.join(SRC, f), "utf8"), null, F), null), f);
});

// 머리글·바닥글을 미리 넣어 두기 (2026-12-13, 화면 밀림 방지)
test("build: every page with a header slot gets the header and footer filled in", () => {
  for (const f of fs.readdirSync(out, { recursive: true }).filter(f => f.endsWith(".html"))) {
    const html = read(f);
    if (!html.includes('id="siteHeader"')) continue;
    assert.ok(!/id="siteHeader"[^>]*><\/header>/.test(html), f + " header");
    assert.ok(html.includes('id="menuBtn"') && html.includes('id="langSel"'), f);
    if (html.includes('id="siteFooter"')) assert.ok(html.includes('id="mailText"'), f + " footer");
  }
  assert.ok(read("ko/trainer/chords/index.html").includes('id="stScore"'));       // data-header="stats"
  assert.ok(read("ko/trainer/ear/index.html").includes('id="stGuestBox"'));       // data-header="guest"
  assert.ok(read("mypage.html").includes('class="linkbtn top-back"'));            // data-header="back"
  assert.ok(read("ko/index.html").includes('<span data-i18n="tagline">' + ko.tagline + "</span>"));   // 언어별 페이지는 문구까지
});

// JS 미리 받기 (2026-12-13)
test("build: module preloads list every imported file once, and only that page's language file", () => {
  for (const f of fs.readdirSync(out, { recursive: true }).filter(f => f.endsWith(".html"))) {
    const links = [...read(f).matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map(m => m[1]);
    assert.strictEqual(new Set(links).size, links.length, f + " duplicates");
    for (const l of links) assert.ok(fs.existsSync(path.join(SRC, l)), f + " " + l);
    const lang = f.split(path.sep)[0];
    const langFiles = links.filter(l => l.startsWith("/assets/js/i18n/") && l !== "/assets/js/i18n/index.js");
    assert.deepStrictEqual(langFiles, LANGS.includes(lang) && links.length ? [`/assets/js/i18n/${lang}.js`] : [], f);
  }
  assert.ok(moduleDeps("/assets/js/pages/ear.js").includes("/assets/js/improv/grammar/util.js"));   // 가장 깊은 6겹째까지
  assert.ok(!moduleDeps("/assets/js/pages/ear.js").includes("/assets/js/pages/ear.js"));
});

test("build: every page sends the old workers.dev address to the same page on the domain", () => {
  const pages = fs.readdirSync(out, { recursive: true }).filter(f => f.endsWith(".html"));
  assert.ok(pages.length >= 8 + PAGES.length * LANGS.length);
  for (const f of pages) {
    const html = read(f);
    assert.strictEqual(html.split(MOVE_SCRIPT).length - 1, 1, f);                      // 딱 한 번
    assert.strictEqual(html.indexOf("<script"), html.indexOf(MOVE_SCRIPT), f);         // 다른 스크립트보다 먼저
    if (f.startsWith("teacher")) assert.ok(!html.includes(ANALYTICS), f);            // 선생님 화면은 통계 없음(주소에 학생 id),
    else {
      assert.strictEqual(html.split(ANALYTICS).length - 1, 1, f);                      // 나머지는 이용 통계 스크립트도 딱 한 번,
      assert.ok(html.indexOf(ANALYTICS + "\n</head>") > 0, f);                         // </head> 바로 앞에
    }
    assert.ok(html.indexOf("charset") < 1024, f);                                     // <meta charset>는 첫 1024바이트 안
  }
  // 실제로 돌려보기: 옛 주소면 경로·?·# 그대로 새 주소로, 미리보기·로컬 주소면 그대로
  const run = href => {
    const u = new URL(href); let moved = null;
    new Function("location", MOVE_SCRIPT.replace(/<\/?script>/g, ""))({ hostname: u.hostname, pathname: u.pathname, search: u.search, hash: u.hash, replace: x => { moved = x; } });
    return moved;
  };
  assert.strictEqual(run(`https://${OLD_HOST}/trainer/chords/?review=1#x`), `${SITE}/trainer/chords/?review=1#x`);
  assert.strictEqual(run(`https://accounts-${OLD_HOST}/ko/`), null);
  assert.strictEqual(run("http://localhost:8766/ko/"), null);
});

test("build: sitemap.xml lists every localized page, robots.txt points to it", () => {
  const xml = read("sitemap.xml");
  assert.strictEqual((xml.match(/<loc>/g) || []).length, PAGES.length * LANGS.length);
  assert.ok(read("robots.txt").includes(`Sitemap: ${SITE}/sitemap.xml`));
});

test("build: the localized page list matches the menu's (sitemap.js LOCALIZED)", () => {
  assert.deepStrictEqual(PAGES.map(p => p.route).sort(), [...LOCALIZED].sort());
});

test("build: every data-i18n element in the source pages gets filled (no nested same tag)", () => {
  for (const page of PAGES) {
    const src = fs.readFileSync(path.join(SRC, page.src), "utf8");
    const html = localize(src, page, "en", { ko, en, ja: en, zh: en });
    for (const [, key] of src.matchAll(/\sdata-i18n="(\w+)"/g)) {
      const filled = new RegExp(`data-i18n="${key}"[^>]*>${en[key].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}<`);
      assert.match(html, filled, `${page.src}: ${key}`);
    }
  }
});

test("404: 404.html is built (not per language, with the old-address and analytics scripts)", () => {
  const html = read("404.html");
  assert.match(html, /noindex/);
  assert.match(html, /pages\/not-found\.js/);
  assert.ok(html.includes(MOVE_SCRIPT) && html.includes(ANALYTICS));
  for (const l of LANGS) assert.ok(!fs.existsSync(path.join(out, l, "404.html")), l);
});

test("404: old chord-improv addresses move to the new pages (language and query kept)", () => {
  assert.strictEqual(movedTo("/ko/trainer/chord-improv/", "?mode=harmony"), "/ko/trainer/random-chord/?mode=harmony");
  assert.strictEqual(movedTo("/en/trainer/chord-improv/", "?mode=prog"), "/en/trainer/chord-progression/?mode=prog");
  assert.strictEqual(movedTo("/trainer/chord-improv", "?ppreset=x"), "/trainer/chord-progression/?ppreset=x");
  assert.strictEqual(movedTo("/ko/trainer/chord-improvise/", ""), null);
  assert.strictEqual(movedTo("/ko/nothing", ""), null);
});
