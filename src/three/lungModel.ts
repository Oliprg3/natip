import * as THREE from 'three';
import { BiophysicsState } from '../physics/biophysics';
import { LungMaterialPalette } from './materials';

export interface LabelAnchor {
  id: string;
  label: string;
  sublabel: string;
  object: THREE.Object3D;
  localOffset: THREE.Vector3;
}

export interface LungApparatus {
  root: THREE.Group;
  standGroup: THREE.Group;
  bottleGroup: THREE.Group;
  coverGroup: THREE.Group;
  sealGroup: THREE.Group;
  tubeGroup: THREE.Group;
  leftLungGroup: THREE.Group;
  rightLungGroup: THREE.Group;
  diaphragmGroup: THREE.Group;
  manometerGroup: THREE.Group;
  needlePivot: THREE.Group;
  diaphragmHitMesh: THREE.Mesh;
  sealHitMesh: THREE.Mesh;
  interactables: THREE.Object3D[];
  labelAnchors: LabelAnchor[];
  update: (
    state: BiophysicsState,
    explodeFactor: number,
    showCover: boolean,
    hoveredTarget: 'diaphragm' | 'seal' | null,
    sealLeakPulse: number,
    dt: number
  ) => void;
  dispose: () => void;
}

function createRoundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return s;
}

/**
 * Builds a custom radially-subdivided disc BufferGeometry for the flexible rubber diaphragm
 * so we can deform vertex Y positions smoothly in-place without GC allocations.
 */
function createDiaphragmMembraneGeometry(
  radius: number,
  radialRings: number,
  angularSegs: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let rIdx = 0; rIdx <= radialRings; rIdx++) {
    const t = rIdx / radialRings;
    const rad = t * radius;
    for (let aIdx = 0; aIdx <= angularSegs; aIdx++) {
      const theta = (aIdx / angularSegs) * Math.PI * 2;
      const x = Math.cos(theta) * rad;
      const z = Math.sin(theta) * rad;
      positions.push(x, 0, z);
      uvs.push(0.5 + (x / (radius * 2)), 0.5 + (z / (radius * 2)));
    }
  }

  const stride = angularSegs + 1;
  for (let rIdx = 0; rIdx < radialRings; rIdx++) {
    for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
      const a = rIdx * stride + aIdx;
      const b = a + 1;
      const c = (rIdx + 1) * stride + aIdx;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createLungApparatus(materials: LungMaterialPalette): LungApparatus {
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };

  const root = new THREE.Group();
  root.position.set(0, 0, 0);

  // ------------------------------------------------------------------
  // 0. Lab Benchtop + Contact Shadow
  // ------------------------------------------------------------------
  const benchGeo = track(new THREE.PlaneGeometry(26, 20));
  const benchMesh = new THREE.Mesh(benchGeo, materials.bench);
  benchMesh.rotation.x = -Math.PI / 2;
  benchMesh.position.y = 0;
  benchMesh.receiveShadow = true;
  root.add(benchMesh);

  const shadowGeo = track(new THREE.PlaneGeometry(4.4, 3.6));
  const shadowMesh = new THREE.Mesh(shadowGeo, materials.contactShadow);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.set(0, 0.012, 0);
  root.add(shadowMesh);

  // ------------------------------------------------------------------
  // 1. Display Stand & Support Hardware (grounded flush at y = 0)
  // ------------------------------------------------------------------
  const standGroup = new THREE.Group();
  root.add(standGroup);

  const footGeo = track(new THREE.CylinderGeometry(0.12, 0.14, 0.06, 20));
  const footCoords: [number, number][] = [
    [-1.35, -0.92],
    [1.35, -0.92],
    [-1.35, 0.92],
    [1.35, 0.92],
  ];
  footCoords.forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, materials.rubberFoot);
    foot.position.set(fx, 0.03, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    standGroup.add(foot);
  });

  const baseShape = createRoundedRectShape(3.25, 2.35, 0.18);
  const baseGeo = track(
    new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.15,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
    })
  );
  baseGeo.rotateX(Math.PI / 2);
  const baseMesh = new THREE.Mesh(baseGeo, materials.woodBase);
  baseMesh.position.set(0, 0.24, 0);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  standGroup.add(baseMesh);

  // Brass front plaque
  const plaqueGeo = track(new THREE.BoxGeometry(1.15, 0.11, 0.03));
  const plaqueMesh = new THREE.Mesh(plaqueGeo, materials.brushedBrass);
  plaqueMesh.position.set(0, 0.15, 1.19);
  plaqueMesh.castShadow = true;
  standGroup.add(plaqueMesh);

  // Upright stainless rod + base flange
  const flangeGeo = track(new THREE.CylinderGeometry(0.16, 0.2, 0.09, 24));
  const flangeMesh = new THREE.Mesh(flangeGeo, materials.brushedBrass);
  flangeMesh.position.set(-1.24, 0.285, -0.34);
  flangeMesh.castShadow = true;
  standGroup.add(flangeMesh);

  const rodGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 3.38, 24));
  const rodMesh = new THREE.Mesh(rodGeo, materials.stainlessSteel);
  rodMesh.position.set(-1.24, 1.98, -0.34);
  rodMesh.castShadow = true;
  standGroup.add(rodMesh);

  const topFinialGeo = track(new THREE.SphereGeometry(0.08, 20, 16));
  const topFinial = new THREE.Mesh(topFinialGeo, materials.brushedBrass);
  topFinial.position.set(-1.24, 3.68, -0.34);
  standGroup.add(topFinial);

  // Upper neck clamp arm reaching from upright rod to bottle neck
  const upperClampCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.24, 2.88, -0.34),
    new THREE.Vector3(-0.68, 2.88, -0.22),
    new THREE.Vector3(-0.24, 2.88, 0),
  ]);
  const upperArmGeo = track(new THREE.TubeGeometry(upperClampCurve, 20, 0.035, 12, false));
  const upperArm = new THREE.Mesh(upperArmGeo, materials.stainlessSteel);
  upperArm.castShadow = true;
  standGroup.add(upperArm);

  const neckCollarGeo = track(new THREE.TorusGeometry(0.245, 0.032, 14, 32, Math.PI * 1.65));
  const neckCollar = new THREE.Mesh(neckCollarGeo, materials.brushedBrass);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.rotation.z = 0.55;
  neckCollar.position.set(0, 2.88, 0);
  standGroup.add(neckCollar);

  const clampBlockGeo = track(new THREE.CylinderGeometry(0.095, 0.095, 0.16, 18));
  const clampBlockUpper = new THREE.Mesh(clampBlockGeo, materials.brushedBrass);
  clampBlockUpper.position.set(-1.24, 2.88, -0.34);
  standGroup.add(clampBlockUpper);

  // Lower bottle cradle arm at y = 1.18
  const lowerArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-1.24, 1.18, -0.34),
    new THREE.Vector3(-1.05, 1.18, -0.2),
    new THREE.Vector3(-0.87, 1.18, 0),
  ]);
  const lowerArmGeo = track(new THREE.TubeGeometry(lowerArmCurve, 16, 0.035, 12, false));
  const lowerArm = new THREE.Mesh(lowerArmGeo, materials.stainlessSteel);
  lowerArm.castShadow = true;
  standGroup.add(lowerArm);

  const clampBlockLower = new THREE.Mesh(clampBlockGeo, materials.brushedBrass);
  clampBlockLower.position.set(-1.24, 1.18, -0.34);
  standGroup.add(clampBlockLower);

  // Open C-clamp facing cleanly forward (+Z) while wrapping left/back/right
  const cradleRingGeo = track(new THREE.TorusGeometry(0.875, 0.026, 12, 48, Math.PI * 1.45));
  const cradleRing = new THREE.Mesh(cradleRingGeo, materials.rubberFoot);
  cradleRing.rotation.x = Math.PI / 2;
  cradleRing.rotation.z = Math.PI * 0.775;
  cradleRing.position.set(0, 1.18, 0);
  standGroup.add(cradleRing);

  // ------------------------------------------------------------------
  // 2. Analog Pressure Manometer (mounted on right-side stand arm)
  // ------------------------------------------------------------------
  const manometerGroup = new THREE.Group();
  manometerGroup.position.set(1.28, 1.56, 0.16);
  manometerGroup.rotation.y = -0.26;
  root.add(manometerGroup);

  // Mounting stem from wooden base up to gauge
  const gaugeStemGeo = track(new THREE.CylinderGeometry(0.036, 0.042, 1.32, 16));
  const gaugeStem = new THREE.Mesh(gaugeStemGeo, materials.brushedBrass);
  gaugeStem.position.set(0, -0.66, -0.06);
  gaugeStem.castShadow = true;
  manometerGroup.add(gaugeStem);

  const gaugeFlange = new THREE.Mesh(flangeGeo, materials.brushedBrass);
  gaugeFlange.scale.setScalar(0.7);
  gaugeFlange.position.set(0, -1.29, -0.06);
  manometerGroup.add(gaugeFlange);

  // Brass cylindrical bezel housing
  const bezelGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 36));
  bezelGeo.rotateX(Math.PI / 2);
  const bezelMesh = new THREE.Mesh(bezelGeo, materials.brushedBrass);
  bezelMesh.castShadow = true;
  manometerGroup.add(bezelMesh);

  const bezelRimGeo = track(new THREE.TorusGeometry(0.34, 0.032, 14, 36));
  const bezelRim = new THREE.Mesh(bezelRimGeo, materials.brushedBrass);
  bezelRim.position.z = 0.065;
  manometerGroup.add(bezelRim);

  // Dial face (offset forward to avoid z-fighting)
  const dialGeo = track(new THREE.CircleGeometry(0.32, 36));
  const dialMesh = new THREE.Mesh(dialGeo, materials.manometerDial);
  dialMesh.position.z = 0.072;
  manometerGroup.add(dialMesh);

  // Rotating needle pivot
  const needlePivot = new THREE.Group();
  needlePivot.position.set(0, 0, 0.084);
  manometerGroup.add(needlePivot);

  const needleGeo = track(new THREE.BoxGeometry(0.022, 0.24, 0.01));
  const needleMesh = new THREE.Mesh(needleGeo, materials.manometerNeedle);
  needleMesh.position.y = 0.09;
  needlePivot.add(needleMesh);

  const needleCapGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 16));
  needleCapGeo.rotateX(Math.PI / 2);
  const needleCap = new THREE.Mesh(needleCapGeo, materials.brushedBrass);
  needlePivot.add(needleCap);

  // Flexible silicone sensor tube from bottle side tap flush to manometer top port
  const sensorCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.84, 2.15, 0.04),
    new THREE.Vector3(1.12, 2.16, 0.1),
    new THREE.Vector3(1.27, 2.02, 0.14),
    new THREE.Vector3(1.28, 1.88, 0.14),
  ]);
  const sensorTubeGeo = track(new THREE.TubeGeometry(sensorCurve, 28, 0.022, 10, false));
  const sensorTube = new THREE.Mesh(sensorTubeGeo, materials.tracheaTube);
  root.add(sensorTube);

  const bottleTapGeo = track(new THREE.CylinderGeometry(0.04, 0.052, 0.1, 14));
  bottleTapGeo.rotateZ(-Math.PI / 2);
  const bottleTap = new THREE.Mesh(bottleTapGeo, materials.brushedBrass);
  bottleTap.position.set(0.85, 2.15, 0.04);
  root.add(bottleTap);

  // ------------------------------------------------------------------
  // 3. Clear Plastic Bottle Chamber (Cut bottom at y = 1.02, Neck lip y = 3.22)
  // ------------------------------------------------------------------
  const bottleGroup = new THREE.Group();
  root.add(bottleGroup);

  const bottleProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.865, 1.02), // Flared cut rim
    new THREE.Vector2(0.84, 1.08),
    new THREE.Vector2(0.84, 1.46),
    new THREE.Vector2(0.805, 1.51), // Structural rib 1
    new THREE.Vector2(0.84, 1.56),
    new THREE.Vector2(0.84, 1.92),
    new THREE.Vector2(0.805, 1.97), // Structural rib 2
    new THREE.Vector2(0.84, 2.02),
    new THREE.Vector2(0.84, 2.26),
    new THREE.Vector2(0.74, 2.52), // Shoulder curve
    new THREE.Vector2(0.52, 2.72),
    new THREE.Vector2(0.24, 2.86),
    new THREE.Vector2(0.22, 2.94), // Neck
    new THREE.Vector2(0.22, 3.16),
    new THREE.Vector2(0.255, 3.2), // Neck lip
    new THREE.Vector2(0.22, 3.23),
  ];

  const bottleGeo = track(new THREE.LatheGeometry(bottleProfile, 48));
  const bottleMesh = new THREE.Mesh(bottleGeo, materials.bottlePet);
  bottleMesh.renderOrder = 2;
  bottleGroup.add(bottleMesh);

  // Crisp cut-edge rim ring at bottom of bottle
  const cutRimGeo = track(new THREE.TorusGeometry(0.855, 0.016, 12, 48));
  const cutRim = new THREE.Mesh(cutRimGeo, materials.tracheaTube);
  cutRim.rotation.x = Math.PI / 2;
  cutRim.position.y = 1.02;
  bottleGroup.add(cutRim);

  // ------------------------------------------------------------------
  // 4. Protective Transparent Cover (Explodable Display Shield)
  // ------------------------------------------------------------------
  const coverGroup = new THREE.Group();
  root.add(coverGroup);

  const coverCylinderGeo = track(new THREE.CylinderGeometry(1.18, 1.18, 2.95, 8, 1, true));
  const coverCylinder = new THREE.Mesh(coverCylinderGeo, materials.acrylicCover);
  coverCylinder.position.y = 1.92;
  coverCylinder.renderOrder = 3;
  coverGroup.add(coverCylinder);

  const coverTopRingGeo = track(new THREE.TorusGeometry(1.18, 0.025, 10, 8));
  const coverTopRing = new THREE.Mesh(coverTopRingGeo, materials.brushedBrass);
  coverTopRing.rotation.x = Math.PI / 2;
  coverTopRing.rotation.z = Math.PI / 8;
  coverTopRing.position.y = 3.4;
  coverGroup.add(coverTopRing);

  const coverBottomRing = new THREE.Mesh(coverTopRingGeo, materials.brushedBrass);
  coverBottomRing.rotation.x = Math.PI / 2;
  coverBottomRing.rotation.z = Math.PI / 8;
  coverBottomRing.position.y = 0.44;
  coverGroup.add(coverBottomRing);

  // ------------------------------------------------------------------
  // 5. Modelling Clay / Putty Neck Seal & Electrical Tape
  // ------------------------------------------------------------------
  const sealGroup = new THREE.Group();
  sealGroup.position.set(0, 3.16, 0);
  root.add(sealGroup);

  const puttyProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.075, -0.06),
    new THREE.Vector2(0.24, -0.06),
    new THREE.Vector2(0.285, 0.01),
    new THREE.Vector2(0.25, 0.11),
    new THREE.Vector2(0.15, 0.17),
    new THREE.Vector2(0.085, 0.18),
  ];
  const puttyGeo = track(new THREE.LatheGeometry(puttyProfile, 32));
  const puttyMesh = new THREE.Mesh(puttyGeo, materials.puttyClay);
  puttyMesh.castShadow = true;
  sealGroup.add(puttyMesh);

  const tapeGeo = track(new THREE.CylinderGeometry(0.262, 0.268, 0.09, 32, 1, true));
  const tapeMesh = new THREE.Mesh(tapeGeo, materials.sealTape);
  tapeMesh.position.y = -0.03;
  sealGroup.add(tapeMesh);

  // Invisible simplified proxy collider for clicking the putty seal easily
  const sealHitGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.38, 16));
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const sealHitMesh = new THREE.Mesh(sealHitGeo, hitMat);
  sealHitMesh.position.y = 0.05;
  sealHitMesh.userData.interactId = 'seal';
  sealGroup.add(sealHitMesh);

  // ------------------------------------------------------------------
  // 6. Y-Tube / Flexible Straw Assembly
  // ------------------------------------------------------------------
  const tubeGroup = new THREE.Group();
  root.add(tubeGroup);

  // Main trachea stem
  const tracheaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 3.84, 0),
    new THREE.Vector3(0, 3.25, 0),
    new THREE.Vector3(0, 2.52, 0),
  ]);
  const tracheaGeo = track(new THREE.TubeGeometry(tracheaCurve, 20, 0.072, 18, false));
  const tracheaMesh = new THREE.Mesh(tracheaGeo, materials.tracheaTube);
  tracheaMesh.renderOrder = 1;
  tubeGroup.add(tracheaMesh);

  // Flared intake mouthpiece at top
  const mouthpieceGeo = track(new THREE.TorusGeometry(0.088, 0.02, 12, 24));
  const mouthpiece = new THREE.Mesh(mouthpieceGeo, materials.tracheaTube);
  mouthpiece.rotation.x = Math.PI / 2;
  mouthpiece.position.y = 3.84;
  tubeGroup.add(mouthpiece);

  // Y-splitter junction collar
  const splitterGeo = track(new THREE.SphereGeometry(0.098, 20, 16));
  const splitterMesh = new THREE.Mesh(splitterGeo, materials.tracheaTube);
  splitterMesh.position.set(0, 2.52, 0);
  tubeGroup.add(splitterMesh);

  // Left & Right Bronchi branches
  const leftBronchusCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.52, 0),
    new THREE.Vector3(-0.18, 2.34, 0),
    new THREE.Vector3(-0.34, 2.12, 0),
  ]);
  const rightBronchusCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2.52, 0),
    new THREE.Vector3(0.18, 2.34, 0),
    new THREE.Vector3(0.34, 2.12, 0),
  ]);
  const leftBronchusGeo = track(new THREE.TubeGeometry(leftBronchusCurve, 16, 0.052, 14, false));
  const rightBronchusGeo = track(new THREE.TubeGeometry(rightBronchusCurve, 16, 0.052, 14, false));

  const leftBronchus = new THREE.Mesh(leftBronchusGeo, materials.tracheaTube);
  const rightBronchus = new THREE.Mesh(rightBronchusGeo, materials.tracheaTube);
  leftBronchus.renderOrder = 1;
  rightBronchus.renderOrder = 1;
  tubeGroup.add(leftBronchus, rightBronchus);

  // ------------------------------------------------------------------
  // 7. Left & Right Lung Balloons (anchored at bronchus tips)
  // ------------------------------------------------------------------
  const balloonProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.072, -0.06),
    new THREE.Vector2(0.18, -0.18),
    new THREE.Vector2(0.285, -0.36),
    new THREE.Vector2(0.31, -0.56),
    new THREE.Vector2(0.25, -0.74),
    new THREE.Vector2(0.12, -0.85),
    new THREE.Vector2(0.0, -0.88),
  ];
  const balloonGeo = track(new THREE.LatheGeometry(balloonProfile, 32));
  const knotBandGeo = track(new THREE.TorusGeometry(0.064, 0.015, 10, 20));

  const leftLungGroup = new THREE.Group();
  leftLungGroup.position.set(-0.34, 2.12, 0);
  leftLungGroup.rotation.z = -0.08;
  root.add(leftLungGroup);

  const leftBalloon = new THREE.Mesh(balloonGeo, materials.lungLatex);
  leftBalloon.castShadow = true;
  leftBalloon.renderOrder = 1;
  leftLungGroup.add(leftBalloon);

  const leftKnot = new THREE.Mesh(knotBandGeo, materials.sealTape);
  leftKnot.rotation.x = Math.PI / 2;
  leftKnot.position.y = -0.02;
  leftLungGroup.add(leftKnot);

  const rightLungGroup = new THREE.Group();
  rightLungGroup.position.set(0.34, 2.12, 0);
  rightLungGroup.rotation.z = 0.08;
  root.add(rightLungGroup);

  const rightBalloon = new THREE.Mesh(balloonGeo, materials.lungLatex);
  rightBalloon.castShadow = true;
  rightBalloon.renderOrder = 1;
  rightLungGroup.add(rightBalloon);

  const rightKnot = new THREE.Mesh(knotBandGeo, materials.sealTape);
  rightKnot.rotation.x = Math.PI / 2;
  rightKnot.position.y = -0.02;
  rightLungGroup.add(rightKnot);

  // ------------------------------------------------------------------
  // 8. Flexible Rubber Diaphragm Sheet & Ergonomic Pull Handle
  // ------------------------------------------------------------------
  const diaphragmGroup = new THREE.Group();
  diaphragmGroup.position.set(0, 1.02, 0);
  root.add(diaphragmGroup);

  const diaphragmRadius = 0.85;
  const membraneGeo = track(createDiaphragmMembraneGeometry(diaphragmRadius, 18, 40));
  const membraneMesh = new THREE.Mesh(membraneGeo, materials.diaphragmRubber);
  membraneMesh.castShadow = true;
  membraneMesh.receiveShadow = true;
  diaphragmGroup.add(membraneMesh);

  // Outer rubber mounting ring clamping diaphragm around bottle bottom
  const diaphragmBandGeo = track(new THREE.TorusGeometry(0.86, 0.032, 14, 48));
  const diaphragmBand = new THREE.Mesh(diaphragmBandGeo, materials.sealTape);
  diaphragmBand.rotation.x = Math.PI / 2;
  diaphragmBand.position.y = 0.01;
  diaphragmGroup.add(diaphragmBand);

  // Sculpted pull handle hanging beneath center of diaphragm
  const pullAssembly = new THREE.Group();
  diaphragmGroup.add(pullAssembly);

  const pullDiscGeo = track(new THREE.CylinderGeometry(0.14, 0.11, 0.04, 24));
  const pullDisc = new THREE.Mesh(pullDiscGeo, materials.pullHandle);
  pullDisc.position.y = -0.02;
  pullAssembly.add(pullDisc);

  const pullStemGeo = track(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 18));
  const pullStem = new THREE.Mesh(pullStemGeo, materials.pullHandle);
  pullStem.position.y = -0.10;
  pullAssembly.add(pullStem);

  const pullKnobGeo = track(new THREE.TorusGeometry(0.085, 0.028, 12, 24));
  const pullKnob = new THREE.Mesh(pullKnobGeo, materials.pullHandle);
  pullKnob.position.y = -0.22;
  pullAssembly.add(pullKnob);

  // Generous invisible collider around the diaphragm & pull tab for effortless drag
  const diaphragmHitGeo = track(new THREE.CylinderGeometry(0.95, 0.95, 0.72, 20));
  const diaphragmHitMesh = new THREE.Mesh(diaphragmHitGeo, hitMat);
  diaphragmHitMesh.position.y = -0.16;
  diaphragmHitMesh.userData.interactId = 'diaphragm';
  diaphragmGroup.add(diaphragmHitMesh);

  // ------------------------------------------------------------------
  // 9. Lab Benchtop Props (Clipboard Proposal Sheet + Spare Balloons Tray)
  // ------------------------------------------------------------------
  const propsGroup = new THREE.Group();
  root.add(propsGroup);

  const clipboardGroup = new THREE.Group();
  clipboardGroup.position.set(-2.55, 0.025, -0.35);
  clipboardGroup.rotation.y = 0.28;
  propsGroup.add(clipboardGroup);

  const boardGeo = track(new THREE.BoxGeometry(1.02, 0.04, 1.36));
  const boardMesh = new THREE.Mesh(boardGeo, materials.woodBase);
  boardMesh.castShadow = true;
  boardMesh.receiveShadow = true;
  clipboardGroup.add(boardMesh);

  const paperGeo = track(new THREE.PlaneGeometry(0.88, 1.18));
  const paperMesh = new THREE.Mesh(paperGeo, materials.proposalPaper);
  paperMesh.rotation.x = -Math.PI / 2;
  paperMesh.position.y = 0.022;
  paperMesh.receiveShadow = true;
  clipboardGroup.add(paperMesh);

  const clipGeo = track(new THREE.BoxGeometry(0.32, 0.045, 0.12));
  const clipMesh = new THREE.Mesh(clipGeo, materials.stainlessSteel);
  clipMesh.position.set(0, 0.038, -0.6);
  clipboardGroup.add(clipMesh);

  // Tray with spare balloons & ruler on right side of bench
  const trayGroup = new THREE.Group();
  trayGroup.position.set(2.35, 0.02, 0.72);
  trayGroup.rotation.y = -0.2;
  propsGroup.add(trayGroup);

  const trayGeo = track(new THREE.CylinderGeometry(0.5, 0.44, 0.05, 24));
  const trayMesh = new THREE.Mesh(trayGeo, materials.stainlessSteel);
  trayMesh.castShadow = true;
  trayMesh.receiveShadow = true;
  trayGroup.add(trayMesh);

  const spareBalloonGeo = track(new THREE.CapsuleGeometry(0.06, 0.18, 8, 12));
  const spare1 = new THREE.Mesh(spareBalloonGeo, materials.lungLatex);
  spare1.rotation.z = Math.PI / 2;
  spare1.rotation.y = 0.4;
  spare1.position.set(-0.1, 0.08, 0.08);
  trayGroup.add(spare1);

  const spare2 = new THREE.Mesh(spareBalloonGeo, materials.diaphragmRubber);
  spare2.rotation.z = Math.PI / 2;
  spare2.rotation.y = -0.5;
  spare2.position.set(0.12, 0.08, -0.06);
  trayGroup.add(spare2);

  // Label Anchors for 3D-to-2D projected callouts (well-separated to avoid overlap)
  const labelAnchors: LabelAnchor[] = [
    {
      id: 'tube',
      label: 'Trachea & Y-Tube',
      sublabel: 'Airway conduit',
      object: splitterMesh,
      localOffset: new THREE.Vector3(-0.32, 1.08, 0),
    },
    {
      id: 'seal',
      label: 'Putty / Clay Seal',
      sublabel: 'Airtight neck barrier',
      object: puttyMesh,
      localOffset: new THREE.Vector3(0.46, 0.05, 0),
    },
    {
      id: 'bottle',
      label: 'Clear Bottle Chamber',
      sublabel: 'Thoracic chest cavity',
      object: bottleGroup,
      localOffset: new THREE.Vector3(-0.92, 1.9, 0),
    },
    {
      id: 'lungs',
      label: 'Lung Balloons',
      sublabel: 'Expand via ΔP',
      object: rightLungGroup,
      localOffset: new THREE.Vector3(0.36, -0.45, 0),
    },
    {
      id: 'diaphragm',
      label: 'Diaphragm Sheet',
      sublabel: 'Drag down to inhale',
      object: pullAssembly,
      localOffset: new THREE.Vector3(0, -0.22, 0.45),
    },
    {
      id: 'manometer',
      label: 'ΔP Manometer',
      sublabel: 'Chamber pressure',
      object: manometerGroup,
      localOffset: new THREE.Vector3(0, 0.48, 0),
    },
  ];

  // Store initial membrane XZ coordinates for fast zero-GC deformation
  const memPosAttr = membraneGeo.getAttribute('position') as THREE.BufferAttribute;
  const memCount = memPosAttr.count;
  const memRadiusSq = new Float32Array(memCount);
  for (let i = 0; i < memCount; i++) {
    const x = memPosAttr.getX(i);
    const z = memPosAttr.getZ(i);
    memRadiusSq[i] = Math.sqrt(x * x + z * z) / diaphragmRadius;
  }

  let currentExplode = 0;
  let currentNeedleAngle = 0;
  const baseLungColor = new THREE.Color(0xe64860);
  const stretchedLungColor = new THREE.Color(0xff6b82);
  const intactPuttyColor = new THREE.Color(0x89a7b8);
  const leakPuttyColor = new THREE.Color(0xf59e0b);

  const update = (
    state: BiophysicsState,
    explodeFactor: number,
    showCover: boolean,
    hoveredTarget: 'diaphragm' | 'seal' | null,
    sealLeakPulse: number,
    dt: number
  ) => {
    const dampAlpha = 1 - Math.exp(-9 * dt);
    currentExplode += (explodeFactor - currentExplode) * dampAlpha;

    // 1. Exploded-view smooth offsets
    coverGroup.visible = showCover || currentExplode > 0.04;
    coverGroup.position.set(0, currentExplode * 1.45, -currentExplode * 1.25);
    materials.acrylicCover.opacity = (showCover ? 1 : 0) * (currentExplode > 0.05 ? 0.5 : 0.9);

    bottleGroup.position.set(0, currentExplode * 0.22, 0);
    sealGroup.position.set(
      0,
      3.16 + currentExplode * 0.95 + (state.sealIntact ? 0 : 0.16),
      0
    );
    sealGroup.rotation.z = state.sealIntact ? 0 : 0.18;
    tubeGroup.position.set(0, currentExplode * 1.4, 0);
    leftLungGroup.position.set(-0.34 - currentExplode * 0.35, 2.12 + currentExplode * 0.6, 0);
    rightLungGroup.position.set(0.34 + currentExplode * 0.35, 2.12 + currentExplode * 0.6, 0);
    diaphragmGroup.position.set(0, 1.02 - currentExplode * 0.55, 0);

    // 2. Diaphragm membrane deformation (positive displacement = pulled DOWN)
    const centerOffset = -state.diaphragmDisplacement * 0.34;
    for (let i = 0; i < memCount; i++) {
      const rNorm = memRadiusSq[i];
      const cosFactor = Math.cos(rNorm * Math.PI * 0.5);
      memPosAttr.setY(i, centerOffset * cosFactor * cosFactor);
    }
    memPosAttr.needsUpdate = true;
    membraneGeo.computeVertexNormals();
    pullAssembly.position.y = centerOffset;

    // Highlight hover states cleanly
    materials.pullHandle.emissiveIntensity = hoveredTarget === 'diaphragm' ? 0.95 : 0.35;
    if (!state.sealIntact) {
      materials.puttyClay.color.copy(leakPuttyColor);
      materials.puttyClay.emissive.setHex(0xb45309);
      materials.puttyClay.emissiveIntensity = 0.35 + 0.25 * Math.sin(sealLeakPulse * 6);
    } else {
      materials.puttyClay.color.copy(intactPuttyColor);
      materials.puttyClay.emissive.setHex(hoveredTarget === 'seal' ? 0x0284c7 : 0x000000);
      materials.puttyClay.emissiveIntensity = hoveredTarget === 'seal' ? 0.45 : 0;
    }

    // 3. Lung balloons elastic inflation
    const inf = Math.max(0.08, state.lungInflation);
    const radialScale = 0.46 + inf * 0.58;
    const verticalScale = 0.62 + inf * 0.38;
    leftLungGroup.scale.set(radialScale, verticalScale, radialScale);
    rightLungGroup.scale.set(radialScale, verticalScale, radialScale);
    materials.lungLatex.color.copy(baseLungColor).lerp(stretchedLungColor, Math.min(1, inf * 0.7));

    // 4. Manometer analog needle rotation (-10 to +10 kPa mapped to +130° .. -130°)
    const clampedDelta = THREE.MathUtils.clamp(state.pressureDeltaKpa, -10, 10);
    const targetAngle = -(clampedDelta / 10) * (Math.PI * 0.72);
    currentNeedleAngle += (targetAngle - currentNeedleAngle) * (1 - Math.exp(-12 * dt));
    needlePivot.rotation.z = currentNeedleAngle;
  };

  const dispose = () => {
    geometriesToDispose.forEach((g) => g.dispose());
    hitMat.dispose();
  };

  return {
    root,
    standGroup,
    bottleGroup,
    coverGroup,
    sealGroup,
    tubeGroup,
    leftLungGroup,
    rightLungGroup,
    diaphragmGroup,
    manometerGroup,
    needlePivot,
    diaphragmHitMesh,
    sealHitMesh,
    interactables: [diaphragmHitMesh, sealHitMesh],
    labelAnchors,
    update,
    dispose,
  };
}
