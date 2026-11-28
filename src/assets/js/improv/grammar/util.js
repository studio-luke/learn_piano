// ===== 코드 초견 코드진행 문법 — 같이 쓰는 작은 함수 (순수 함수) =====
// 폴더 안 여러 파일이 쓰는 것만. 이 파일은 다른 파일을 import하지 않음(맨 아래층 — 입구 설명은 improv/grammar.js).

export const iv = (a, b) => (((b - a) % 12) + 12) % 12;   // a에서 b까지 위로 반음 수
export const pickBy = (list, w, rnd) => { let x = rnd() * list.reduce((s, e) => s + w(e), 0); for (const e of list) { x -= w(e); if (x < 0) return e; } return list[list.length - 1]; };
