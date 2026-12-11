import * as THREE from 'three';

export interface ProceduralTextures {
  benchAlbedo: THREE.CanvasTexture;
  benchBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  manometerDial: THREE.CanvasTexture;
  proposalSheet: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  // 1. Phenolic dark-slate lab benchtop albedo + micro-grain bump
  const [benchC, benchCtx] = makeCanvas(512, 512);
  benchCtx.fillStyle = '#1b2631';
  benchCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(x) * 512;
    const py = Math.abs(y) * 512;
    benchCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.024)' : 'rgba(5,10,16,0.06)';
    benchCtx.fillRect(px, py, 2 + (i % 4), 1 + (i % 3));
  }
  // Subtle lab bench measurement grid lines
  benchCtx.strokeStyle = 'rgba(130, 175, 205, 0.05)';
  benchCtx.lineWidth = 1;
  for (let g = 0; g < 512; g += 64) {
    benchCtx.beginPath();
    benchCtx.moveTo(g, 0);
    benchCtx.lineTo(g, 512);
    benchCtx.stroke();
    benchCtx.beginPath();
    benchCtx.moveTo(0, g);
    benchCtx.lineTo(512, g);
    benchCtx.stroke();
  }
  const benchAlbedo = new THREE.CanvasTexture(benchC);
  benchAlbedo.colorSpace = THREE.SRGBColorSpace;
  benchAlbedo.wrapS = benchAlbedo.wrapT = THREE.RepeatWrapping;
  benchAlbedo.repeat.set(4, 4);
  benchAlbedo.anisotropy = maxAnisotropy;

  const [benchBumpC, benchBumpCtx] = makeCanvas(256, 256);
  benchBumpCtx.fillStyle = '#808080';
  benchBumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const px = Math.abs((Math.sin(i * 91.1) * 43758.5) % 1) * 256;
    const py = Math.abs((Math.sin(i * 37.7) * 29341.2) % 1) * 256;
    const shade = 110 + (i % 36);
    benchBumpCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    benchBumpCtx.fillRect(px, py, 2, 2);
  }
  const benchBump = new THREE.CanvasTexture(benchBumpC);
  benchBump.wrapS = benchBump.wrapT = THREE.RepeatWrapping;
  benchBump.repeat.set(4, 4);

  // 2. Warm walnut/teak display stand wood grain
  const [woodC, woodCtx] = makeCanvas(512, 512);
  woodCtx.fillStyle = '#5c3b24';
  woodCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.07) * 14 + Math.cos(y * 0.023) * 8;
    const tone = 68 + Math.floor(Math.sin(y * 0.14) * 14);
    woodCtx.fillStyle = `rgba(${tone + 26}, ${tone}, ${tone - 22}, 0.35)`;
    woodCtx.fillRect(0, y + (wave % 2), 512, 2);
  }
  const woodAlbedo = new THREE.CanvasTexture(woodC);
  woodAlbedo.colorSpace = THREE.SRGBColorSpace;
  woodAlbedo.wrapS = woodAlbedo.wrapT = THREE.RepeatWrapping;
  woodAlbedo.anisotropy = maxAnisotropy;

  const [woodBumpC, woodBumpCtx] = makeCanvas(256, 256);
  woodBumpCtx.fillStyle = '#808080';
  woodBumpCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 118 + Math.floor(Math.sin(y * 0.25) * 18);
    woodBumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    woodBumpCtx.fillRect(0, y, 256, 1.5);
  }
  const woodBump = new THREE.CanvasTexture(woodBumpC);
  woodBump.wrapS = woodBump.wrapT = THREE.RepeatWrapping;

  // 3. Analog Pressure Manometer Dial Face (-10 to +10 kPa relative to 101.3 kPa)
  const [dialC, dialCtx] = makeCanvas(512, 512);
  const cx = 256;
  const cy = 256;
  dialCtx.fillStyle = '#e8eff5';
  dialCtx.beginPath();
  dialCtx.arc(cx, cy, 248, 0, Math.PI * 2);
  dialCtx.fill();

  // Outer ring
  dialCtx.strokeStyle = '#94a3b8';
  dialCtx.lineWidth = 8;
  dialCtx.beginPath();
  dialCtx.arc(cx, cy, 232, 0, Math.PI * 2);
  dialCtx.stroke();

  // Colored vacuum (left, cyan-blue) & overpressure (right, amber-coral) arcs
  const startAngle = Math.PI * 0.78;
  const midAngle = Math.PI * 1.5;
  const endAngle = Math.PI * 2.22;

  dialCtx.lineWidth = 22;
  dialCtx.strokeStyle = '#0284c7';
  dialCtx.beginPath();
  dialCtx.arc(cx, cy, 194, startAngle, midAngle);
  dialCtx.stroke();

  dialCtx.strokeStyle = '#ea580c';
  dialCtx.beginPath();
  dialCtx.arc(cx, cy, 194, midAngle, endAngle);
  dialCtx.stroke();

  // Tick marks (-10 to +10 kPa)
  dialCtx.save();
  dialCtx.translate(cx, cy);
  for (let i = -10; i <= 10; i++) {
    const t = (i + 10) / 20;
    const angle = startAngle + t * (endAngle - startAngle);
    const isMajor = i % 2 === 0;
    const rOuter = 178;
    const rInner = isMajor ? 146 : 160;

    dialCtx.strokeStyle = '#0f172a';
    dialCtx.lineWidth = isMajor ? 5 : 2.5;
    dialCtx.beginPath();
    dialCtx.moveTo(Math.cos(angle) * rInner, Math.sin(angle) * rInner);
    dialCtx.lineTo(Math.cos(angle) * rOuter, Math.sin(angle) * rOuter);
    dialCtx.stroke();

    if (i % 5 === 0) {
      dialCtx.fillStyle = '#0f172a';
      dialCtx.font = 'bold 28px monospace';
      dialCtx.textAlign = 'center';
      dialCtx.textBaseline = 'middle';
      const labelR = 114;
      dialCtx.fillText(
        i > 0 ? `+${i}` : `${i}`,
        Math.cos(angle) * labelR,
        Math.sin(angle) * labelR
      );
    }
  }
  dialCtx.restore();

  dialCtx.fillStyle = '#0f172a';
  dialCtx.font = 'bold 23px sans-serif';
  dialCtx.textAlign = 'center';
  dialCtx.fillText('ΔP MANOMETER', cx, 326);
  dialCtx.fillStyle = '#334155';
  dialCtx.font = 'bold 19px monospace';
  dialCtx.fillText('kPa (rel. 101.3)', cx, 358);
  dialCtx.fillStyle = '#0369a1';
  dialCtx.font = 'bold 17px sans-serif';
  dialCtx.fillText('INHALE (-)', 142, 400);
  dialCtx.fillStyle = '#c2410c';
  dialCtx.fillText('EXHALE (+)', 370, 400);

  const manometerDial = new THREE.CanvasTexture(dialC);
  manometerDial.colorSpace = THREE.SRGBColorSpace;
  manometerDial.anisotropy = maxAnisotropy;

  // 4. Printed Biophysics Proposal sheet on the bench clipboard
  const [sheetC, sheetCtx] = makeCanvas(512, 680);
  sheetCtx.fillStyle = '#f8fafc';
  sheetCtx.fillRect(0, 0, 512, 680);
  sheetCtx.fillStyle = '#164e63';
  sheetCtx.fillRect(32, 36, 448, 56);
  sheetCtx.fillStyle = '#ffffff';
  sheetCtx.font = 'bold 22px sans-serif';
  sheetCtx.fillText('BIOPHYSICS PROJECT PROPOSAL', 52, 72);

  sheetCtx.fillStyle = '#0f172a';
  sheetCtx.font = 'bold 18px sans-serif';
  sheetCtx.fillText('A Simple Model of Human Breathing', 34, 128);
  sheetCtx.fillStyle = '#475569';
  sheetCtx.font = '15px sans-serif';
  sheetCtx.fillText('Boyle’s Law:  P₁ · V₁ = P₂ · V₂', 34, 162);

  // Mini schematic sketch
  sheetCtx.strokeStyle = '#0e7490';
  sheetCtx.lineWidth = 4;
  sheetCtx.strokeRect(156, 200, 200, 260);
  sheetCtx.strokeStyle = '#e11d48';
  sheetCtx.beginPath();
  sheetCtx.arc(216, 330, 34, 0, Math.PI * 2);
  sheetCtx.arc(296, 330, 34, 0, Math.PI * 2);
  sheetCtx.stroke();

  // Lines of notes
  sheetCtx.fillStyle = '#cbd5e1';
  for (let l = 0; l < 6; l++) {
    sheetCtx.fillRect(36, 500 + l * 24, l % 2 === 0 ? 420 : 340, 8);
  }
  const proposalSheet = new THREE.CanvasTexture(sheetC);
  proposalSheet.colorSpace = THREE.SRGBColorSpace;
  proposalSheet.anisotropy = maxAnisotropy;

  // 5. Soft radial contact shadow
  const [shadC, shadCtx] = makeCanvas(256, 256);
  const grad = shadCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 8, 14, 0.72)');
  grad.addColorStop(0.55, 'rgba(3, 8, 14, 0.34)');
  grad.addColorStop(1, 'rgba(3, 8, 14, 0)');
  shadCtx.fillStyle = grad;
  shadCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadC);

  return {
    benchAlbedo,
    benchBump,
    woodAlbedo,
    woodBump,
    manometerDial,
    proposalSheet,
    contactShadow,
    dispose: () => {
      benchAlbedo.dispose();
      benchBump.dispose();
      woodAlbedo.dispose();
      woodBump.dispose();
      manometerDial.dispose();
      proposalSheet.dispose();
      contactShadow.dispose();
    },
  };
}
