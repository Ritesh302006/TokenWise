import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ChevronDown, ChevronUp, Layers, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import {
  applyStagePulseShader,
  create3DPlaqueSprite,
  createAmbientParticleField,
  createArchitecturalGridTexture,
  createBrushedMetalRoughnessTexture,
  createSoftShadowDiscTexture,
  createStudioEnvironment,
  detectSoftwareWebGL,
  disposeSceneObject,
  scheduleAfterDraw,
} from '../../lib/threeShared';
import {
  computeScrollOrbitAngle,
  computeWaterfallLayerOffsets,
  dampScalar,
} from '../../lib/threeSceneMath';

interface OptimizationWaterfallSceneProps {
  activeStep: number;
  onSelectStep: (stepIndex: number) => void;
}

const TIER_SPECS = [
  { label: '01 · Model Tier', shortTitle: '01 MODEL TIER', sub: 'Right-Size Quality', accentCss: '#818cf8', colorHex: 0x4f46e5, radius: 1.58 },
  { label: '02 · Prompt Cache', shortTitle: '02 PROMPT CACHE', sub: 'Up to -90% Input', accentCss: '#34d399', colorHex: 0x10b981, radius: 1.34 },
  { label: '03 · 24h Batch', shortTitle: '03 24H BATCH', sub: 'Flat -50% Async', accentCss: '#38bdf8', colorHex: 0x0ea5e9, radius: 1.1 },
  { label: '04 · Complexity Route', shortTitle: '04 COMPLEXITY', sub: '~40% Small Route', accentCss: '#a78bfa', colorHex: 0x8b5cf6, radius: 0.86 },
];

const DEFAULT_CAMERA_POS: [number, number, number] = [3.85, 3.45, 5.25];
const DEFAULT_CAMERA_TARGET: [number, number, number] = [0, 1.48, 0];

const _scratchDummy = new THREE.Object3D();

export default function OptimizationWaterfallScene({
  activeStep,
  onSelectStep,
}: OptimizationWaterfallSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [exploded, setExploded] = useState(true);
  const [dockOpen, setDockOpen] = useState(true);
  const [hoveredStep, setHoveredStep] = useState<number | null>(null);
  const [webglReady, setWebglReady] = useState(true);

  const stateRef = useRef({
    activeStep,
    exploded: true,
    hoveredStep: null as number | null,
    scrollProgress: 0.5,
    scrollDriveEnabled: true,
    resetRequested: false,
    onSelectStep,
  });

  useEffect(() => {
    stateRef.current.activeStep = activeStep;
    stateRef.current.onSelectStep = onSelectStep;
  }, [activeStep, onSelectStep]);

  useEffect(() => {
    stateRef.current.exploded = exploded;
  }, [exploded]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 300);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D Optimization Waterfall Sculpture'
    );

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglReady(false);
    };
    const onContextRestored = () => setWebglReady(true);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b16);
    scene.fog = new THREE.FogExp2(0x070b16, 0.052);

    const envTexture = createStudioEnvironment(renderer, scene);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(...DEFAULT_CAMERA_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...DEFAULT_CAMERA_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.12;

    controls.addEventListener('start', () => {
      stateRef.current.scrollDriveEnabled = false;
    });

    const hemiLight = new THREE.HemisphereLight(0xa5b4fc, 0x090d1a, 0.98);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 2.25);
    keyLight.position.set(4.5, 7.5, 4.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34d399, 1.15);
    rimLight.position.set(-4.5, 3.5, -4);
    scene.add(rimLight);

    const gridTex = createArchitecturalGridTexture(maxAniso, '#3730a3', '#070b16');
    const brushedTex = createBrushedMetalRoughnessTexture(maxAniso);
    const shadowDiscTex = createSoftShadowDiscTexture();

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gridTex,
      roughness: 0.78,
      metalness: 0.2,
    });
    const stagePulse = applyStagePulseShader(floorMat, 0x4f46e5);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const ambientParticles = createAmbientParticleField(28, 2.3, 4.8, 3.6);
    scene.add(ambientParticles.mesh);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 32),
      new THREE.MeshBasicMaterial({
        map: shadowDiscTex,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.005;
    scene.add(shadowDisc);

    const alloyMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      metalness: 0.85,
      roughness: 0.28,
      roughnessMap: brushedTex,
      clearcoat: 0.25,
    });

    const chromeAxisMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      metalness: 0.94,
      roughness: 0.14,
      anisotropy: 0.7,
    });

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.9, 0.16, 8),
      alloyMat
    );
    pedestal.position.y = 0.08;
    pedestal.receiveShadow = !isSoftwareGl;
    pedestal.castShadow = !isSoftwareGl;
    scene.add(pedestal);

    const centralSpindle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, 2.85, 20),
      chromeAxisMat
    );
    centralSpindle.position.y = 1.48;
    centralSpindle.castShadow = !isSoftwareGl;
    scene.add(centralSpindle);

    const crownGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.08, 8);
    crownGeo.rotateX(Math.PI / 2);
    const crownFinial = new THREE.Mesh(
      crownGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xa5b4fc,
        metalness: 0.85,
        roughness: 0.14,
        clearcoat: 1.0,
      })
    );
    crownFinial.position.y = 3.1;
    scene.add(crownFinial);

    // 4 Composite Tier Assemblies
    const interactables: THREE.Object3D[] = [];
    const tierGroups: Array<{
      group: THREE.Group;
      glowMat: THREE.MeshStandardMaterial;
      baseY: number;
    }> = [];

    TIER_SPECS.forEach((spec, idx) => {
      const group = new THREE.Group();
      const baseY = 0.36 + idx * 0.36;
      group.position.y = baseY;
      scene.add(group);

      const hex = new THREE.Shape();
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * Math.PI * 2;
        const px = Math.cos(a) * spec.radius;
        const py = Math.sin(a) * spec.radius;
        if (s === 0) hex.moveTo(px, py);
        else hex.lineTo(px, py);
      }
      hex.closePath();

      const plateGeo = new THREE.ExtrudeGeometry(hex, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      });
      plateGeo.rotateX(-Math.PI / 2);

      const plateMesh = new THREE.Mesh(plateGeo, alloyMat);
      plateMesh.castShadow = !isSoftwareGl;
      plateMesh.receiveShadow = !isSoftwareGl;
      group.add(plateMesh);

      const glowMat = new THREE.MeshStandardMaterial({
        color: spec.colorHex,
        emissive: spec.colorHex,
        emissiveIntensity: idx === activeStep ? 1.4 : 0.32,
        roughness: 0.25,
        metalness: 0.25,
      });
      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(spec.radius * 0.78, 0.035, 10, 36),
        glowMat
      );
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.y = 0.2;
      group.add(collarRing);

      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.26, 0.26, 20),
        chromeAxisMat
      );
      sleeve.position.y = 0.11;
      group.add(sleeve);

      const strutGeo = new THREE.BoxGeometry(0.1, 0.2, 0.24);
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + idx * 0.4;
        const strut = new THREE.Mesh(strutGeo, glowMat);
        strut.position.set(
          Math.cos(a) * (spec.radius * 0.68),
          0.16,
          Math.sin(a) * (spec.radius * 0.68)
        );
        strut.rotation.y = -a;
        group.add(strut);
      }

      const tierPlaque = create3DPlaqueSprite(
        spec.shortTitle,
        spec.sub,
        spec.accentCss,
        maxAniso,
        1.25
      );
      tierPlaque.sprite.position.set(spec.radius + 0.55, 0.2, 0);
      group.add(tierPlaque.sprite);

      const proxy = new THREE.Mesh(
        new THREE.CylinderGeometry(spec.radius, spec.radius, 0.34, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxy.position.y = 0.12;
      proxy.userData = { stepIndex: idx };
      group.add(proxy);
      interactables.push(proxy);

      tierGroups.push({ group, glowMat, baseY });
    });

    const MOTE_COUNT = 24;
    const moteGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.022, 6);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xe0e7ff,
      emissive: 0x6366f1,
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.4,
    });
    const motesMesh = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
    motesMesh.frustumCulled = false;
    scene.add(motesMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycast = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycast < 50) return;
      lastRaycast = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const idx = Number(hits[0].object.userData.stepIndex ?? 0);
        renderer.domElement.style.cursor = 'pointer';
        stateRef.current.hoveredStep = idx;
        setHoveredStep((prev) => (prev === idx ? prev : idx));
      } else {
        renderer.domElement.style.cursor = 'grab';
        stateRef.current.hoveredStep = null;
        setHoveredStep((prev) => (prev === null ? prev : null));
      }
    };

    const onPointerLeave = () => {
      stateRef.current.hoveredStep = null;
      setHoveredStep(null);
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const idx = Number(hits[0].object.userData.stepIndex ?? 0);
        stateRef.current.onSelectStep(idx);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 280);
        const h = Math.max(entry.contentRect.height, 280);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let isInViewport = false;
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isInViewport = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    // Passive scroll-driven 3D camera progress (runs only while visible)
    const updateScrollProgress = () => {
      if (!isInViewport) return;
      const rect = container.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const raw = (vh - rect.top) / (vh + rect.height);
      stateRef.current.scrollProgress = Math.max(0, Math.min(1, raw));
    };
    window.addEventListener('scroll', updateScrollProgress, { passive: true });

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let elapsed = 0;
    let lastTime = performance.now();

    const baseOrbitAzimuth = Math.atan2(DEFAULT_CAMERA_POS[0], DEFAULT_CAMERA_POS[2]);
    const baseRadius = Math.hypot(DEFAULT_CAMERA_POS[0], DEFAULT_CAMERA_POS[2]);

    const stepScene = (dt: number) => {
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      const activeSpec = TIER_SPECS[stateRef.current.activeStep] ?? TIER_SPECS[0];
      stagePulse.update(elapsed, activeSpec.colorHex);
      ambientParticles.update(elapsed);

      const offsets = computeWaterfallLayerOffsets(
        stateRef.current.activeStep,
        stateRef.current.exploded
      );

      crownFinial.rotation.y = elapsed * 0.65;
      crownFinial.position.y = 3.06 + Math.sin(elapsed * 1.6) * 0.05;

      for (let i = 0; i < tierGroups.length; i++) {
        const tg = tierGroups[i];
        const isActive = i === stateRef.current.activeStep;
        const isHovered = i === stateRef.current.hoveredStep;
        const targetY = tg.baseY + offsets[i] + (isHovered ? 0.06 : 0);
        tg.group.position.y = dampScalar(tg.group.position.y, targetY, 7, dt);

        const targetScale = isActive ? 1.07 : isHovered ? 1.03 : 0.98;
        const s = dampScalar(tg.group.scale.x, targetScale, 8, dt);
        tg.group.scale.setScalar(s);

        const targetRot = isActive ? elapsed * 0.28 : idxRotationBase(i, elapsed);
        tg.group.rotation.y = dampScalar(tg.group.rotation.y, targetRot, 4, dt);

        tg.glowMat.emissiveIntensity = dampScalar(
          tg.glowMat.emissiveIntensity,
          isActive ? 1.7 : isHovered ? 1.05 : 0.32,
          7,
          dt
        );
      }

      const activeTg = tierGroups[stateRef.current.activeStep] ?? tierGroups[0];
      const orbitR = activeSpec.radius + 0.34;
      for (let m = 0; m < MOTE_COUNT; m++) {
        const a = (m / MOTE_COUNT) * Math.PI * 2 + elapsed * 0.55;
        _scratchDummy.position.set(
          Math.cos(a) * orbitR,
          activeTg.group.position.y + 0.14 + Math.sin(elapsed * 2 + m) * 0.08,
          Math.sin(a) * orbitR
        );
        _scratchDummy.rotation.set(elapsed + m, elapsed * 0.7, 0);
        _scratchDummy.scale.setScalar(0.85 + Math.sin(elapsed * 3 + m) * 0.2);
        _scratchDummy.updateMatrix();
        motesMesh.setMatrixAt(m, _scratchDummy.matrix);
      }
      motesMesh.instanceMatrix.needsUpdate = true;

      if (stateRef.current.resetRequested) {
        camera.position.x = dampScalar(camera.position.x, DEFAULT_CAMERA_POS[0], 7, dt);
        camera.position.y = dampScalar(camera.position.y, DEFAULT_CAMERA_POS[1], 7, dt);
        camera.position.z = dampScalar(camera.position.z, DEFAULT_CAMERA_POS[2], 7, dt);
        controls.target.x = dampScalar(controls.target.x, DEFAULT_CAMERA_TARGET[0], 7, dt);
        controls.target.y = dampScalar(controls.target.y, DEFAULT_CAMERA_TARGET[1], 7, dt);
        controls.target.z = dampScalar(controls.target.z, DEFAULT_CAMERA_TARGET[2], 7, dt);
        if (
          Math.abs(camera.position.x - DEFAULT_CAMERA_POS[0]) < 0.03 &&
          Math.abs(camera.position.z - DEFAULT_CAMERA_POS[2]) < 0.03
        ) {
          stateRef.current.resetRequested = false;
          stateRef.current.scrollDriveEnabled = true;
        }
      } else if (stateRef.current.scrollDriveEnabled && !prefersReducedMotion) {
        const targetAzimuth = computeScrollOrbitAngle(
          stateRef.current.scrollProgress,
          baseOrbitAzimuth
        );
        const targetX = Math.sin(targetAzimuth) * baseRadius;
        const targetZ = Math.cos(targetAzimuth) * baseRadius;
        const targetY = DEFAULT_CAMERA_POS[1] + (stateRef.current.scrollProgress - 0.5) * 0.45;
        camera.position.x = dampScalar(camera.position.x, targetX, 3.8, dt);
        camera.position.y = dampScalar(camera.position.y, targetY, 3.8, dt);
        camera.position.z = dampScalar(camera.position.z, targetZ, 3.8, dt);
      }

      controls.update();
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (isInViewport) {
        stepScene(dt);
        renderer.render(scene, camera);
      }

      if (prefersReducedMotion) return;

      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, tick, (id) => {
          timerId = id;
        });
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    stepScene(0.016);
    renderer.render(scene, camera);
    if (prefersReducedMotion) {
      controls.addEventListener('change', () => {
        if (!disposed) renderer.render(scene, camera);
      });
    } else if (isSoftwareGl) {
      scheduleAfterDraw(renderer, tick, (id) => {
        timerId = id;
      });
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('scroll', updateScrollProgress);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTexture.dispose();
      gridTex.dispose();
      brushedTex.dispose();
      shadowDiscTex.dispose();
      disposeSceneObject(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (!webglReady) {
    return (
      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center rounded-2xl bg-[#070b16] p-8 text-center text-white">
        <Layers className="h-10 w-10 text-indigo-400" aria-hidden="true" />
        <p className="mt-3 font-display text-lg font-semibold">
          Disjoint Optimization Waterfall
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="waterfall-3d-scene"
      data-active-step={activeStep}
      data-exploded={exploded}
      className="relative aspect-[4/3] w-full overflow-hidden bg-[#070b16]"
    >
      <div ref={mountRef} className="h-full w-full" />

      <div className="pointer-events-none absolute left-3.5 top-3.5 flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0a1020]/95 px-3 py-1.5">
        <Layers className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
        <span className="text-[11px] font-medium text-slate-200 whitespace-nowrap">
          {hoveredStep !== null
            ? `Inspecting: ${TIER_SPECS[hoveredStep]?.label ?? ''}`
            : 'Click any 3D tier · Drag to Orbit'}
        </span>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((prev) => !prev)}
          aria-expanded={dockOpen}
          className="mb-1.5 inline-flex items-center gap-1 rounded-md border border-slate-700/90 bg-[#0a1020]/95 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
        >
          {dockOpen ? (
            <>
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
              Hide Controls
            </>
          ) : (
            <>
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
              Show Controls
            </>
          )}
        </button>

        {dockOpen && (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-[#0a1020]/95 px-3.5 py-2">
            <span className="text-xs font-medium text-slate-200 truncate">
              Active Layer:{' '}
              <span className="font-semibold text-indigo-300">
                {TIER_SPECS[activeStep]?.label ?? TIER_SPECS[0].label}
              </span>
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setExploded((e) => !e)}
                aria-pressed={exploded}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-indigo-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {exploded ? (
                  <>
                    <Minimize2 className="h-3 w-3" aria-hidden="true" />
                    Compact Stack
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                    Explode Layers
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  stateRef.current.resetRequested = true;
                }}
                aria-label="Reset 3D waterfall camera"
                className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:border-indigo-400 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function idxRotationBase(idx: number, elapsed: number): number {
  return idx * 0.18 + Math.sin(elapsed * 0.25 + idx) * 0.08;
}
