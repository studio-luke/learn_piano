// ===== 8마디 코드진행 악보 → PNG 이미지 (2026-12-12, [이미지 복사]·[이미지 저장]) =====
// 화면에 그려진 #progSheet(improv/sheet.js)를 그대로 캔버스에 옮겨 그림. 브라우저에는 HTML을 이미지로 찍는 기능이 없고,
// 라이브러리를 들이지 않으려고 악보를 이루는 두 가지만 직접 옮김:
//   1) 오선 SVG — 글자(<text>)를 뺀 복사본에 화면의 선 굵기·색을 박아 넣어 이미지로 그림
//      (이미지가 된 SVG는 페이지의 CSS·글꼴을 못 써서)
//   2) 글자 — 코드 기호(HTML, 작게 올린 텐션 포함)와 SVG의 음자리표·박자표를 화면 위치 그대로 캔버스 글자로
//      (캔버스는 페이지가 불러온 글꼴을 쓸 수 있음)
// 악보는 다크 모드에서도 흰 종이에 검은 글자(improv.css .pg-sheet)라 이미지도 그대로.

/** 이미지 폭이 이보다 작으면 키워서 그림 (폰 세로 화면에서 만들어도 흐리지 않게) */
const MIN_WIDTH = 1200;

/** 지금 보이는 악보 → PNG Blob (Promise) */
export async function sheetBlob() {
  await document.fonts.ready;
  const box = document.getElementById("progSheet");
  box.classList.add("is-capture");   // 마우스를 올린·고른·울리는 코드 색과 빈 칸 표시를 빼고 (improv.css, 2026-12-12)
  try { return await draw(box); } finally { box.classList.remove("is-capture"); }
}

async function draw(box) {
  const r = box.getBoundingClientRect();
  const k = Math.max(2, MIN_WIDTH / r.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(r.width * k); canvas.height = Math.round(r.height * k);
  const ctx = canvas.getContext("2d");
  ctx.scale(k, k);
  ctx.fillStyle = getComputedStyle(box).backgroundColor;
  ctx.fillRect(0, 0, r.width, r.height);

  // 1) 오선
  for (const svg of box.querySelectorAll("svg")) {
    const s = svg.getBoundingClientRect();
    ctx.drawImage(await svgImage(svg, s), s.left - r.left, s.top - r.top, s.width, s.height);
  }

  // 2) 글자: SVG 글자는 기준점(x, y)을 화면 좌표로 바꿔서
  for (const el of box.querySelectorAll("svg text")) {
    const cs = getComputedStyle(el), m = el.getScreenCTM();
    const p = new DOMPoint(+el.getAttribute("x"), +el.getAttribute("y")).matrixTransform(m);
    ctx.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * m.a}px ${cs.fontFamily}`;
    ctx.fillStyle = cs.fill;
    ctx.textAlign = cs.textAnchor === "middle" ? "center" : "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(el.textContent, p.x - r.left, p.y - r.top);
  }
  // HTML 글자(코드 기호)는 글자 덩어리마다 화면의 상자 위치로. 상자 높이 = 글꼴의 위·아래 높이라 위쪽 + 윗높이가 기준선
  ctx.textAlign = "left";
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement.closest("svg") || !n.data.trim() ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    range.selectNodeContents(n);
    const b = range.getClientRects()[0];
    if (!b) continue;
    const cs = getComputedStyle(n.parentElement);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    ctx.fillStyle = cs.color;
    const tm = ctx.measureText(n.data);
    const asc = tm.fontBoundingBoxAscent ?? b.height * 0.8, desc = tm.fontBoundingBoxDescent ?? b.height * 0.2;
    ctx.fillText(n.data, b.left - r.left, b.top - r.top + (b.height - asc - desc) / 2 + asc);
  }

  return await new Promise((ok, fail) => canvas.toBlob(blob => (blob ? ok(blob) : fail(new Error("toBlob"))), "image/png"));
}

/** 오선 SVG의 글자 뺀 복사본 → 이미지 (선·채우기의 굵기·색은 화면 CSS 값을 속성으로 박아 넣음) */
function svgImage(svg, size) {
  const copy = svg.cloneNode(true);
  const from = svg.querySelectorAll("*"), to = copy.querySelectorAll("*");
  from.forEach((el, i) => {
    const cs = getComputedStyle(el);
    for (const p of ["stroke", "stroke-width", "fill"]) to[i].setAttribute(p, cs.getPropertyValue(p));
  });
  copy.querySelectorAll("text").forEach(x => x.remove());
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", size.width); copy.setAttribute("height", size.height);
  const img = new Image();
  return new Promise((ok, fail) => {
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  });
}
