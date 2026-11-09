// Realistic material helpers: procedural grain / weave textures shared across furniture.
import * as THREE from 'three';

const texCache = new Map();

function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

function canvasTex(key, S, draw, { repeat = 1, srgb = true } = {}) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = S;
  draw(c.getContext('2d'), S);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  if (texCache.size > 80) { const k = texCache.keys().next().value; texCache.get(k).dispose(); texCache.delete(k); }
  texCache.set(key, t);
  return t;
}

// Light grayscale maps get multiplied by the material color.
function woodGrainTex() {
  return canvasTex('woodgrain', 512, (g, S) => {
    const r = rng(9);
    g.fillStyle = '#ededed'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 140; i++) {
      const y = r() * S, amp = 2 + r() * 6, ph = r() * 6, fr = 1 + r() * 2;
      g.strokeStyle = `rgba(90,70,50,${0.05 + r() * 0.14})`; g.lineWidth = 0.6 + r() * 2;
      g.beginPath();
      for (let x = 0; x <= S; x += 8) { const yy = y + Math.sin(ph + (x / S) * fr * Math.PI * 2) * amp; x ? g.lineTo(x, yy) : g.moveTo(x, yy); }
      g.stroke();
    }
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(80,55,35,0.18)'; g.beginPath(); g.ellipse(r() * S, r() * S, 14, 5, 0, 0, Math.PI * 2); g.fill(); }
  });
}

function weaveTex(type) {
  return canvasTex('weave-' + type, 256, (g, S) => {
    const r = rng(type.length * 31 + 7);
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, S, S);
    if (type === 'linen') {
      for (let y = 0; y < S; y += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`; g.fillRect(0, y, S, 1); }
      for (let x = 0; x < S; x += 2) { g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.05})`; g.fillRect(x, 0, 1, S); }
      for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.06})`; g.fillRect(r() * S, r() * S, 6 + r() * 20, 1); }
    } else if (type === 'boucle') {
      for (let i = 0; i < 2600; i++) {
        const x = r() * S, y = r() * S, rad = 1.5 + r() * 3.5;
        g.strokeStyle = `rgba(0,0,0,${0.06 + r() * 0.12})`; g.lineWidth = 1;
        g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.stroke();
      }
    } else if (type === 'velvet') {
      for (let i = 0; i < 60; i++) {
        const x = r() * S, y = r() * S, rad = 20 + r() * 60;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, `rgba(0,0,0,${r() * 0.06})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    } else if (type === 'leather') {
      for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.07})`; g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }
      for (let i = 0; i < 90; i++) {
        g.strokeStyle = `rgba(0,0,0,${0.04 + r() * 0.06})`; g.lineWidth = 0.7;
        g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 18; y += (r() - 0.5) * 18; g.lineTo(x, y); }
        g.stroke();
      }
    }
  }, { repeat: type === 'boucle' ? 2 : 3 });
}

function lighten(hex, f) {
  const c = new THREE.Color(hex), hsl = {};
  c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.min(1, hsl.l + f));
  return c;
}

export function wood(color, rough = 0.5) {
  return new THREE.MeshStandardMaterial({ color, map: woodGrainTex(), roughness: rough, envMapIntensity: 0.6 });
}

export function fabric(color, type = 'linen') {
  if (type === 'leather') {
    return new THREE.MeshPhysicalMaterial({ color, map: weaveTex('leather'), roughness: 0.48, clearcoat: 0.3, clearcoatRoughness: 0.45, envMapIntensity: 0.7 });
  }
  if (type === 'velvet') {
    return new THREE.MeshPhysicalMaterial({ color, map: weaveTex('velvet'), roughness: 0.85, sheen: 1, sheenRoughness: 0.35, sheenColor: lighten(color, 0.25), envMapIntensity: 0.4 });
  }
  return new THREE.MeshStandardMaterial({ color, map: weaveTex(type === 'boucle' ? 'boucle' : 'linen'), roughness: 1, envMapIntensity: 0.35 });
}

export function metal(color, rough = 0.3) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.9, roughness: rough, envMapIntensity: 1 });
}

export function plain(color, rough = 0.6, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: 0.5, ...extra });
}

export function glossy(color, rough = 0.15) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 0.8 });
}

export function rugTexture(pattern, c1, c2) {
  return canvasTex(`rug-${pattern}-${c1}-${c2}`, 512, (g, S) => {
    const r = rng(13);
    g.fillStyle = c1; g.fillRect(0, 0, S, S);
    g.strokeStyle = c2; g.fillStyle = c2;
    if (pattern === 'border') {
      g.lineWidth = 26; g.strokeRect(30, 30, S - 60, S - 60);
      g.lineWidth = 5; g.strokeRect(62, 62, S - 124, S - 124);
    } else if (pattern === 'stripes') {
      for (let y = 0; y < S; y += 64) { g.fillRect(0, y, S, 22); g.globalAlpha = 0.5; g.fillRect(0, y + 34, S, 6); g.globalAlpha = 1; }
    } else if (pattern === 'trellis') {
      g.lineWidth = 6;
      for (let y = -64; y < S + 64; y += 64) for (let x = -64; x < S + 64; x += 64) {
        g.beginPath(); g.moveTo(x + 32, y); g.quadraticCurveTo(x + 64, y + 32, x + 32, y + 64); g.quadraticCurveTo(x, y + 32, x + 32, y); g.stroke();
      }
    } else if (pattern === 'vintage') {
      g.lineWidth = 34; g.strokeRect(24, 24, S - 48, S - 48);
      g.globalAlpha = 0.85;
      g.beginPath(); g.ellipse(S / 2, S / 2, S * 0.22, S * 0.16, 0, 0, Math.PI * 2); g.fill();
      g.lineWidth = 4;
      for (let k = 1; k < 4; k++) { g.beginPath(); g.ellipse(S / 2, S / 2, S * (0.22 + k * 0.05), S * (0.16 + k * 0.05), 0, 0, Math.PI * 2); g.stroke(); }
      g.globalAlpha = 1;
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(255,255,255,${r() * 0.12})`; g.fillRect(r() * S, r() * S, 2, 2); }
    } else if (pattern === 'shag') {
      for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.1})` : `rgba(255,255,255,${r() * 0.12})`; g.fillRect(r() * S, r() * S, 2, 4); }
    }
    for (let i = 0; i < 14000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.05})`; g.fillRect(r() * S, r() * S, 1, 1); }
  });
}

export function tvPicture() {
  return canvasTex('tvpic', 512, (g, S) => {
    const sky = g.createLinearGradient(0, 0, 0, S * 0.65);
    sky.addColorStop(0, '#2c4d7a'); sky.addColorStop(0.6, '#e8a36b'); sky.addColorStop(1, '#f6d28e');
    g.fillStyle = sky; g.fillRect(0, 0, S, S);
    g.fillStyle = '#ffe8b0'; g.beginPath(); g.arc(S * 0.62, S * 0.5, S * 0.07, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5a4a6b'; g.beginPath(); g.moveTo(0, S * 0.62);
    [[0.15, 0.45], [0.3, 0.58], [0.48, 0.4], [0.7, 0.6], [0.85, 0.48], [1, 0.6]].forEach(([x, y]) => g.lineTo(x * S, y * S));
    g.lineTo(S, S); g.lineTo(0, S); g.fill();
    g.fillStyle = '#2d2a3d'; g.fillRect(0, S * 0.72, S, S * 0.28);
  });
}

export function skyTexture(top, bottom) {
  return canvasTex(`sky-${top}-${bottom}`, 64, (g, S) => {
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, top); gr.addColorStop(0.55, bottom); gr.addColorStop(1, bottom);
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  });
}
