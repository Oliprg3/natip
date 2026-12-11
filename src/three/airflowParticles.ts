import * as THREE from 'three';

const PARTICLE_COUNT = 120;

interface AirParticle {
  t: number; // progress along path 0 (mouthpiece) -> 1 (lung lobes)
  branch: 0 | 1; // 0 = left lung, 1 = right lung
  radialAngle: number;
  radialOffset: number;
  scale: number;
}

const _dummy = new THREE.Object3D();
const _pos = new THREE.Vector3();
const _inhaleColor = new THREE.Color(0x38bdf8);
const _exhaleColor = new THREE.Color(0xfb923c);
const _leakColor = new THREE.Color(0xfbbf24);

export class AirflowParticleSystem {
  public readonly mesh: THREE.InstancedMesh;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly particles: AirParticle[] = [];

  constructor() {
    this.geometry = new THREE.SphereGeometry(0.022, 8, 8);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, PARTICLE_COUNT);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        t: (i / PARTICLE_COUNT) % 1,
        branch: i % 2 === 0 ? 0 : 1,
        radialAngle: (i * 2.39996) % (Math.PI * 2),
        radialOffset: ((i % 5) / 5) * 0.038,
        scale: 0.7 + ((i % 7) / 7) * 0.6,
      });
    }
  }

  public update(
    airflowMlPerSec: number,
    sealIntact: boolean,
    explodeYOffset: number,
    dt: number
  ): void {
    const absFlow = Math.abs(airflowMlPerSec);
    const activeIntensity = THREE.MathUtils.clamp(absFlow / 420, 0, 1);

    // Direction: >0 moves downward (0 -> 1) into lungs; <0 moves upward (1 -> 0) out
    const dir = airflowMlPerSec >= 0 ? 1 : -1;
    const speed = (0.18 + activeIntensity * 1.45) * dir;

    const targetColor = !sealIntact
      ? _leakColor
      : airflowMlPerSec >= 0
      ? _inhaleColor
      : _exhaleColor;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      p.t += speed * dt;
      if (p.t > 1) p.t -= 1;
      if (p.t < 0) p.t += 1;

      if (activeIntensity < 0.04) {
        _dummy.scale.setScalar(0.0001);
        _dummy.position.set(0, -10, 0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      if (!sealIntact && i % 3 === 0) {
        // Show escaping air swirling around neck seal gap
        const angle = p.radialAngle + p.t * 4;
        const rad = 0.22 + p.t * 0.25;
        _pos.set(
          Math.cos(angle) * rad,
          3.22 + explodeYOffset * 0.9 + p.t * 0.35,
          Math.sin(angle) * rad
        );
      } else if (p.t < 0.52) {
        // Main trachea shaft (y = 3.92 down to 2.52)
        const localT = p.t / 0.52;
        const y = THREE.MathUtils.lerp(3.92, 2.52, localT) + explodeYOffset * 1.4;
        const r = p.radialOffset;
        _pos.set(
          Math.cos(p.radialAngle) * r,
          y,
          Math.sin(p.radialAngle) * r
        );
      } else {
        // Split along left or right bronchus into balloon interior
        const localT = (p.t - 0.52) / 0.48;
        const side = p.branch === 0 ? -1 : 1;
        const x = THREE.MathUtils.lerp(0, side * 0.34, Math.min(1, localT * 1.3));
        const y = THREE.MathUtils.lerp(2.52, 1.72, localT) + explodeYOffset * 1.0;
        const swirl = p.radialOffset * (1 + localT * 2.5);
        _pos.set(
          x + Math.cos(p.radialAngle + localT * 3) * swirl,
          y,
          Math.sin(p.radialAngle + localT * 3) * swirl
        );
      }

      _dummy.position.copy(_pos);
      const visScale = p.scale * (0.4 + activeIntensity * 0.85);
      _dummy.scale.setScalar(visScale);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, targetColor);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
