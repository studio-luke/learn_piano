// ===== 이용 통계 계산 검사 (2026-12-11) =====
// common/track.js의 순수 함수: changedKeys(설정 변경 이벤트에 넣을 바뀐 옵션 이름), median(practice_summary의 중앙값)
import { test } from "node:test";
import assert from "node:assert/strict";
import { changedKeys, median } from "../src/assets/js/common/track.js";

test("changedKeys: 값이 바뀐 키만", () => {
  assert.deepEqual(changedKeys({ a: "1", b: "true" }, { a: "1", b: "false" }), ["b"]);
  assert.deepEqual(changedKeys({ a: "1" }, { a: "1" }), []);
});

test("changedKeys: 한쪽에만 있는 키도 바뀐 것으로", () => {
  assert.deepEqual(changedKeys({ a: "1", old: "x" }, { a: "1", add: "y" }).sort(), ["add", "old"]);
});

test("median: 홀수 개 · 짝수 개(가운데 둘의 평균, 반올림) · 빈 목록", () => {
  assert.equal(median([300, 100, 200]), 200);
  assert.equal(median([400, 100, 200, 301]), 251);
  assert.equal(median([]), null);
});
