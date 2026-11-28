// 코드 주석 문구 검사 (글자만 읽어서).  실행: npm test
// 주석에는 언제 바뀌었는지(날짜)와 왜 그런지만 쓰고, 누가 정했는지("사용자 결정", "사용자 요청" 등)는 쓰지 않음 (2026-11-29).
// 공개 저장소라 누구나 읽는 코드이고, 그런 문구는 AI 도구가 써 준 메모처럼 보여서. 경위는 git 기록·운영자 문서(spec)에 남김.
// 사이트를 쓰는 사람을 뜻하는 "사용자가 쓴 답", "사용자 입력" 등은 그대로 써도 됨 — 아래 낱말과 붙은 것만 잡음.
// 화면 문구(i18n/)는 검사하지 않음(화면에 "사용자 지정" 같은 말이 필요할 수 있어서).
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIRS = ["src", "tests", "tools", "supabase"];
const SKIP = new Set(["node_modules", "audit-output", "sounds", "i18n"]);
const TEXT = /\.(js|mjs|css|html|sql|md)$/;
const SELF = fileURLToPath(import.meta.url);

// 누가 정했는지를 적는 문구
const BAD = [
  /사용자[가는의]? ?(결정|요청|조정|지정|확인|선택|제안|검토|제보|예시|설계|정의|규칙|수정안|피드백|의견|지적)/,
  /(Claude|클로드)[가는이]/,
];

/** 폴더 안의 글자 파일 경로 전부 (SKIP 폴더는 건너뜀) */
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return SKIP.has(e.name) ? [] : walk(p);
    return TEXT.test(e.name) && p !== SELF ? [p] : [];
  });
}

test("comments: no 'who decided' notes (사용자 결정·요청 …) — dates only", () => {
  const files = [...DIRS.flatMap(d => walk(path.join(ROOT, d))), path.join(ROOT, "README.md")];
  const hits = [];
  for (const f of files) {
    fs.readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (BAD.some(re => re.test(line))) hits.push(`${path.relative(ROOT, f)}:${i + 1}  ${line.trim().slice(0, 80)}`);
    });
  }
  assert.deepStrictEqual(hits, [], "주석에서 누가 정했는지는 빼고 날짜만 남길 것:\n" + hits.join("\n"));
});
