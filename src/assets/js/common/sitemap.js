// ===== 사이트 지도 =====
// 왼쪽 메뉴(☰)와 홈 화면의 학습 카드가 이 목록을 그대로 써요.
// 왼쪽 메뉴는 회원/비회원과 상관없는 사이트 지도만 보여줘요. 마이페이지·학생 통계는 오른쪽 계정 사이드바에 있어요
// (2026-11-06).
// 새 학습 기능을 만들면: 페이지를 만들고 → 여기 항목에 path를 넣고 soon을 지우면 메뉴와 홈에 함께 나타나요.
// navLearn 묶음의 페이지는 "연습 페이지"로도 쓰여요(PRACTICE_ROUTES): 마이페이지·선생님 화면의 [← 연습으로]가
// 마지막으로 연 연습 페이지와 탭(주소의 ?mode=)으로 돌아가요(common/layout.js, 2026-11-17). 페이지 안에 탭이 있으면
// 고른 탭을 주소의 ?mode=<값>(영문 소문자)으로 남겨야 그 탭으로 돌아와요 — 따로 등록할 것은 없음.
//
//   group  묶음 제목 문구 키 (null이면 제목 없이 구분선만)
//   key    화면 문구 키 (assets/js/i18n/*.js) — 이름은 key, 홈 카드 설명은 key + "Desc"
//   path   사이트 맨 위 기준 주소 (폴더면 끝에 /)
//   soon   true면 "준비 중"으로 보이고 누를 수 없음
//   icon   홈 카드의 작은 그림 (글자 이모지)

import { lang } from "../i18n/index.js";

/** 사이트 맨 위 주소 (예: https://chordoven.com/). 이 파일 위치(assets/js/common/)에서 세 칸 위 */
export const ROOT = new URL("../../../", import.meta.url).href;

/** 페이지 주소 (사이트 맨 위 기준, 언어 표시 없이). 링크는 꼭 아래 pageUrl()로 만들어요.
 *  주소에는 .html을 붙이지 않아요 — 실제 사이트(Cloudflare)와 로컬 서버(tools/serve.js)가 /about → about.html로 연결해 줘요. */
export const ROUTES = {
  home: "",
  trainer: "trainer/chords/",
  nameTrainer: "trainer/chords-name/",   // 코드 추론하기 (2026-11-08)
  improv: "trainer/random-chord/",       // 랜덤 코드 생성 (2026-11-10 코드 초견, 2026-12-12 주소 chord-improv → random-chord)
  progression: "trainer/chord-progression/",   // 8마디 코드 진행 만들기 (2026-12-12 랜덤 코드 생성에서 나눔)
  ear: "trainer/ear/",                   // 청음 연습 (2026-11-24)
  about: "about",
  mypage: "mypage",
  teacher: "teacher/",
  feedback: "teacher/feedback",          // 접수된 피드백 (관리자만, 2026-12-13)
};

/** 언어별로 따로 만드는 페이지 (/ko/about, /en/about …). tools/build.js의 PAGES와 같게 유지할 것 */
export const LOCALIZED = [ROUTES.home, ROUTES.trainer, ROUTES.nameTrainer, ROUTES.improv, ROUTES.progression, ROUTES.ear, ROUTES.about];

/**
 * 페이지 링크 주소. 언어별 페이지면 언어 표시를 붙임:
 *   pageUrl(ROUTES.about) → ".../ko/about",  pageUrl(ROUTES.mypage) → ".../mypage"
 */
export const pageUrl = (route, l = lang()) => ROOT + (LOCALIZED.includes(route) ? l + "/" : "") + route;

export const SITEMAP = [
  {
    group: "navLearn",
    items: [
      { key: "navTrainer", path: ROUTES.trainer, icon: "🎹" },
      { key: "navNameTrainer", path: ROUTES.nameTrainer, icon: "🔍" },
      { key: "navImprov", path: ROUTES.improv, icon: "🎶" },
      { key: "navProgression", path: ROUTES.progression, icon: "📝" },
      { key: "navEar", path: ROUTES.ear, icon: "👂" },
      { key: "navChordGuide", soon: true, icon: "📖" },
      { key: "navVoiceLeading", soon: true, icon: "🎼" },
      { key: "navTheory", soon: true, icon: "🎵" },
      { key: "navSkillTest", soon: true, icon: "🏅" },
    ],
  },
  {
    group: null,
    items: [
      { key: "navAbout", path: ROUTES.about },
    ],
  },
];

/**
 * 옛 주소 → 새 주소 (404 페이지가 넘겨줌, 2026-12-12). 해당 없으면 null.
 * trainer/chord-improv/ → 8마디 탭(?mode=prog)·8마디 공유 링크(?ppreset)는 8마디 코드 진행 만들기, 나머지는 랜덤 코드 생성.
 * 언어 표시(/ko/)와 ?뒷부분은 그대로 — 받은 페이지가 ?mode=harmony·?preset 등을 읽음.
 */
export function movedTo(pathname, search = "") {
  const m = pathname.match(/^(\/(?:ko|en|ja|zh))?\/trainer\/chord-improv(?:\/|\.html$|$)/);
  if (!m) return null;
  const q = new URLSearchParams(search);
  return (m[1] || "") + "/" + (q.get("mode") === "prog" || q.has("ppreset") ? ROUTES.progression : ROUTES.improv) + search;
}

/** 연습 페이지 주소 목록 — 메뉴의 학습 묶음(navLearn)에서 준비 중이 아닌 것 (위 머리 주석) */
export const PRACTICE_ROUTES = SITEMAP.filter(g => g.group === "navLearn").flatMap(g => g.items.filter(it => it.path && !it.soon).map(it => it.path));
