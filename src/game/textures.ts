import * as THREE from 'three';

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d')! };
}

function tex(c: HTMLCanvasElement, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let seed = 1337;
export function rnd() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

export function buildingTexture(base: string, winColor: string, litRatio = 0.45) {
  const { c, ctx } = canvas(256, 512);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 512);
  // subtle concrete noise
  for (let i = 0; i < 2200; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.06})`;
    ctx.fillRect(rnd() * 256, rnd() * 512, 2, 2);
  }
  const cols = 6;
  const rows = 14;
  const cw = 256 / cols;
  const ch = 512 / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const lit = rnd() < litRatio;
      ctx.fillStyle = lit ? winColor : 'rgba(20,26,34,0.92)';
      ctx.fillRect(x * cw + 5, y * ch + 6, cw - 10, ch - 12);
      if (lit) {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(x * cw + 5, y * ch + 6, cw - 10, 4);
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, y * ch + ch - 3, 256, 3);
  }
  return tex(c, 2, 3);
}

export function roadTexture() {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#2e2e32';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = `rgba(${rnd() > 0.5 ? 255 : 0},${rnd() > 0.5 ? 255 : 0},${rnd() > 0.5 ? 255 : 0},0.03)`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(230,230,220,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 18]);
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(235,235,225,0.8)';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  return tex(c, 1, 1);
}

export function crosswalkTexture() {
  const { c, ctx } = canvas(128, 128);
  ctx.fillStyle = '#2e2e32';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(240,240,235,0.9)';
  for (let i = 0; i < 6; i++) ctx.fillRect(10 + i * 20, 20, 12, 88);
  return tex(c);
}

export function grassTexture() {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#4a6b3a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const g = 90 + rnd() * 60;
    ctx.fillStyle = `rgb(${40 + rnd() * 30},${g},${30 + rnd() * 25})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  return tex(c, 40, 40);
}

export function rockTexture() {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#6d5f52';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) {
    const v = rnd();
    ctx.fillStyle = v > 0.5 ? `rgba(255,240,220,${rnd() * 0.1})` : `rgba(0,0,0,${rnd() * 0.14})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 3, 3);
  }
  return tex(c, 8, 8);
}

export function sandTexture() {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = '#d9c69a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  return tex(c, 30, 30);
}

export function facadeShopTexture(color: string, sign: string, signColor: string) {
  const { c, ctx } = canvas(256, 256);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = signColor;
  ctx.fillRect(16, 20, 224, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(sign, 128, 58);
  ctx.fillStyle = 'rgba(30,40,60,0.95)';
  ctx.fillRect(30, 110, 80, 130);
  ctx.fillRect(150, 110, 80, 130);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(30, 110, 80, 20);
  ctx.fillRect(150, 110, 80, 20);
  return tex(c);
}

export function billboardTexture(title: string, bg: string, fg: string) {
  const { c, ctx } = canvas(256, 128);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = fg;
  ctx.font = 'bold 34px Arial';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 76);
  return tex(c);
}

export function moneyTexture() {
  const { c, ctx } = canvas(64, 64);
  ctx.fillStyle = '#2e7d4f';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#a5d6a7';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 14, 52, 36);
  ctx.fillStyle = '#dcedc8';
  ctx.font = 'bold 20px Arial';
  ctx.textAlign = 'center';
  ctx.fillText('$', 32, 40);
  return tex(c);
}
