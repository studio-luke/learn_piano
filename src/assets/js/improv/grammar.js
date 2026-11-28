// ===== 코드 초견 — 8마디 코드진행 문법 (입구) =====
// 실제 코드는 improv/grammar/ 폴더에 나뉘어 있고, 이 파일은 바깥(progression.js·random.js·settings.js·테스트)이 쓰는 것만 다시 내보냄.
// 바깥에서는 이 파일만 import할 것 — 폴더 안 파일 이름·위치가 바뀌어도 다른 파일을 안 고쳐도 되게.
// 규칙 초안: docs/chord-progression-rules.md (2026-11-11). 요약은 chordoven-spec.md "코드 초견". 테스트 tests/improv.test.js
//
// 만드는 방법 (규칙 기반 확률):
//   1) 조(키)를 고르고, 그 난이도에서 쓸 수 있는 코드를 "역할"(로마숫자)로 펼침 — 다이아토닉, (난이도 2) 세컨더리 도미넌트·II-minor,
//      (3) 디미니시드·SubV7·서브도미넌트 마이너, (4) 모달 인터체인지
//      난이도 (2026-11-12·13): 0 다이아토닉만·분수코드 없음·V7sus4 없음 / 1 + V7sus4·분수코드 / 2 + 세컨더리·II-minor·단조 IV7·VIm7(♭5)(2026-11-28), add 코드 없음 /
//      3 + dim7(단조 VII°7 포함)·SubV7과 그 Related II·Extended Dominant·서브도미넌트 마이너(장조, ♭VII7sus4 포함)·유사 5도 / 4 + 모달 인터체인지·7alt /
//      5 + 다른 키로 전조(keyPlan — 2026-11-14) / 6 조성 없이 — 화성학적 해석(B)과 음의 움직임(A)을 섞은 점수(attempt6 — 2026-11-14)
//   2) 1마디 첫 코드부터 한 자리씩: 다음 후보마다 점수 = 기능 화성 점수 × 박 위치 × 그 밖의 규칙, 점수를 "온도"로 확률로 바꿔 하나 고름
//   3) 코드 개연성(1~3)에 따라 대중적 패턴을 통째로 끼워 넣음
//   4) 다 만든 뒤 조건 검사(II-V 횟수, 토닉, 반복, 종지 …) — 안 맞으면 처음부터 다시(최대 RETRIES번, 그래도 안 되면 어긴 것이 가장 적은 것)
// 코드 이름은 엔진(core/engine.js rebuild)으로 만들어서 철자·구성음 규칙이 다른 연습과 같음. 기호 표기·긴 코드 자리 등은 progression.js가 이어서 처리.
//
// 폴더 안 파일 (2026-11-29 grammar.js 한 파일에서 나눔 — 코드는 옮기기만 했고 출제 결과는 그대로):
//   grammar/chord-functions.js  조(키 목록·고르기), 역할(로마숫자)과 화성 기능 표, 서브도미넌트 마이너·모달 인터체인지   ← 위 1)
//   grammar/next-chord.js       다음 코드 점수(근음 이동·기능 진행·유사 5도), 박 위치, 대중적 패턴, 라인 클리셰         ← 위 2)·3)
//   grammar/make-chord.js       역할 → 실제 코드 이름(코드 종류·텐션·7alt), 하이브리드 코드, 베이스 라인(분수코드)
//   grammar/eight-bars.js       8마디 한 벌 만들기(attempt), 텐션 옵션 보장, 개연성 랜덤, 조건 검사                    ← 위 2)·4)
//   grammar/modulate.js         난이도 5: 다른 키로 전조(키 계획)
//   grammar/atonal.js           난이도 6: 조성 없이(attempt6)
//   grammar/harmony-mode.js     8마디가 아니라 "무작위 코드" 모드의 [화성] 코드 생성
//   grammar/util.js             여러 파일이 같이 쓰는 작은 함수(반음 간격, 가중치로 하나 고르기)
// 폴더 안 파일끼리 서로 함수를 부름(예: eight-bars ↔ atonal, eight-bars ↔ harmony-mode). 함수 안에서만 부르므로 괜찮지만,
// 파일 맨 위(함수 밖)에서 다른 파일의 값을 쓰는 코드를 새로 넣을 땐 그 값이 chord-functions.js·util.js처럼 아래층 파일에 있어야 함(순서 오류 방지).

export { buildRoles, keyNamed, KEY_NAMES } from "./grammar/chord-functions.js";
export { strong } from "./grammar/next-chord.js";
export { generateGrammar, generateRandom, countIIV } from "./grammar/eight-bars.js";
export { STAGES, diatonicIn, harmonyPhrase } from "./grammar/harmony-mode.js";
