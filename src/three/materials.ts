import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export interface LungMaterialPalette {
  bench: THREE.MeshStandardMaterial;
  woodBase: THREE.MeshStandardMaterial;
  rubberFoot: THREE.MeshStandardMaterial;
  brushedBrass: THREE.MeshPhysicalMaterial;
  stainlessSteel: THREE.MeshPhysicalMaterial;
  bottlePet: THREE.MeshPhysicalMaterial;
  acrylicCover: THREE.MeshPhysicalMaterial;
  puttyClay: THREE.MeshStandardMaterial;
  sealTape: THREE.MeshStandardMaterial;
  tracheaTube: THREE.MeshPhysicalMaterial;
  lungLatex: THREE.MeshPhysicalMaterial;
  diaphragmRubber: THREE.MeshStandardMaterial;
  pullHandle: THREE.MeshStandardMaterial;
  manometerDial: THREE.MeshStandardMaterial;
  manometerNeedle: THREE.MeshStandardMaterial;
  proposalPaper: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createLungMaterials(
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): LungMaterialPalette {
  const bench = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.benchAlbedo,
    bumpMap: textures.benchBump,
    bumpScale: 0.015,
    roughness: 0.76,
    metalness: 0.08,
  });

  const woodBase = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodAlbedo,
    bumpMap: textures.woodBump,
    bumpScale: 0.018,
    roughness: 0.62,
    metalness: 0.05,
  });

  const rubberFoot = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.92,
    metalness: 0.0,
  });

  const brushedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xd9a84e,
    roughness: 0.24,
    metalness: 0.92,
    anisotropy: isSoftwareGl ? 0 : 0.75,
    clearcoat: 0.2,
  });

  const stainlessSteel = new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.94,
    anisotropy: isSoftwareGl ? 0 : 0.65,
  });

  const bottlePet = new THREE.MeshPhysicalMaterial({
    color: 0xdff4ff,
    roughness: 0.08,
    metalness: 0.0,
    transmission: isSoftwareGl ? 0 : 0.9,
    transparent: true,
    opacity: isSoftwareGl ? 0.28 : 0.98,
    ior: 1.49,
    thickness: 0.35,
    attenuationColor: new THREE.Color(0xc4ecff),
    attenuationDistance: 4.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const acrylicCover = new THREE.MeshPhysicalMaterial({
    color: 0xeaf6ff,
    roughness: 0.1,
    metalness: 0.0,
    transmission: isSoftwareGl ? 0 : 0.86,
    transparent: true,
    opacity: isSoftwareGl ? 0.16 : 0.92,
    ior: 1.49,
    thickness: 0.18,
    clearcoat: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const puttyClay = new THREE.MeshStandardMaterial({
    color: 0x89a7b8,
    roughness: 0.88,
    metalness: 0.02,
    emissive: 0x000000,
  });

  const sealTape = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.08,
  });

  const tracheaTube = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.2,
    metalness: 0.04,
    clearcoat: 0.6,
    transparent: true,
    opacity: 0.88,
  });

  const lungLatex = new THREE.MeshPhysicalMaterial({
    color: 0xe64860,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
    sheen: 0.35,
    sheenColor: new THREE.Color(0xff9eb0),
    emissive: 0x22040a,
    emissiveIntensity: 0.25,
  });

  const diaphragmRubber = new THREE.MeshStandardMaterial({
    color: 0x2a88a8,
    roughness: 0.68,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });

  const pullHandle = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.3,
    metalness: 0.2,
    emissive: 0x0369a1,
    emissiveIntensity: 0.35,
  });

  const manometerDial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.manometerDial,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });

  const manometerNeedle = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.3,
    metalness: 0.4,
  });

  const proposalPaper = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.proposalSheet,
    roughness: 0.82,
    metalness: 0.0,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });

  const all = [
    bench,
    woodBase,
    rubberFoot,
    brushedBrass,
    stainlessSteel,
    bottlePet,
    acrylicCover,
    puttyClay,
    sealTape,
    tracheaTube,
    lungLatex,
    diaphragmRubber,
    pullHandle,
    manometerDial,
    manometerNeedle,
    proposalPaper,
    contactShadow,
  ];

  return {
    bench,
    woodBase,
    rubberFoot,
    brushedBrass,
    stainlessSteel,
    bottlePet,
    acrylicCover,
    puttyClay,
    sealTape,
    tracheaTube,
    lungLatex,
    diaphragmRubber,
    pullHandle,
    manometerDial,
    manometerNeedle,
    proposalPaper,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
