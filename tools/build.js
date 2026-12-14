// ===== 사이트 만들기 (빌드):  src/ → dist/ =====
// 실행: npm run build   (npm run dev·npm run audit -- <페이지>는 알아서 먼저 실행해요)
//
// 왜 필요한가: 검색엔진(구글 등)이 언어마다 따로 페이지를 찾을 수 있게, 글 페이지를 언어별 주소로 만들어 둬요.
//   src/about.html  →  dist/ko/about.html, dist/en/about.html, dist/ja/about.html, dist/zh/about.html
// 각 페이지에는 그 언어 문구(i18n/*.js)를 HTML에 직접 채워 넣고, 제목·검색 설명, 다른 언어판 주소(hreflang)를 넣어요.
// 원래 주소(/, /about, /trainer/chords/)에는 "언어 고르는 입구"를 둬요: 저장된 언어 → 브라우저 언어 → 영어 순으로 골라 넘겨줌.
// (예전에 공유한 /trainer/chords/ 링크도 이 입구 덕분에 계속 동작해요)
//
// 언어별로 만들지 않는 페이지(마이페이지·선생님 페이지·약관)는 src/ 그대로 복사해요. 이 페이지들은 지금처럼 JS가 문구를 바꿔요.
//
// 직접 고치는 건 항상 src/ 쪽. dist/는 매번 지우고 새로 만들어지므로 고치지 말 것 (git에도 안 올라감).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SRC = path.join(HERE, "..", "src");
export const DIST = path.join(HERE, "..", "dist");

// 사이트 주소 (검색엔진에 알려주는 정식 주소). 도메인을 바꾸면 여기만 고치면 돼요.
export const SITE = "https://chordoven.com";

// 도메인 연결 전에 학생들에게 공유한 옛 주소 (Cloudflare Worker 기본 주소).
// 이 주소로 들어오면 모든 페이지가 SITE의 같은 페이지로 넘겨줌 — 경로·?뒷부분·#뒷부분(로그인 메일 링크의 토큰 등)을 그대로 유지.
// 정확히 이 이름만 비교하므로 브랜치 미리보기 주소(<브랜치>-learn-piano.….workers.dev)와 로컬 서버는 넘겨주지 않음.
// Worker 이름(learn-piano)을 바꾸면 이 주소가 사라지니 바꾸지 말 것.
export const OLD_HOST = "learn-piano.jjtmddlf0505.workers.dev";
export const MOVE_SCRIPT = `<script>if (location.hostname === "${OLD_HOST}") location.replace("${SITE}" + location.pathname + location.search + location.hash);</script>`;

// 이용 통계 (2026-12-11) — Umami·PostHog 두 도구에 같은 이벤트를 보냄. 보내는 쪽은 assets/js/common/track.js, 이벤트 목록은 spec "이용 통계".
// 둘 다 실제 사이트(SITE의 도메인)에서만 수집 — 로컬 서버·미리보기 주소의 연습은 통계에 섞이지 않음.
//   Umami: 페이지 조회도 셈(2026-12-11 — Cloudflare Web Analytics는 이 Worker 사이트에 측정 스크립트가 붙지 않아 켜 둬도 비어 있었음), data-domains로 도메인 제한.
//   PostHog(EU 서버): 공식 로더 + 페이지 로딩이 끝난 뒤 init — 본체(압축 약 136KB)가 첫 화면·피아노 녹음 받기와 겹치지 않게.
//     그 전에 부른 capture는 로더의 대기열에 쌓였다가 보내짐. 쿠키·저장소를 쓰지 않는 cookieless_mode라
//     PostHog 프로젝트 설정에서도 cookieless를 켜 둬야 이벤트가 받아짐. 페이지 조회·떠남(머문 시간)은 셈(2026-12-11), 자동 수집·화면 녹화·설문·히트맵·성능 수집은 끔.
//     JS 오류는 수집(2026-12-14, PostHog Error Tracking) — init 전(페이지 로딩 중)에 난 오류는 early에 모았다가 init 뒤 captureException으로 보냄
//     (첫 화면을 만드는 모듈의 오류가 가장 치명적인데 init이 load 뒤라서).
// 선생님 화면(teacher/)에는 넣지 않음 — 주소에 학생 id(?id=)가 있고 운영자만 씀.
// 관리자로 로그인한 적이 있는 기기(localStorage umami.disabled, account/account.js)는 두 도구 모두 보내지 않음.
// 주소의 # 뒷부분은 두 도구 모두 지움(Umami data-exclude-hash, PostHog before_send) — 로그인·인증 메일 링크가 # 뒤에 로그인 토큰을 붙여 돌아오므로.
// 두 키(website-id, phc_)는 페이지에 그대로 보이는 공개용 키.
const SITE_HOST = new URL(SITE).hostname;
const POSTHOG_LOADER = `!function(t,e){var o,n,p,r;e.__SV||(window.posthog && window.posthog.__loaded)||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}p||((p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",p.onerror=function(){p=null},(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r));var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],Object.defineProperty(u,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e}}),Object.defineProperty(u.people,"toString",{configurable:!0,enumerable:!0,writable:!0,value:function(){return u.toString(1)+".people (stub)"}}),o="sd od ld ad dd pd init Jd Qd qd zd Xd Gc Gd tv Dd ov lv av uv hv dv capture cu getExtension Zd zr Wd Vd calculateEventProperties gv mv register register_once register_for_session unregister unregister_for_session Nd bv getFeatureFlag getFeatureFlagPayload getFeatureFlagResult getAllFeatureFlags isFeatureEnabled reloadFeatureFlags updateFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSurveysLoaded onSessionId getSurveys getActiveMatchingSurveys onActiveMatchingSurveysChanged renderSurvey displaySurvey cancelPendingSurvey canRenderSurvey canRenderSurveyAsync jd Hd wv identify setPersonProperties unsetPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset Sv shutdown setIdentity clearIdentity get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException addExceptionStep captureLog startExceptionAutocapture stopExceptionAutocapture loadToolbar get_property getSessionProperty fv nv createPersonProfile setInternalOrTestUser pv bd md opt_in_capturing opt_out_capturing yd has_opted_in_capturing has_opted_out_capturing get_explicit_consent_status is_capturing clear_opt_in_out_capturing ev debug Jc Ls getPageViewId captureTraceFeedback captureTraceMetric Od".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);`;
export const ANALYTICS = `<script defer src="https://cloud.umami.is/script.js" data-website-id="5ac4c216-1746-4c0e-9a8a-72cabb840442" data-exclude-hash="true" data-domains="${SITE_HOST}"></script>
<script>${POSTHOG_LOADER}
if (location.hostname === "${SITE_HOST}" && !localStorage.getItem("umami.disabled")) {
const early = [], keep = e => early.push(e.reason ?? e.error ?? e.message);
addEventListener("error", keep); addEventListener("unhandledrejection", keep);
addEventListener("load", () => { posthog.init("phc_tyBwa4DctaKAq2DyJ7SukuF3ZPqzWjoWvD2F4t3JqaUk", {
  api_host: "https://eu.i.posthog.com", defaults: "2026-08-30", person_profiles: "identified_only", cookieless_mode: "always",
  autocapture: false, capture_pageview: true, capture_pageleave: true, disable_session_recording: true, disable_surveys: true,
  capture_heatmaps: false, capture_dead_clicks: false, capture_exceptions: true, capture_performance: false,
  before_send: e => { for (const o of [e.properties, e.$set_once]) for (const k in o || {}) if (typeof o[k] === "string" && o[k].startsWith("http")) o[k] = o[k].split("#")[0]; return e; } });
  removeEventListener("error", keep); removeEventListener("unhandledrejection", keep);
  for (const x of early) posthog.captureException(x);
}); }</script>`;

export const LANGS = ["ko", "en", "ja", "zh"];
// <html lang>과 hreflang에 쓰는 이름 (중국어는 간체라고 밝힘)
const HTML_LANG = { ko: "ko", en: "en", ja: "ja", zh: "zh-Hans" };

/**
 * 언어별로 만드는 페이지 목록.
 *   src    원본 파일 (src/ 기준)
 *   route  주소 (사이트 맨 위 기준, 언어 표시 뒤에 붙음 — "about" → /ko/about). sitemap.js의 LOCALIZED와 같게.
 *   title / desc  탭 제목·검색 설명 문구 키 (i18n/*.js)
 * 새 글 페이지(웹북 등)를 만들면 여기에 한 줄 추가하고, sitemap.js의 LOCALIZED에도 주소를 넣으세요.
 */
export const PAGES = [
  { src: "index.html", route: "", title: "seoHomeTitle", desc: "seoHomeDesc" },
  { src: "trainer/chords/index.html", route: "trainer/chords/", title: "seoTrainerTitle", desc: "seoTrainerDesc" },
  { src: "trainer/chords-name/index.html", route: "trainer/chords-name/", title: "seoNameTitle", desc: "seoNameDesc" },
  { src: "trainer/random-chord/index.html", route: "trainer/random-chord/", title: "seoImprovTitle", desc: "seoImprovDesc" },
  { src: "trainer/chord-progression/index.html", route: "trainer/chord-progression/", title: "seoProgressionTitle", desc: "seoProgressionDesc" },
  { src: "trainer/ear/index.html", route: "trainer/ear/", title: "seoEarTitle", desc: "seoEarDesc" },
  { src: "about.html", route: "about", title: "seoAboutTitle", desc: "seoAboutDesc" },
];

// 주소(route) → 파일 위치: "" → index.html, "trainer/chords/" → trainer/chords/index.html, "about" → about.html
const fileFor = route => (route === "" || route.endsWith("/") ? route + "index.html" : route + ".html");
const esc = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** 문구 파일 4개 읽기 (사이트의 JS 파일을 그대로 import) */
async function loadStrings() {
  const out = {};
  for (const l of LANGS) out[l] = (await import(pathToFileURL(path.join(SRC, "assets/js/i18n", l + ".js")).href + "?t=" + Date.now())).default;
  return out;
}

/** 다른 언어판 주소 목록 (<head>에 넣음). x-default = 언어 고르는 입구 */
function alternates(route) {
  return LANGS.map(l => `<link rel="alternate" hreflang="${HTML_LANG[l]}" href="${SITE}/${l}/${route}">`).join("\n")
    + `\n<link rel="alternate" hreflang="x-default" href="${SITE}/${route}">`;
}

/**
 * 링크 미리보기 카드(Open Graph — 카카오톡·페이스북·슬랙 등)와 X(트위터) 카드 태그.
 * 이미지는 모든 페이지·언어가 같은 src/og.png(1200×630, 원본은 운영자 문서 design-drafts/og-image.html) (2026-12-12)
 */
const OG_LOCALE = { ko: "ko_KR", en: "en_US", ja: "ja_JP", zh: "zh_CN" };
function ogTags(title, desc, url, locale) {
  return [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="ChordOven">`,
    `<meta property="og:title" content="${esc(title)}">`,
    ...(desc ? [`<meta property="og:description" content="${esc(desc)}">`] : []),
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${SITE}/og.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    ...(locale ? [`<meta property="og:locale" content="${locale}">`] : []),
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join("\n");
}

/**
 * 원본 HTML 하나를 한 언어로 채우기.
 * data-i18n="키" 요소의 내용, data-i18n-aria / data-i18n-title 속성, <html lang>, <title>, 검색 설명, 주소 정보를 바꿔요.
 * (화면에 뜬 뒤에도 JS의 applyI18n이 같은 문구를 다시 넣으므로, 여기서 못 채운 곳이 있어도 화면은 맞게 나와요)
 */
export function localize(html, page, l, S) {
  const t = k => S[l][k] ?? S.en[k] ?? S.ko[k] ?? k;
  // data-i18n이 붙은 요소의 내용. 이 요소들 안에는 같은 태그가 겹쳐 들어가지 않는다는 전제 (지금 페이지들은 모두 그렇고, 테스트가 확인)
  html = html.replace(/(<(\w+)\b[^>]*?\sdata-i18n="(\w+)"[^>]*>)([\s\S]*?)(<\/\2>)/g, (_, open, tag, key, inner, close) => open + t(key) + close);
  html = html.replace(/(<[^>]*?\sdata-i18n-(aria|title)="(\w+)"[^>]*>)/g, (tagText, _o, kind, key) => {
    const attr = kind === "aria" ? "aria-label" : "title";
    const value = esc(t(key).replace(/<[^>]+>/g, ""));
    return new RegExp(`\\s${attr}="[^"]*"`).test(tagText)
      ? tagText.replace(new RegExp(`(\\s${attr}=")[^"]*(")`), `$1${value}$2`)
      : tagText.replace(/\s*\/?>$/, m => ` ${attr}="${value}"${m}`);
  });
  html = html.replace(/<html lang="[^"]*"/, `<html lang="${HTML_LANG[l]}" data-page-lang="${l}"`);
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(t(page.title))}</title>`);
  const head = [
    `<meta name="description" content="${esc(t(page.desc))}">`,
    `<link rel="canonical" href="${SITE}/${l}/${page.route}">`,
    alternates(page.route),
    ogTags(t(page.title), t(page.desc), `${SITE}/${l}/${page.route}`, OG_LOCALE[l]),
    // 홈에만: 검색 결과의 사이트 이름 — 각 나라 글자로 검색해도("코드오븐" 등) 같은 사이트로 알아보게 (2026-12-12)
    ...(page.route === "" ? [`<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org", "@type": "WebSite",
      name: "ChordOven", alternateName: ["코드오븐", "コードオーブン", "和弦烤箱"], url: `${SITE}/`,
    })}</script>`] : []),
  ].join("\n");
  html = html.replace(/<meta name="description"[^>]*>\n?/, "");
  return html.replace(/<\/title>\n?/, m => m + head + "\n");
}

/**
 * 머리글·바닥글을 HTML에 미리 넣기 (2026-12-13). JS가 늦게 떠도 머리글 자리가 처음부터 있어서 본문이 밀리지 않아요(CLS).
 * HTML은 브라우저와 같은 assets/js/common/frame.js로 만들고, 화면이 뜨면 layout.js startPage가 같은 모양으로 다시 채워요
 * (링크·[← 연습으로]를 이 기기에 맞게). l = 언어별 페이지의 언어(문구는 뒤의 localize가 채움), null이면 주소가 하나인 페이지.
 */
export function fillFrame(html, l, F) {
  const home = { href: l ? `/${l}/` : "/", route: "" };
  const last = { href: (l ? `/${l}/` : "/") + "trainer/chords/", route: "trainer/chords/", query: "" };
  return html
    .replace(/(<header class="top" id="siteHeader"(?: data-header="(\w*)")?>)(<\/header>)/, (_, open, kind, close) => open + F.headerHTML(kind || "", { home, last, root: "/" }) + close)
    .replace(/(<footer class="contact" id="siteFooter">)(<\/footer>)/, (_, open, close) => open + F.footerHTML("/") + close);
}

/**
 * JS 미리 받기 목록 (2026-12-13). 브라우저는 시작 JS를 받아 읽어야 그 안의 import를 알게 돼서, 파일을 4~6겹으로 차례차례 받았어요.
 * 빌드가 시작 JS부터 정적 import를 모두 따라가 <link rel="modulepreload">로 적어 두면 HTML을 받자마자 한꺼번에 받기 시작해요.
 * 실행 순서는 그대로(import 순서) — 받아 두기만 함. 목록에 빠진 파일이 있어도 그 파일만 예전처럼 늦게 받을 뿐 동작은 같아요.
 * 문구 파일(i18n/ko.js 등)은 i18n/index.js가 쓰는 언어 하나만 import()로 받으므로 여기 안 잡힘 → 언어별 페이지는 그 언어 파일을 따로 넣음.
 */
const IMPORT_RE = /(?:^|\n)\s*(?:import|export)\s[^;'"`]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']/g;
export function moduleDeps(entry) {   // entry = "/assets/js/pages/practice.js" → 그 파일이 불러오는 모든 파일 (자기 자신 제외)
  const seen = new Set([entry]), queue = [entry];
  while (queue.length) {
    const f = queue.shift();
    for (const m of fs.readFileSync(path.join(SRC, f), "utf8").matchAll(IMPORT_RE)) {
      const spec = m[1] || m[2];
      if (!spec.startsWith(".")) continue;   // 바깥 주소(CDN)는 없음 — 있으면 건너뜀
      const dep = path.posix.join(path.posix.dirname(f), spec);
      if (!seen.has(dep)) { seen.add(dep); queue.push(dep); }
    }
  }
  seen.delete(entry);
  return [...seen];
}
export function addPreloads(html, l) {
  return html.replace(/<script type="module" src="([^"]+)"><\/script>\n?/, (tag, entry) => {
    const files = moduleDeps(entry).concat(l ? [`/assets/js/i18n/${l}.js`] : []);
    return tag + files.map(f => `<link rel="modulepreload" href="${f}">\n`).join("");
  });
}

/**
 * 언어 고르는 입구 페이지 (/, /about, /trainer/chords/ 같은 언어 표시 없는 주소).
 * 저장된 언어 → 브라우저 언어 → 영어 순으로 골라 /ko/… 같은 주소로 바로 넘겨요. ?review=1 같은 뒷부분도 그대로 넘김.
 * JS가 꺼진 경우(검색봇 일부)를 위해 언어별 링크도 보여줘요.
 * 언어 고르는 규칙은 assets/js/i18n/index.js의 detect()와 같게 유지할 것.
 */
// 네이버 서치어드바이저 소유 확인 — 등록 주소(https://chordoven.com/)인 맨 위 입구에만 있으면 됨. 지우면 네이버 소유 확인이 풀림 (2026-12-12)
const NAVER_VERIFY = "8541d6588aa89490e3d4f27a3524e505a78c6747";

function entryPage(route, S) {
  const links = LANGS.map(l => `<a href="/${l}/${route}" hreflang="${HTML_LANG[l]}" lang="${HTML_LANG[l]}">${esc(S[l].langName)}</a>`).join("\n    ");
  return `<!doctype html>
<!-- 자동 생성 파일 (tools/build.js) — 언어 고르는 입구. 직접 고치지 마세요. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ChordOven</title>${route === "" ? `
<meta name="naver-site-verification" content="${NAVER_VERIFY}">` : ""}
${ogTags("ChordOven", "", `${SITE}/${route}`)}
${alternates(route)}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script>
(function () {
  var L = ${JSON.stringify(LANGS)}, l = null;
  try { l = localStorage.getItem("chordoven.lang") || localStorage.getItem("chordlab.lang"); } catch (e) {}
  if (L.indexOf(l) < 0) {
    l = "en";
    var p = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < p.length; i++) { var c = String(p[i]).toLowerCase().slice(0, 2); if (L.indexOf(c) >= 0) { l = c; break; } }
  }
  location.replace("/" + l + "/${route}" + location.search + location.hash);
})();
</script>
<style>body{font-family:system-ui,sans-serif;background:#F5ECDD;color:#3A2A20;display:grid;place-items:center;min-height:100vh;margin:0}nav{display:flex;gap:16px;flex-wrap:wrap;justify-content:center}a{color:#B5532C}</style>
</head>
<body>
  <nav aria-label="Language">
    ${links}
  </nav>
</body>
</html>
`;
}

/** 검색엔진용 페이지 목록 (sitemap.xml) */
function sitemapXml() {
  const urls = PAGES.flatMap(p => LANGS.map(l => `  <url><loc>${SITE}/${l}/${p.route}</loc></url>`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/**
 * src/ → out 폴더로 사이트 만들기. 옆의 임시 폴더에 다 만든 뒤 마지막에 바꿔 넣음 (2026-12-06 — 예전에는 out을 먼저 지우고
 * 그 자리에 복사해서, 빌드가 둘 겹치면(테스트 서버 두 개 · 테스트 서버 + npm run audit) 파일이 빠진 채 남고 빌드 중에 연 페이지는 404였음)
 */
export async function build(out = DIST) {
  const id = `${process.pid}-${Date.now()}`, tmp = `${out}.tmp-${id}`, old = `${out}.old-${id}`;
  try { await buildInto(tmp); } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
  try { fs.renameSync(out, old); } catch { /* 처음 빌드 · 다른 빌드가 막 옮김 */ }
  try { fs.renameSync(tmp, out); }
  catch (e) {   // 겹친 다른 빌드가 먼저 넣었으면 그것도 완전한 결과라 이건 버림
    fs.rmSync(tmp, { recursive: true, force: true });
    if (!fs.existsSync(out)) throw e;
  }
  fs.rmSync(old, { recursive: true, force: true });
  return out;
}

/** 빈 폴더 out에 사이트 파일을 만듦 (build가 임시 폴더로 부름) */
async function buildInto(out) {
  const S = await loadStrings();
  const F = await import(pathToFileURL(path.join(SRC, "assets/js/common/frame.js")).href + "?t=" + Date.now());
  // 1) 모든 파일 복사 (숨김 파일 제외). 언어별 페이지의 원본 자리는 아래에서 입구 페이지로 덮어씀
  fs.cpSync(SRC, out, { recursive: true, filter: f => !path.basename(f).startsWith(".") });
  for (const page of PAGES) {
    const html = fs.readFileSync(path.join(SRC, page.src), "utf8");
    // 2) 언어별 페이지
    for (const l of LANGS) {
      const dest = path.join(out, l, fileFor(page.route));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, localize(addPreloads(fillFrame(html, l, F), l), page, l, S));
    }
    // 3) 원래 주소 = 언어 고르는 입구
    fs.writeFileSync(path.join(out, fileFor(page.route)), entryPage(page.route, S));
  }
  // 4) 모든 HTML의 <head> 맨 앞에 옛 주소 넘겨주기 스크립트 (페이지가 그려지거나 다른 JS가 돌기 전에 바로 이동),
  //    </head> 바로 앞에 이용 통계 스크립트 (맨 앞에 두면 긴 로더 때문에 <meta charset>가 첫 1024바이트 밖으로 밀림)
  for (const f of fs.readdirSync(out, { recursive: true }).filter(f => f.endsWith(".html"))) {
    const file = path.join(out, f);
    const stats = f.startsWith("teacher") ? "" : ANALYTICS + "\n";   // 선생님 화면은 통계 없음 (위 ANALYTICS 설명)
    let html = fs.readFileSync(file, "utf8");
    if (!LANGS.some(l => f.startsWith(l + path.sep))) html = addPreloads(fillFrame(html, null, F), null);   // 언어별 페이지는 2)에서 이미 함 (입구 페이지는 머리글·모듈이 없어 그대로)
    fs.writeFileSync(file, html.replace(/<head>\n?/, m => m + MOVE_SCRIPT + "\n").replace("</head>", stats + "</head>"));
  }
  fs.writeFileSync(path.join(out, "sitemap.xml"), sitemapXml());
  fs.writeFileSync(path.join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
}

// npm run build 로 실행했을 때
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = Date.now();
  await build();
  console.log(`dist/ 만들기 완료 (${Date.now() - t0}ms)`);
}
