import { mix } from './color.js';
import { BUNDLE_SIZE, formatMoney, getPalette } from './currencies.js';

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

export function bundleSurfaces(image, currency) {
  const denom = currency.notes[0];
  const { base, accent } = getPalette(currency, denom);
  const top = surface(1024, Math.round(1024 * image.height / image.width));
  top.drawImage(image, 0, 0, 1024, top.canvas.height);
  const edge = surface(1024, 200);
  edge.fillStyle = mix('#fffdf3', base, 0.11);
  edge.fillRect(0, 0, 1024, 200);
  for (let i = 0; i < BUNDLE_SIZE; i++) {
    edge.lineWidth = i % 9 === 0 ? 4 : 1;
    edge.strokeStyle = `rgba(55,40,32,${0.21 + 0.19 * Math.sin(i * 0.46)})`;
    edge.beginPath();
    for (let x = 0; x <= 1024; x += 16) {
      edge.lineTo(x, i * 2 + Math.sin(x / 64 + i / 5) * 1.4);
    }
    edge.stroke();
  }
  const front = surface(1024, 200);
  front.drawImage(edge.canvas, 0, 0);
  for (const ctx of [front, top]) {
    const h = ctx.canvas.height;
    ctx.save();
    ctx.shadowColor = '#34241466';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 5;
    ctx.fillStyle = '#fffdf3';
    ctx.fillRect(407, -16, 210, h + 32);
    ctx.restore();
    ctx.fillStyle = mix(accent, '#af5a0b', 0.28);
    for (const x of [417, 585]) ctx.fillRect(x, 0, 22, h);
    ctx.fillStyle = mix(accent, '#763609', 0.53);
    ctx.save();
    ctx.translate(512, h / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (ctx === top) ctx.rotate(-Math.PI / 2);
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillText(ctx === top ? formatMoney(denom * BUNDLE_SIZE, currency) : currency.code, 0, 3, ctx === top ? h * 0.86 : 128);
    ctx.restore();
  }
  for (const ctx of [edge, front]) {
    const shade = ctx.createLinearGradient(0, 0, 0, 200);
    shade.addColorStop(0, '#37271d80');
    shade.addColorStop(0.16, '#37271d10');
    shade.addColorStop(0.76, '#ffffff16');
    shade.addColorStop(1, '#37271d70');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 1024, 200);
  }
  return [edge.canvas, front.canvas, top.canvas];
}

export function shadowSurface() {
  const ctx = surface(768, 448);
  ctx.fillStyle = '#271f2445';
  ctx.filter = 'blur(28px)';
  ctx.fillRect(140, 106, 512, 256);
  ctx.filter = 'blur(7px)';
  ctx.fillStyle = '#231c2138';
  ctx.fillRect(131, 99, 512, 256);
  return ctx.canvas;
}
