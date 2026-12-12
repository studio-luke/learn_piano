// ===== 8마디 코드 진행 만들기 — [▶ 들어보기] (2026-12-12) =====
// 정해진 템포로 진행을 피아노로 한 번 연주 (도돌이표 반복 없음, 카운트인·클릭 없음). 울리는 코드는 악보에서 색으로 표시(sheet.js markPlaying).
// 4비트 발라드처럼 (2026-12-12): 코드가 시작하는 박은 왼손 베이스 + 오른손 화음을 가장 세게 — 베이스는 다음 코드까지 누르고 있음.
// 코드가 없는 박은 그 코드의 오른손 화음만 한 박씩 다시, 조금 여리게. 빠르면 덜 침: 템포 120 이상은 마디 안 짝수 박(0·2)에서만,
// 240 이상은 다시 치지 않음 — 한 마디에 같은 코드를 두 번·한 번까지 (repeatAt). 보이싱은 improv/prog-voice.js.
// 박 세기는 메트로놈(improv/metronome.js)을 클릭 없이 돌려서 — 예약하는 순간의 템포를 쓰므로 연주 중에 템포를 바꾸면 다음 박부터 따라감.
// 처음 누를 때 피아노 녹음을 받음(폰은 그때 처음 받음 — 받는 동안 버튼은 "불러오는 중").
import { t } from "../i18n/index.js";
import { $, toast } from "../common/dom.js";
import { Sound } from "../practice/audio.js";
import { createMetronome } from "./metronome.js";
import { voiceProgression } from "./prog-voice.js";
import { markPlaying } from "./sheet.js";

const VEL = 0.46, REPEAT_VEL = 0.3, BASS_VEL = 0.5;   // 코드 첫 박 오른손 · 그 뒤 박의 오른손 · 베이스
const LEGATO = 0.05;   // 다음 코드와 살짝 겹치게 (초)

/** 코드가 없는 박 k(마디 안 몇째 박)에서 오른손을 다시 칠지 — 템포가 빠를수록 덜 (머리 주석) */
export const repeatAt = (k, bpm) => bpm < 120 || (bpm < 240 && k % 2 === 0);

/**
 * @param getProg()  지금 진행
 * @param getBpm()   지금 템포
 * @param onStart()  연주를 시작하기 직전 (메트로놈 끄기 등)
 * @returns { start(b, i), stop(), toggle(), setBpm(bpm), running }
 */
export function initListen({ getProg, getBpm, onStart }) {
  let p = null, voices = null, startAbs = 0, loading = false, token = 0;
  const metro = createMetronome({
    getContext: Sound.context,
    onSchedule(info, time) {
      const hit = at(info);
      if (!hit) return;
      const { b, i, c, first, k } = hit;
      if (!first && !repeatAt(k, metro.bpm)) return;
      const v = voices[b][i], ctx = Sound.context();
      // shortcut: 베이스 길이는 예약하는 순간의 템포로 정함 — 코드가 울리는 도중 템포를 바꾸면 베이스만 조금 길거나 짧게 끝남
      const beat = 60 / metro.bpm, when = Math.max(0, time - ctx.currentTime);
      if (first) Sound.note(v.bass, when, c.len * beat + LEGATO, BASS_VEL);
      // 오른손은 다음에 다시 치는 박(또는 코드가 끝나는 박)까지 누르고 있음 — 덜 치는 빠른 템포에서도 소리가 끊기지 않게
      let next = k + 1;
      while (next < c.start + c.len && !repeatAt(next, metro.bpm)) next++;
      for (const m of v.upper) Sound.note(m, when, (next - k) * beat + LEGATO, first ? VEL : REPEAT_VEL);
    },
    onBeat(info) {
      if (startAbs + info.bar * p.meter.pulses + info.beat >= p.bars.length * p.meter.pulses) { metro.stop(); return; }   // 끝 — 마지막 코드는 저절로 사라지게 둠
      const hit = at(info);
      if (hit?.first) markPlaying(hit.b, hit.i);
    },
    onStop: () => { markPlaying(null); render(); },
  });

  /** 이 박에 울리는 코드 { b, i, c, first(이 박에서 시작하는지) } (끝을 넘으면 null) */
  function at(info) {
    const P = p.meter.pulses, abs = startAbs + info.bar * P + info.beat;
    const b = Math.floor(abs / P), k = abs % P;
    if (b >= p.bars.length) return null;
    const i = p.bars[b].findIndex(c => c.start <= k && k < c.start + c.len);
    return { b, i, k, c: p.bars[b][i], first: p.bars[b][i].start === k };
  }

  function render() {
    const btn = $("btnListen");
    btn.setAttribute("aria-pressed", String(metro.running));
    $("btnListenText").textContent = t(loading ? "progLoading" : metro.running ? "improvStop" : "progListen");
  }

  /** 마디 b의 i번째 코드부터 연주 (사용자가 누른 순간에 불러야 소리 장치가 켜짐) */
  async function start(b = 0, i = 0) {
    stop();
    if (!Sound.context()) { toast(t("improvSilent"), 6000); return; }
    onStart();
    p = getProg();
    voices = voiceProgression(p);
    startAbs = b * p.meter.pulses + p.bars[b][i].start;
    const my = ++token;
    loading = true; render();
    await Sound.ready();
    loading = false;
    if (my !== token) return;   // 받는 사이 멈추거나 다시 누름
    metro.start({ bpm: getBpm(), beats: p.meter.pulses, countIn: false, clicks: false });
    render();
  }

  /** 멈춤 — 울리던 소리도 끔 */
  function stop() {
    token++;
    const was = metro.running || loading;
    loading = false;
    metro.stop();
    if (was) Sound.stopAll();
    markPlaying(null);
    render();
  }

  $("btnListen").onclick = () => (metro.running || loading ? stop() : start());
  return {
    start, stop, render,
    setBpm: bpm => metro.setBpm(bpm),
    get running() { return metro.running || loading; },
  };
}
