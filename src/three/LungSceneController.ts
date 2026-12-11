import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BiophysicsState,
  createInitialBiophysicsState,
  stepBiophysics,
} from '../physics/biophysics';
import {
  AppMode,
  ChallengeState,
  createChallengeState,
  GameOutcome,
  GamePhaseState,
  stepChallenge,
} from '../physics/challenge';
import { BreathAudioEngine } from '../audio/breathAudio';
import { AirflowParticleSystem } from './airflowParticles';
import { createLungApparatus, LungApparatus } from './lungModel';
import { createLungMaterials } from './materials';
import { createProceduralTextures } from './textures';

export type CameraPreset = 'hero' | 'closeup' | 'manometer' | 'side';

export interface HudSnapshot {
  biophysics: BiophysicsState;
  challenge: ChallengeState;
  hoveredTarget: 'diaphragm' | 'seal' | null;
}

export interface LabelDomTarget {
  id: string;
  el: HTMLDivElement | null;
}

export interface SceneControllerCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onOutcome: (outcome: GameOutcome, finalSnapshot: ChallengeState) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleLabels: () => void;
  onToggleHudDock: () => void;
  onStartFromTitle: () => void;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: THREE.Vector3; target: THREE.Vector3 }
> = {
  hero: {
    pos: new THREE.Vector3(0.4, 2.48, 5.95),
    target: new THREE.Vector3(0, 2.02, 0),
  },
  closeup: {
    pos: new THREE.Vector3(0.2, 2.25, 3.45),
    target: new THREE.Vector3(0, 2.05, 0),
  },
  manometer: {
    pos: new THREE.Vector3(2.35, 1.95, 2.65),
    target: new THREE.Vector3(0.95, 1.65, 0.1),
  },
  side: {
    pos: new THREE.Vector3(4.55, 2.15, 0.85),
    target: new THREE.Vector3(0, 1.85, 0),
  },
};

const TITLE_CAM_POS = new THREE.Vector3(0.6, 2.42, 5.85);
const TITLE_CAM_TARGET = new THREE.Vector3(-0.98, 2.0, 0);

const _ndc = new THREE.Vector2();
const _worldPos = new THREE.Vector3();
const _proj = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class LungSceneController {
  private readonly mountEl: HTMLElement;
  private readonly callbacks: SceneControllerCallbacks;
  private readonly audio: BreathAudioEngine;
  private readonly isSoftwareGl: boolean;

  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly envTexture: THREE.Texture;
  private readonly textures: ReturnType<typeof createProceduralTextures>;
  private readonly materials: ReturnType<typeof createLungMaterials>;
  private readonly apparatus: LungApparatus;
  private readonly airflow: AirflowParticleSystem;
  private readonly raycaster = new THREE.Raycaster();

  private gameState: GamePhaseState = 'title';
  private appMode: AppMode = 'challenge';
  private stage = 1;
  private bestScore = 0;

  private biophysics: BiophysicsState = createInitialBiophysicsState();
  private challenge: ChallengeState = createChallengeState(1, 0);

  private sandboxTargetDisplacement = 0;
  private sandboxSealIntact = true;
  private explodeFactor = 0;
  private showCover = false;
  private showLabels = true;

  private hoveredTarget: 'diaphragm' | 'seal' | null = null;
  private isDraggingDiaphragm = false;
  private dragStartY = 0;
  private dragStartDisplacement = 0;

  private readonly keysHeld = new Set<string>();
  private virtualHold: 'inhale' | 'exhale' | null = null;
  private cameraPreset: CameraPreset = 'hero';
  private transitioningCamera = false;
  private desiredCamPos = TITLE_CAM_POS.clone();
  private desiredCamTarget = TITLE_CAM_TARGET.clone();

  private labelElements = new Map<string, HTMLDivElement>();
  private pointerParallaxX = 0;
  private pointerParallaxY = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private simClockSec = 0;
  private hudThrottleAccum = 0;
  private sealLeakPulse = 0;
  private canvasWidth = 1;
  private canvasHeight = 1;

  private readonly resizeObserver: ResizeObserver;

  constructor(
    mountEl: HTMLElement,
    audio: BreathAudioEngine,
    callbacks: SceneControllerCallbacks,
    initialBestScore = 0
  ) {
    this.mountEl = mountEl;
    this.audio = audio;
    this.callbacks = callbacks;
    this.bestScore = initialBestScore;
    this.challenge = createChallengeState(1, initialBestScore);
    this.isSoftwareGl = detectSoftwareWebGL();

    this.canvasWidth = Math.max(1, mountEl.clientWidth || window.innerWidth);
    this.canvasHeight = Math.max(1, mountEl.clientHeight || window.innerHeight);

    // 1. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(this.canvasWidth, this.canvasHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    mountEl.appendChild(this.renderer.domElement);

    // 2. Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1a24);
    this.scene.fog = new THREE.FogExp2(0x0f1a24, 0.042);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTexture;
    pmrem.dispose();

    // 3. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(
      42,
      this.canvasWidth / this.canvasHeight,
      0.1,
      60
    );
    this.camera.position.copy(TITLE_CAM_POS);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(TITLE_CAM_TARGET);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 8.8;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = 0.2;
    this.controls.enablePan = false;
    this.controls.addEventListener('start', () => {
      this.transitioningCamera = false;
    });
    this.controls.update();

    // 4. Warm / Cool 3-Point Studio Lighting Rig
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x16222e, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1de, 2.15);
    keyLight.position.set(4.5, 6.8, 4.2);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.95);
    rimLight.position.set(-4.5, 4.0, -4.2);
    this.scene.add(rimLight);

    // 5. Procedural Textures, Materials, Composite 3D Apparatus & Airflow Particles
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.materials = createLungMaterials(this.textures, this.isSoftwareGl);
    this.apparatus = createLungApparatus(this.materials);
    this.scene.add(this.apparatus.root);

    this.airflow = new AirflowParticleSystem();
    this.scene.add(this.airflow.mesh);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 6. Event listeners & ResizeObserver
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(mountEl);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);

    // Kick off loop
    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  public setLabelElement(id: string, el: HTMLDivElement | null): void {
    if (el) {
      this.labelElements.set(id, el);
    } else {
      this.labelElements.delete(id);
    }
  }

  public setGameState(state: GamePhaseState): void {
    this.gameState = state;
    this.keysHeld.clear();
    this.isDraggingDiaphragm = false;
    this.controls.enabled = true;

    if (state === 'title') {
      this.desiredCamPos.copy(TITLE_CAM_POS);
      this.desiredCamTarget.copy(TITLE_CAM_TARGET);
      this.transitioningCamera = true;
      this.audio.silenceLoop();
    } else if (state === 'playing') {
      const preset = CAMERA_PRESETS[this.cameraPreset];
      this.desiredCamPos.copy(preset.pos);
      this.desiredCamTarget.copy(preset.target);
      this.transitioningCamera = true;
      this.renderer.domElement.focus?.();
    } else {
      this.audio.silenceLoop();
    }
  }

  public startNewRun(mode: AppMode, stage = 1): void {
    this.appMode = mode;
    this.stage = stage;
    this.biophysics = createInitialBiophysicsState();
    this.challenge = createChallengeState(stage, this.bestScore);
    this.sandboxTargetDisplacement = 0;
    this.sandboxSealIntact = true;
    this.explodeFactor = 0;
    this.keysHeld.clear();
    this.setCameraPreset('hero');
    this.setGameState('playing');
    this.emitHud();
  }

  public setAppMode(mode: AppMode): void {
    this.appMode = mode;
    if (mode === 'challenge') {
      this.explodeFactor = 0;
      this.showCover = false;
      this.biophysics = createInitialBiophysicsState();
      this.challenge = createChallengeState(this.stage, this.bestScore);
    }
    this.emitHud();
  }

  public setSandboxDisplacement(val: number): void {
    this.sandboxTargetDisplacement = THREE.MathUtils.clamp(val, -1, 1);
  }

  public setSandboxSealIntact(intact: boolean): void {
    this.sandboxSealIntact = intact;
    if (intact) {
      this.audio.playResealPop();
    } else {
      this.audio.playLeakWarning();
    }
    this.emitHud();
  }

  public resealPutty(): void {
    if (this.appMode === 'challenge') {
      if (this.challenge.sealLeakActive) {
        this.challenge = {
          ...this.challenge,
          sealLeakActive: false,
          score: this.challenge.score + 120,
        };
        this.audio.playResealPop();
        this.emitHud();
      }
    } else if (!this.sandboxSealIntact) {
      this.sandboxSealIntact = true;
      this.audio.playResealPop();
      this.emitHud();
    }
  }

  public setExplodeFactor(val: number): void {
    this.explodeFactor = THREE.MathUtils.clamp(val, 0, 1);
  }

  public setShowCover(show: boolean): void {
    this.showCover = show;
  }

  public setShowLabels(show: boolean): void {
    this.showLabels = show;
    if (!show) {
      this.labelElements.forEach((el) => {
        el.style.opacity = '0';
      });
    }
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
    const cfg = CAMERA_PRESETS[preset];
    this.desiredCamPos.copy(cfg.pos);
    this.desiredCamTarget.copy(cfg.target);
    this.transitioningCamera = true;
  }

  public setVirtualHold(dir: 'inhale' | 'exhale' | null): void {
    this.audio.unlock();
    this.virtualHold = dir;
  }

  public getCurrentSnapshot(): HudSnapshot {
    return {
      biophysics: this.biophysics,
      challenge: this.challenge,
      hoveredTarget: this.hoveredTarget,
    };
  }

  private handleResize(): void {
    const w = Math.max(1, this.mountEl.clientWidth);
    const h = Math.max(1, this.mountEl.clientHeight);
    this.canvasWidth = w;
    this.canvasHeight = h;
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Widen FOV slightly on portrait viewports so the full 3D apparatus stays uncropped
    this.camera.fov = aspect < 1 ? Math.min(64, 42 / Math.max(0.62, aspect)) : 42;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private updateMouseNDC(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.gameState !== 'playing') return;

    this.updateMouseNDC(e.clientX, e.clientY);
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.apparatus.interactables, false);

    if (hits.length > 0) {
      const targetId = hits[0].object.userData.interactId as 'diaphragm' | 'seal' | undefined;
      if (targetId === 'seal') {
        if (this.appMode === 'challenge') {
          this.resealPutty();
        } else {
          this.setSandboxSealIntact(!this.sandboxSealIntact);
        }
        return;
      }
      if (targetId === 'diaphragm') {
        this.isDraggingDiaphragm = true;
        this.dragStartY = e.clientY;
        this.dragStartDisplacement = this.biophysics.targetDisplacement;
        this.controls.enabled = false;
        this.renderer.domElement.style.cursor = 'grabbing';
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    // Subtle cursor parallax on title screen
    this.pointerParallaxX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    this.pointerParallaxY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;

    if (this.gameState !== 'playing') return;

    if (this.isDraggingDiaphragm) {
      // Dragging mouse DOWN (+dy) pulls diaphragm DOWN (+1 displacement -> INHALE)
      const dy = e.clientY - this.dragStartY;
      const sensitivity = Math.max(95, this.canvasHeight * 0.16);
      const nextDisp = THREE.MathUtils.clamp(
        this.dragStartDisplacement + dy / sensitivity,
        -1,
        1
      );
      this.sandboxTargetDisplacement = nextDisp;
      return;
    }

    // Hover raycast
    this.updateMouseNDC(e.clientX, e.clientY);
    this.raycaster.setFromCamera(_ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.apparatus.interactables, false);
    const nextHover =
      hits.length > 0
        ? (hits[0].object.userData.interactId as 'diaphragm' | 'seal')
        : null;

    if (nextHover !== this.hoveredTarget) {
      this.hoveredTarget = nextHover;
      this.renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
    }
  };

  private onPointerUp = (): void => {
    if (this.isDraggingDiaphragm) {
      this.isDraggingDiaphragm = false;
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = this.hoveredTarget ? 'pointer' : 'grab';
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();

    if (this.gameState === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.callbacks.onStartFromTitle();
      }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.gameState === 'playing' || this.gameState === 'paused') {
        e.preventDefault();
        this.callbacks.onTogglePause();
      }
      return;
    }

    if (e.code === 'KeyM' && !e.repeat) {
      this.callbacks.onToggleMute();
      return;
    }

    if (e.code === 'KeyL' && !e.repeat) {
      this.callbacks.onToggleLabels();
      return;
    }

    if (e.code === 'KeyH' && !e.repeat) {
      this.callbacks.onToggleHudDock();
      return;
    }

    if (this.gameState !== 'playing') return;

    if (e.code === 'KeyF' && !e.repeat) {
      this.resealPutty();
    }

    if (
      e.code === 'ArrowDown' ||
      e.code === 'ArrowUp' ||
      e.code === 'KeyS' ||
      e.code === 'KeyW'
    ) {
      e.preventDefault();
      this.keysHeld.add(e.code);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onWindowBlur = (): void => {
    this.keysHeld.clear();
    this.isDraggingDiaphragm = false;
    this.controls.enabled = true;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.isDraggingDiaphragm = false;
      this.audio.silenceLoop();
    }
  };

  private emitHud(): void {
    this.callbacks.onHudUpdate({
      biophysics: this.biophysics,
      challenge: this.challenge,
      hoveredTarget: this.hoveredTarget,
    });
  }

  private updateLabelsProjection(): void {
    const show =
      this.showLabels && this.gameState === 'playing' && this.canvasWidth >= 640;
    this.apparatus.labelAnchors.forEach((anchor) => {
      const el = this.labelElements.get(anchor.id);
      if (!el) return;
      if (!show) {
        el.style.opacity = '0';
        return;
      }

      anchor.object.updateWorldMatrix(true, false);
      _worldPos.copy(anchor.localOffset).applyMatrix4(anchor.object.matrixWorld);
      _proj.copy(_worldPos).project(this.camera);

      // Guard against behind-camera NDC coordinates
      if (_proj.z < -1 || _proj.z > 1) {
        el.style.opacity = '0';
        return;
      }

      const sx = (_proj.x * 0.5 + 0.5) * this.canvasWidth;
      const sy = (-_proj.y * 0.5 + 0.5) * this.canvasHeight;
      el.style.opacity = '1';
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.simClockSec += dt;
    this.sealLeakPulse += dt;

    // 1. Simulation step
    if (this.gameState === 'title') {
      // Gentle living demonstration breath on the Title Screen
      const demoDisp = Math.sin(this.simClockSec * 1.45) * 0.72;
      this.biophysics = stepBiophysics(
        this.biophysics,
        { targetDisplacement: demoDisp, sealIntact: true },
        dt
      );
      // Subtle title screen cursor parallax
      const targetX = TITLE_CAM_POS.x + this.pointerParallaxX * 0.35;
      const targetY = TITLE_CAM_POS.y - this.pointerParallaxY * 0.2;
      const camAlpha = 1 - Math.exp(-4 * dt);
      this.camera.position.x += (targetX - this.camera.position.x) * camAlpha;
      this.camera.position.y += (targetY - this.camera.position.y) * camAlpha;
      this.camera.position.z += (TITLE_CAM_POS.z - this.camera.position.z) * camAlpha;
      this.controls.target.lerp(TITLE_CAM_TARGET, camAlpha);
      this.controls.update();
    } else if (this.gameState === 'playing') {
      // Continuous keyboard input drives diaphragm target displacement smoothly
      const pullingDown =
        this.keysHeld.has('ArrowDown') ||
        this.keysHeld.has('KeyS') ||
        this.virtualHold === 'inhale';
      const pushingUp =
        this.keysHeld.has('ArrowUp') ||
        this.keysHeld.has('KeyW') ||
        this.virtualHold === 'exhale';

      if (pullingDown && !pushingUp) {
        this.sandboxTargetDisplacement = THREE.MathUtils.clamp(
          this.sandboxTargetDisplacement + 2.1 * dt,
          -1,
          1
        );
      } else if (pushingUp && !pullingDown) {
        this.sandboxTargetDisplacement = THREE.MathUtils.clamp(
          this.sandboxTargetDisplacement - 2.1 * dt,
          -1,
          1
        );
      } else if (
        this.appMode === 'challenge' &&
        !this.isDraggingDiaphragm
      ) {
        // Gentle elastic diaphragm return toward neutral when no key/drag active in Challenge mode
        this.sandboxTargetDisplacement *= Math.exp(-2.8 * dt);
      }

      const activeSealIntact =
        this.appMode === 'challenge'
          ? !this.challenge.sealLeakActive
          : this.sandboxSealIntact;

      this.biophysics = stepBiophysics(
        this.biophysics,
        {
          targetDisplacement: this.sandboxTargetDisplacement,
          sealIntact: activeSealIntact,
        },
        dt
      );

      if (this.appMode === 'challenge') {
        const prevOutcome = this.challenge.outcome;
        const { next, events } = stepChallenge(
          this.challenge,
          this.biophysics.lungInflation,
          activeSealIntact,
          dt
        );
        this.challenge = next;
        this.bestScore = Math.max(this.bestScore, next.bestScore);

        if (events.cycleCompleted) {
          this.audio.playCycleChime(next.stage);
        }
        if (events.leakTriggered) {
          this.audio.playLeakWarning();
        }
        if (prevOutcome === 'none' && events.outcomeChanged !== 'none') {
          this.audio.silenceLoop();
          if (events.outcomeChanged === 'victory') {
            this.audio.playVictory();
          } else {
            this.audio.playDefeat();
          }
          this.emitHud();
          this.callbacks.onOutcome(events.outcomeChanged, next);
        }
      }

      this.audio.updateAirflow(
        this.biophysics.airflowMlPerSec,
        !activeSealIntact,
        true
      );

      // Smooth damped camera preset transitions
      if (this.transitioningCamera) {
        const camAlpha = 1 - Math.exp(-6.5 * dt);
        this.camera.position.lerp(this.desiredCamPos, camAlpha);
        this.controls.target.lerp(this.desiredCamTarget, camAlpha);
        if (
          this.camera.position.distanceTo(this.desiredCamPos) < 0.015 &&
          this.controls.target.distanceTo(this.desiredCamTarget) < 0.015
        ) {
          this.transitioningCamera = false;
        }
      }
      this.controls.update();
    } else {
      // Paused or GameOver
      this.controls.update();
    }

    // 2. Update 3D apparatus & particles
    this.apparatus.update(
      this.biophysics,
      this.appMode === 'sandbox' ? this.explodeFactor : 0,
      this.appMode === 'sandbox' && this.showCover,
      this.hoveredTarget,
      this.sealLeakPulse,
      dt
    );
    this.airflow.update(
      this.biophysics.airflowMlPerSec,
      this.biophysics.sealIntact,
      this.appMode === 'sandbox' ? this.explodeFactor : 0,
      dt
    );

    // 3. Project 3D part labels
    this.updateLabelsProjection();

    // 4. Render frame
    this.renderer.render(this.scene, this.camera);

    // 5. Throttled HUD updates (~12 Hz max)
    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.08 && this.gameState === 'playing') {
      this.hudThrottleAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.controls.dispose();
    this.apparatus.dispose();
    this.airflow.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.mountEl) {
      this.mountEl.removeChild(dom);
    }
  }
}
