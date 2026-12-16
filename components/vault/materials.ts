import { CanvasTexture, SRGBColorSpace } from "three";

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d")!;
}

function texture(ctx: CanvasRenderingContext2D) {
  const map = new CanvasTexture(ctx.canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Bake a studio lighting rig into a sphere map. This keeps the animated metal
// reflections inexpensive, even on devices without floating-point render targets.
export function studio(blue = false) {
  const size = 256;
  const ctx = surface(size, size);
  const pixels = ctx.createImageData(size, size);
  const band = (x: number, width: number) => Math.exp(-((x / width) ** 2));
  for (let i = 0; i < size * size; i++) {
    const x = 2 * (i % size) / size - 1;
    const y = 1 - 2 * Math.floor(i / size) / size;
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    // Reflection direction for a normal on the visible hemisphere.
    const u = 2 * x * z, v = 2 * y * z, w = 2 * z * z - 1;
    const top = band(v - .66 + .16 * u, .13);
    const strip = band(u + .65 + v * .28, .12);
    const edge = band(w + .85, .09);
    const bounce = band(v + .84 + .12 * u, .12);
    const key = band(u - .54 - v * .2, .17) * band(v - .35, .5);
    const light = top + strip + key + .8 * edge + .65 * bounce;
    const base = .48 + .27 * v + .22 * w - .4 * band(v + .48 - .2 * u, .19)
      + .1 * band(u + .35, .2) - .21 * band(u - .95, .12);
    const rim = Math.pow(1 - z, 4);
    const white = Math.max(0, light - .65) * 275 + rim * 135;
    const k = i * 4;
    pixels.data[k] = blue ? 12 + 10 * base + 18 * light + white * .59 : base * 246 + light * 204 + rim * 76;
    pixels.data[k + 1] = blue ? 12 + 66 * base + 71 * light + white * .62 : base * 252 + light * 212 + rim * 95;
    pixels.data[k + 2] = blue ? 100 + 180 * base + 80 * light + white : base * 268 + light * 212 + rim * 105 + 10;
    pixels.data[k + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return texture(ctx);
}

export function cardFace(layer: number) {
  const ctx = surface(1024, 644);
  const gradient = ctx.createLinearGradient(0, 0, 960, 630);
  const colors = [
    ["#283e6a", "#12264c", "#061026", "#112648", "#020921"],
    ["#619eff", "#286eff", "#184adb", "#1343d3", "#062886"],
    ["#9eabc6", "#f7fcff", "#c9d8f2", "#f5faff", "#a3b4d6"],
  ][layer];
  colors.forEach((color, i) => gradient.addColorStop(i / 4, color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 644);
  // Fine foil lines in the card surface.
  const foil = ctx.createLinearGradient(0, 600, 1010, 100);
  ["#5baaff22", "#859bff32", "#3565ed", "#72caff", "#4773f0"].forEach((color, i) =>
    foil.addColorStop(i / 4, color));
  ctx.strokeStyle = foil;
  for (let i = 0; i < 52; i++) {
    ctx.beginPath();
    ctx.moveTo(-10, 345 + i * 7);
    ctx.bezierCurveTo(490, 645 - i * 12, 545, 70 + i * 15, 1070, 26 + i * 6);
    ctx.lineWidth = i % 5 === 0 ? 1.9 : 1.15;
    ctx.stroke();
  }

  const pixels = ctx.getImageData(0, 0, 1024, 644);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (Math.random() - .5) * 11;
    for (let c = 0; c < 3; c++) pixels.data[i + c] += grain;
  }
  ctx.putImageData(pixels, 0, 0);

  if (layer) {
    const occlusion = ctx.createLinearGradient(0, 0, 12, 185);
    occlusion.addColorStop(0, "#000c3c00");
    occlusion.addColorStop(.38, "#000c3c18");
    occlusion.addColorStop(.9, "#00051aad");
    ctx.fillStyle = occlusion;
    ctx.fillRect(0, 0, 1024, 644);
    return texture(ctx);
  }

  ctx.fillStyle = "#f4f8ff";
  ctx.font = "bold 56px Arial, sans-serif";
  ctx.letterSpacing = "-2px";
  ctx.fillText("LocksAll", 72, 114);
  ctx.strokeStyle = "#e1ecfc";
  ctx.lineCap = "round";
  ctx.lineWidth = 7;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(878, 94, 22 + i * 15, -.57, .57);
    ctx.stroke();
  }
  const chrome = ctx.createLinearGradient(65, 300, 235, 360);
  ["#c1c9da","#fcfeff","#8999af","#dee4ee","#ffffff","#b7c0d3"].forEach((color, i) => chrome.addColorStop(i / 5, color));
  ctx.strokeStyle = "#26314a";
  ctx.lineWidth = 2.3;
  ctx.fillStyle = chrome;
  ctx.beginPath();
  ctx.roundRect(72, 245, 159, 124, 21);
  ctx.fill();
  ctx.stroke();
  ctx.stroke(new Path2D("M81 248L124 282 M81 364L124 332 M180 282L221 249 M180 332L221 364 M72 291H124 M72 324H124 M180 291H231 M180 324H231"));
  ctx.beginPath();
  ctx.roundRect(124, 269, 56, 78, 14);
  ctx.stroke();
  ctx.fillStyle = "#f3f7ff";
  ctx.shadowColor = "#000b";
  ctx.shadowOffsetY = 4;
  ctx.font = "500 52px monospace";
  ctx.letterSpacing = "2px";
  ctx.fillText("•••• •••• •••• 4829", 70, 558);
  ctx.shadowOffsetY = 0;
  ctx.globalAlpha = .72;
  for (const x of [852, 915]) {
    ctx.beginPath();
    ctx.arc(x, 532, 56, 0, Math.PI * 2);
    ctx.fill();
  }
  return texture(ctx);
}
