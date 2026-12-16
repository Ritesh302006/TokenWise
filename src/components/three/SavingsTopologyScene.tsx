import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BarChart3, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import {
  applyStagePulseShader,
  create3DPlaqueSprite,
  createArchitecturalGridTexture,
  createBrushedMetalRoughnessTexture,
  createSoftShadowDiscTexture,
  createStudioEnvironment,
  detectSoftwareWebGL,
  disposeSceneObject,
  scheduleAfterDraw,
} from '../../lib/threeShared';
import { computeTopologyPillars, dampScalar } from '../../lib/threeSceneMath';
import type { WorkloadAnalysis } from '../../types/tokenwise';

interface SavingsTopologySceneProps {
  workloads: WorkloadAnalysis[];
}

type TopologyCamera = 'iso' | 'front';

const CAM_PRESETS: Record<TopologyCamera, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [0, 3.45, 6.75], target: [0, 1.05, 0] },
  front: { pos: [0, 1.9, 6.95], target: [0, 1.08, 0] },
};

export default function SavingsTopologyScene({ workloads }: SavingsTopologySceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<TopologyCamera>('iso');
  const [dockOpen, setDockOpen] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [webglReady, setWebglReady] = useState(true);

  const pillarSpecs = useMemo(
    () =>
      computeTopologyPillars(
        workloads.map((w) => ({
          id: w.workload.id,
          name: w.workload.name,
          currentMonthlyCost: w.currentMonthlyCost,
          optimizedMonthlyCost: w.optimizedMonthlyCost,
          optimizedWithCommittedCost: w.optimizedWithCommittedCost,
          percentageReduction: w.percentageReduction,
        })),
        2.75,
        0.36
      ),
    [workloads]
  );

  const workloadMeta = useMemo(
    () =>
      workloads.slice(0, 6).map((w) => ({
        title: w.workload.name,
        subtitle: `$${Math.round(w.currentMonthlyCost)} -> $${Math.round(w.optimizedMonthlyCost)} (-${w.percentageReduction.toFixed(0)}%)`,
      })),
    [workloads]
  );

  const stateRef = useRef({
    pillars: pillarSpecs,
    workloadMeta,
    preset: 'iso' as TopologyCamera,
    transitionActive: false,
    activeIndex: 0,
    hoveredIndex: null as number | null,
    rebuildNeeded: false,
  });

  useEffect(() => {
    stateRef.current.pillars = pillarSpecs;
    stateRef.current.workloadMeta = workloadMeta;
    stateRef.current.rebuildNeeded = true;
    setActiveIndex((prev) => (prev < workloads.length ? prev : 0));
  }, [pillarSpecs, workloadMeta, workloads.length]);

  useEffect(() => {
    stateRef.current.preset = preset;
    stateRef.current.transitionActive = true;
  }, [preset]);

  useEffect(() => {
    stateRef.current.activeIndex = activeIndex;
  }, [activeIndex]);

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
    const height = Math.max(container.clientHeight, 260);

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
      'Interactive 3D Portfolio Cost & Savings Topology'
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
    scene.fog = new THREE.FogExp2(0x070b16, 0.048);

    const envTexture = createStudioEnvironment(renderer, scene);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
    camera.position.set(...CAM_PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAM_PRESETS.iso.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.12;
    controls.addEventListener('start', () => {
      stateRef.current.transitionActive = false;
    });

    const hemiLight = new THREE.HemisphereLight(0xa5b4fc, 0x090d1a, 0.98);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.2);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x10b981, 1.15);
    rimLight.position.set(-5, 4, -4);
    scene.add(rimLight);

    const gridTex = createArchitecturalGridTexture(maxAniso, '#3730a3', '#070b16');
    const brushedTex = createBrushedMetalRoughnessTexture(maxAniso);
    const shadowDiscTex = createSoftShadowDiscTexture();

    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gridTex,
      roughness: 0.76,
      metalness: 0.22,
    });
    const stagePulse = applyStagePulseShader(floorMat, 0x10b981);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const baseAlloyMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      metalness: 0.86,
      roughness: 0.26,
      roughnessMap: brushedTex,
      clearcoat: 0.25,
    });
    const capTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      metalness: 0.92,
      roughness: 0.16,
      anisotropy: 0.6,
    });
    const baselineMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      metalness: 0.45,
      roughness: 0.65,
      clearcoat: 0.15,
    });

    const clusterRoot = new THREE.Group();
    scene.add(clusterRoot);

    interface PillarNode {
      index: number;
      group: THREE.Group;
      currentPillar: THREE.Mesh;
      currentCap: THREE.Mesh;
      optimizedPillar: THREE.Mesh;
      optimizedMat: THREE.MeshPhysicalMaterial;
      committedRing: THREE.Mesh;
      haloMat: THREE.MeshBasicMaterial;
      plaqueSprite: THREE.Sprite;
      targetCurH: number;
      targetOptH: number;
      targetComH: number;
    }

    let nodes: PillarNode[] = [];
    let interactables: THREE.Object3D[] = [];

    const unitBoxGeo = new THREE.BoxGeometry(0.42, 1, 0.42);
    const unitCapGeo = new THREE.BoxGeometry(0.46, 0.06, 0.46);
    const baseHexGeo = new THREE.CylinderGeometry(0.74, 0.82, 0.14, 6);
    const ringGeo = new THREE.TorusGeometry(0.28, 0.024, 10, 28);
    const haloGeo = new THREE.RingGeometry(0.78, 0.86, 28);
    const shadowGeo = new THREE.CircleGeometry(1.05, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowDiscTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    const rebuildNodes = () => {
      for (const n of nodes) {
        n.optimizedMat.dispose();
        n.haloMat.dispose();
        n.plaqueSprite.material.map?.dispose();
        n.plaqueSprite.material.dispose();
        clusterRoot.remove(n.group);
      }
      nodes = [];
      interactables = [];

      const specs = stateRef.current.pillars;
      specs.forEach((spec, idx) => {
        const group = new THREE.Group();
        group.position.set(spec.xPos, 0, 0);
        clusterRoot.add(group);

        const disc = new THREE.Mesh(shadowGeo, shadowMat);
        disc.rotation.x = -Math.PI / 2;
        disc.position.y = 0.004;
        group.add(disc);

        const basePad = new THREE.Mesh(baseHexGeo, baseAlloyMat);
        basePad.position.y = 0.07;
        basePad.receiveShadow = !isSoftwareGl;
        basePad.castShadow = !isSoftwareGl;
        group.add(basePad);

        // Baseline Spend Column (Left-back offset)
        const currentPillar = new THREE.Mesh(unitBoxGeo, baselineMat);
        currentPillar.position.set(-0.28, 0.14 + spec.currentHeight * 0.5, -0.14);
        currentPillar.scale.y = spec.currentHeight;
        currentPillar.castShadow = !isSoftwareGl;
        group.add(currentPillar);

        const currentCap = new THREE.Mesh(unitCapGeo, capTrimMat);
        currentCap.position.set(-0.28, 0.14 + spec.currentHeight + 0.03, -0.14);
        group.add(currentCap);

        // Optimized Spend Crystalline Column (Right-front offset)
        const optimizedMat = new THREE.MeshPhysicalMaterial({
          color: 0x4f46e5,
          emissive: 0x10b981,
          emissiveIntensity: idx === stateRef.current.activeIndex ? 0.95 : 0.45,
          metalness: 0.25,
          roughness: 0.14,
          clearcoat: 1.0,
        });
        const optimizedPillar = new THREE.Mesh(unitBoxGeo, optimizedMat);
        optimizedPillar.position.set(0.28, 0.14 + spec.optimizedHeight * 0.5, 0.14);
        optimizedPillar.scale.y = spec.optimizedHeight;
        optimizedPillar.castShadow = !isSoftwareGl;
        group.add(optimizedPillar);

        // Hypothetical Meterline (-20%) reference collar floating around optimized pillar
        const committedRing = new THREE.Mesh(ringGeo, capTrimMat);
        committedRing.rotation.x = Math.PI / 2;
        committedRing.position.set(0.28, 0.14 + spec.committedHeight, 0.14);
        group.add(committedRing);

        const haloMat = new THREE.MeshBasicMaterial({
          color: 0x10b981,
          transparent: true,
          opacity: idx === stateRef.current.activeIndex ? 0.78 : 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.rotation.x = -Math.PI / 2;
        halo.position.y = 0.02;
        group.add(halo);

        const meta = stateRef.current.workloadMeta[idx];
        const plaque = create3DPlaqueSprite(
          meta?.title ?? spec.name,
          meta?.subtitle ?? `-${spec.savingsPct}%`,
          idx === stateRef.current.activeIndex ? '#34d399' : '#818cf8',
          maxAniso,
          1.45
        );
        plaque.sprite.position.set(0, 0.44, 0.88);
        group.add(plaque.sprite);

        const proxy = new THREE.Mesh(
          new THREE.CylinderGeometry(0.85, 0.85, 2.9, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxy.position.y = 1.45;
        proxy.userData = { index: idx };
        group.add(proxy);
        interactables.push(proxy);

        nodes.push({
          index: idx,
          group,
          currentPillar,
          currentCap,
          optimizedPillar,
          optimizedMat,
          committedRing,
          haloMat,
          plaqueSprite: plaque.sprite,
          targetCurH: spec.currentHeight,
          targetOptH: spec.optimizedHeight,
          targetComH: spec.committedHeight,
        });
      });

      stateRef.current.rebuildNeeded = false;
    };

    rebuildNodes();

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
        const idx = Number(hits[0].object.userData.index ?? 0);
        renderer.domElement.style.cursor = 'pointer';
        stateRef.current.hoveredIndex = idx;
        setHoveredIndex((prev) => (prev === idx ? prev : idx));
      } else {
        renderer.domElement.style.cursor = 'grab';
        stateRef.current.hoveredIndex = null;
        setHoveredIndex((prev) => (prev === null ? prev : null));
      }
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
        const idx = Number(hits[0].object.userData.index ?? 0);
        setActiveIndex(idx);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 280);
        const h = Math.max(entry.contentRect.height, 260);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let isInViewport = true;
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isInViewport = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let elapsed = 0;
    let lastTime = performance.now();

    const stepScene = (dt: number) => {
      if (stateRef.current.rebuildNeeded) {
        rebuildNodes();
      }
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      stagePulse.update(elapsed, 0x10b981);

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const isFocus = i === stateRef.current.activeIndex || i === stateRef.current.hoveredIndex;

        const nextCurH = dampScalar(n.currentPillar.scale.y, n.targetCurH, 6.5, dt);
        n.currentPillar.scale.y = nextCurH;
        n.currentPillar.position.y = 0.14 + nextCurH * 0.5;
        n.currentCap.position.y = 0.14 + nextCurH + 0.03;

        const nextOptH = dampScalar(n.optimizedPillar.scale.y, n.targetOptH, 6.5, dt);
        n.optimizedPillar.scale.y = nextOptH;
        n.optimizedPillar.position.y = 0.14 + nextOptH * 0.5;

        n.committedRing.position.y = dampScalar(
          n.committedRing.position.y,
          0.14 + n.targetComH,
          6.5,
          dt
        );
        n.committedRing.rotation.z = elapsed * 0.6 + i;

        n.optimizedMat.emissiveIntensity = dampScalar(
          n.optimizedMat.emissiveIntensity,
          isFocus ? 1.35 : 0.45,
          7,
          dt
        );
        n.haloMat.opacity = dampScalar(n.haloMat.opacity, isFocus ? 0.85 : 0.22, 7, dt);

        const targetScale = isFocus ? 1.05 : 1.0;
        const s = dampScalar(n.group.scale.x, targetScale, 8, dt);
        n.group.scale.setScalar(s);
      }

      if (stateRef.current.transitionActive) {
        const cfg = CAM_PRESETS[stateRef.current.preset];
        camera.position.x = dampScalar(camera.position.x, cfg.pos[0], 6, dt);
        camera.position.y = dampScalar(camera.position.y, cfg.pos[1], 6, dt);
        camera.position.z = dampScalar(camera.position.z, cfg.pos[2], 6, dt);
        controls.target.x = dampScalar(controls.target.x, cfg.target[0], 6, dt);
        controls.target.y = dampScalar(controls.target.y, cfg.target[1], 6, dt);
        controls.target.z = dampScalar(controls.target.z, cfg.target[2], 6, dt);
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
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTexture.dispose();
      gridTex.dispose();
      brushedTex.dispose();
      shadowDiscTex.dispose();
      unitBoxGeo.dispose();
      unitCapGeo.dispose();
      baseHexGeo.dispose();
      ringGeo.dispose();
      haloGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      baseAlloyMat.dispose();
      capTrimMat.dispose();
      baselineMat.dispose();
      disposeSceneObject(scene);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const inspectedIdx = hoveredIndex ?? activeIndex;
  const inspectedWorkload = workloads[inspectedIdx] ?? workloads[0];

  if (!webglReady) {
    return (
      <div className="flex h-[300px] w-full flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#070b16] p-6 text-center text-white">
        <BarChart3 className="h-8 w-8 text-indigo-400" aria-hidden="true" />
        <p className="mt-2 font-display text-sm font-semibold">3D Portfolio Savings Topology</p>
      </div>
    );
  }

  return (
    <div
      data-testid="topology-3d-scene"
      className="relative h-[320px] sm:h-[360px] w-full overflow-hidden rounded-xl border border-slate-800/90 bg-[#070b16]"
    >
      <div ref={mountRef} className="h-full w-full" />

      <div className="pointer-events-none absolute left-3.5 top-3.5 flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0a1020]/95 px-3 py-1.5">
        <BarChart3 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        <span className="text-[11px] font-medium text-slate-200 whitespace-nowrap">
          3D Spend Topology · Baseline (Dark) vs. Optimized (Glowing)
        </span>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((p) => !p)}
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
            {inspectedWorkload ? (
              <p className="text-xs text-slate-300 truncate max-w-[340px]">
                <span className="font-semibold text-white">{inspectedWorkload.workload.name}</span>{' '}
                <span className="font-mono text-slate-400 tabular-nums">
                  ${Math.round(inspectedWorkload.currentMonthlyCost)} →{' '}
                </span>
                <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                  ${Math.round(inspectedWorkload.optimizedMonthlyCost)}/mo (-
                  {inspectedWorkload.percentageReduction.toFixed(0)}%)
                </span>
              </p>
            ) : (
              <span className="text-xs text-slate-400">Select any 3D pillar</span>
            )}

            <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Topology camera">
              {(['iso', 'front'] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => setPreset(view)}
                  aria-pressed={preset === view}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    preset === view
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {view}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPreset('iso')}
                aria-label="Reset 3D topology camera"
                className="ml-1 inline-flex items-center justify-center rounded-md border border-slate-700 p-1 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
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
