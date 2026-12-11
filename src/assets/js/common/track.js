// ===== 이용 통계 이벤트 보내기 (2026-12-11) =====
// Umami·PostHog 두 도구에 같은 이벤트를 보냄 (스크립트는 tools/build.js ANALYTICS가 모든 페이지 </head> 앞에 넣음).
// 이벤트 목록·보내는 때는 spec "이용 통계". 회원의 연습 내용은 DB(practice_log)에 이미 있으니 보내지 않고,
// DB에 없는 것만 보냄 — 비회원의 연습 시작 → 가입까지의 흐름, 기능 사용(feature_use).
// 스크립트가 없을 때(로컬 서버·광고 차단·불러오기 실패)도 연습은 그대로 되게 오류를 삼킴.
import { Account } from "../account/account.js";

/** 이벤트 하나 보내기. data는 짧은 속성 몇 개만 (Umami는 속성 하나도 이벤트 1개로 셈) */
export function track(name, data) {
  // 페이지 로딩 중이면 끝난 뒤 보냄 — Umami 스크립트(defer)가 아직 없거나, PostHog init(load 때, build.js)이 아직 안 돼
  // capture가 없을 수 있어서. load 처리는 등록 순서대로라 <head>의 PostHog init이 먼저 돎
  if (document.readyState !== "complete") return addEventListener("load", () => track(name, data), { once: true });
  try { window.umami?.track(name, data); } catch {}
  try { window.posthog?.capture?.(name, data); } catch {}
}

let started = false;
/** 연습 시작: 페이지를 연 뒤 첫 문제(코드 초견은 첫 재생) 때 한 번만. 어느 연습인지는 이벤트에 같이 남는 페이지 주소로 앎 */
export function trackStart() {
  if (started) return;
  started = true;
  track("practice_start", { member: !!Account.user });
}

const used = new Set();
/** 기능 사용: timer · midi · review · share · stats — 페이지마다 기능별로 한 번만 */
export function trackFeature(name) {
  if (used.has(name)) return;
  used.add(name);
  track("feature_use", { name });
}
