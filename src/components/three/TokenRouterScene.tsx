import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ChevronDown, ChevronUp, Cpu, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import {
  applyStagePulseShader,
  create3DPlaqueSprite,
  createAmbientParticleField,
  createArchitecturalGridTexture,
  createBrushedMetalRoughnessTexture,
  createFresnelShieldMaterial,
  createSoftShadowDiscTexture,
  createStudioEnvironment,
  detectSoftwareWebGL,
  disposeSceneObject,
  scheduleAfterDraw,
} from '../../lib/threeShared';
import {
  computeMouseParallaxOffset,
  dampScalar,
  getScenarioFocusConfig,
  type HeroScenarioKey,
} from '../../lib/threeSceneMath';

interface TokenRouterSceneProps {
  scenarioId: HeroScenarioKey;
  recommendedModelName: string;
  savingsPercent: number;
  onSelectScenario?: (scenarioId: HeroScenarioKey) => void;
}

type CameraPreset = 'iso' | 'top' | 'front';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [1.85, 5.05, 9.45], target: [0, 0.55, 0] },
  top: { pos: [0, 7.6, 2.1], target: [0, 0.25, 0] },
  front: { pos: [0, 2.25, 9.35], target: [0, 0.6, 0] },
};

const NODE_SCENARIOS: Array<{
  scenarioId: HeroScenarioKey;
  shortTag: string;
  title: string;
  sublabel: string;
  colorHex: number;
  accentCss: string;
  pos: [number, number, number];
}> = [
  {
    scenarioId: 'support',
    shortTag: 'Tier',
    title: 'MODEL TIER',
    sublabel: 'GPT-4.1 -> LPU (-95%)',
    colorHex: 0x6366f1,
    accentCss: '#818cf8',
    pos: [-2.05, 0, 1.3],
  },
  {
    scenarioId: 'code',
    shortTag: 'Cache',
    title: 'PROMPT CACHE',
    sublabel: 'Prefix Hits (-90%)',
    colorHex: 0x10b981,
    accentCss: '#34d399',
    pos: [0, 0, -2.05],
  },
  {
    scenarioId: 'extraction',
    shortTag: 'Batch',
    title: '24H BATCH API',
    sublabel: 'Async Queue (-50%)',
    colorHex: 0x0ea5e9,
    accentCss: '#38bdf8',
    pos: [2.05, 0, 1.3],
  },
];

// Reusable zero-GC math scratch objects
const _scratchVec = new THREE.Vector3();
const _scratchDummy = new THREE.Object3D();

export default function TokenRouterScene({
  scenarioId,
  recommendedModelName,
  savingsPercent,
  onSelectScenario,
}: TokenRouterSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPreset>('iso');
  const [isPaused, setIsPaused] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [hoveredTitle, setHoveredTitle] = useState<string | null>(null);
  const [webglReady, setWebglReady] = useState(true);

  const stateRef = useRef({
    scenarioId,
    preset: 'iso' as CameraPreset,
    isPaused: false,
    transitionActive: false,
    pointerNormX: 0,
    pointerNormY: 0,
    pointerInside: false,
    onSelectScenario,
  });

  useEffect(() => {
    stateRef.current.scenarioId = scenarioId;
    stateRef.current.onSelectScenario = onSelectScenario;
  }, [scenarioId, onSelectScenario]);

  useEffect(() => {
    stateRef.current.preset = preset;
    stateRef.current.transitionActive = true;
  }, [preset]);

  useEffect(() => {
    stateRef.current.isPaused = isPaused;
  }, [isPaused]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)
      ) {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
    renderer.domElement.setAttribute('aria-label', 'Interactive 3D AI Token Router');

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setWebglReady(false);
    };
    const handleContextRestored = () => {
      setWebglReady(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b16);
    scene.fog = new THREE.FogExp2(0x070b16, 0.046);

    const envTexture = createStudioEnvironment(renderer, scene);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(...CAMERA_PRESETS.iso.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.iso.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = Math.PI / 2 - 0.1;

    controls.addEventListener('start', () => {
      stateRef.current.transitionActive = false;
    });

    // 3-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight(0xa5b4fc, 0x090d1a, 0.98);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.35);
    keyLight.position.set(5, 8.5, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 22;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.25);
    rimLight.position.set(-5.5, 4, -5);
    scene.add(rimLight);

    // Procedural architectural textures
    const floorGridTex = createArchitecturalGridTexture(maxAniso, '#4338ca', '#070b16');
    const brushedRoughTex = createBrushedMetalRoughnessTexture(maxAniso);
    const shadowDiscTex = createSoftShadowDiscTexture();

    // Ground plane with custom onBeforeCompile radial pulse shader
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorGridTex,
      roughness: 0.72,
      metalness: 0.25,
    });
    const stagePulse = applyStagePulseShader(groundMat, 0x6366f1);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = !isSoftwareGl;
    scene.add(ground);

    // Ambient instanced spatial particles
    const ambientField = createAmbientParticleField(42, 2.8, 6.4, 3.6);
    scene.add(ambientField.mesh);

    // Materials
    const brushedAlloyMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      metalness: 0.88,
      roughness: 0.28,
      roughnessMap: brushedRoughTex,
      clearcoat: 0.25,
    });
    const titaniumTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0x94a3b8,
      metalness: 0.92,
      roughness: 0.16,
      anisotropy: 0.75,
    });
    const darkSlateMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.35,
      roughness: 0.78,
    });

    // Contact shadow disc under central hub
    const centerShadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 32),
      new THREE.MeshBasicMaterial({
        map: shadowDiscTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    centerShadowDisc.rotation.x = -Math.PI / 2;
    centerShadowDisc.position.y = 0.0;
    scene.add(centerShadowDisc);

    // --- 1. CENTRAL OPTICAL ROUTING CORE (Composite 9-part THREE.Group) ---
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    const octShape = new THREE.Shape();
    const octR = 1.05;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * octR;
      const y = Math.sin(a) * octR;
      if (i === 0) octShape.moveTo(x, y);
      else octShape.lineTo(x, y);
    }
    octShape.closePath();

    const plinthGeo = new THREE.ExtrudeGeometry(octShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    plinthGeo.rotateX(-Math.PI / 2);
    const plinthMesh = new THREE.Mesh(plinthGeo, brushedAlloyMat);
    plinthMesh.position.y = 0.02;
    plinthMesh.castShadow = !isSoftwareGl;
    plinthMesh.receiveShadow = !isSoftwareGl;
    coreGroup.add(plinthMesh);

    const collarPoints = [
      new THREE.Vector2(0.45, 0.26),
      new THREE.Vector2(0.84, 0.26),
      new THREE.Vector2(0.88, 0.36),
      new THREE.Vector2(0.76, 0.44),
      new THREE.Vector2(0.42, 0.44),
    ];
    const collarMesh = new THREE.Mesh(new THREE.LatheGeometry(collarPoints, 32), titaniumTrimMat);
    collarMesh.castShadow = !isSoftwareGl;
    coreGroup.add(collarMesh);

    const coreGlowMat = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      emissive: 0x4f46e5,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.2,
    });
    const emitterRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.032, 12, 48), coreGlowMat);
    emitterRing.rotation.x = Math.PI / 2;
    emitterRing.position.y = 0.44;
    coreGroup.add(emitterRing);

    const innerGyro = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.028, 12, 48), titaniumTrimMat);
    innerGyro.position.y = 1.18;
    coreGroup.add(innerGyro);

    const outerGyro = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.024, 12, 48), brushedAlloyMat);
    outerGyro.position.y = 1.18;
    coreGroup.add(outerGyro);

    const prismMat = new THREE.MeshPhysicalMaterial({
      color: 0x818cf8,
      metalness: 0.05,
      roughness: 0.06,
      ior: 1.58,
      iridescence: isSoftwareGl ? 0 : 0.85,
      iridescenceIOR: 1.4,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.72,
      thickness: 1.2,
      attenuationColor: new THREE.Color(0x4f46e5),
      transparent: true,
      opacity: isSoftwareGl ? 0.62 : 1.0,
    });
    const prismCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), prismMat);
    prismCrystal.position.y = 1.18;
    prismCrystal.castShadow = !isSoftwareGl;
    coreGroup.add(prismCrystal);

    const innerSeed = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), coreGlowMat);
    innerSeed.position.y = 1.18;
    coreGroup.add(innerSeed);

    // Part 8: Custom GLSL Fresnel Aura Shell around prism
    const fresnelMat = createFresnelShieldMaterial(0x6366f1);
    const fresnelAura = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 18), fresnelMat);
    fresnelAura.position.y = 1.18;
    coreGroup.add(fresnelAura);

    // Part 9: Three vertical anodized stabilizer fins around prism
    const finGeo = new THREE.BoxGeometry(0.06, 0.72, 0.16);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      const fin = new THREE.Mesh(finGeo, darkSlateMat);
      fin.position.set(Math.cos(a) * 0.72, 0.76, Math.sin(a) * 0.72);
      fin.rotation.y = -a;
      fin.castShadow = !isSoftwareGl;
      coreGroup.add(fin);
    }

    // Central FinOps Gateway nameplate above prism
    const corePlaque = create3DPlaqueSprite(
      'AI API ROUTER',
      'Token Cost Optimizer',
      '#818cf8',
      maxAniso,
      1.42
    );
    corePlaque.sprite.position.set(0, 2.38, 0);
    coreGroup.add(corePlaque.sprite);

    // --- 2. THREE COMPOSITE DOWNSTREAM OPTIMIZATION NODES + FIBER CONDUITS ---
    const interactables: THREE.Object3D[] = [];
    const nodeGroups: Array<{
      scenarioId: HeroScenarioKey;
      title: string;
      group: THREE.Group;
      beaconMat: THREE.MeshStandardMaterial;
      haloMesh: THREE.Mesh;
      conduitMat: THREE.MeshStandardMaterial;
      curve: THREE.CatmullRomCurve3;
      proxyMesh: THREE.Mesh;
    }> = [];

    NODE_SCENARIOS.forEach((cfg, idx) => {
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(cfg.pos[0], 0, cfg.pos[2]);
      scene.add(nodeGroup);

      const nodeShadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.92, 24),
        new THREE.MeshBasicMaterial({
          map: shadowDiscTex,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      nodeShadow.rotation.x = -Math.PI / 2;
      nodeShadow.position.y = 0.005;
      nodeGroup.add(nodeShadow);

      const basePad = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.18, 8), brushedAlloyMat);
      basePad.position.y = 0.09;
      basePad.castShadow = !isSoftwareGl;
      basePad.receiveShadow = !isSoftwareGl;
      nodeGroup.add(basePad);

      const beaconMat = new THREE.MeshStandardMaterial({
        color: cfg.colorHex,
        emissive: cfg.colorHex,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.35,
      });

      if (idx === 0) {
        for (let tier = 0; tier < 3; tier++) {
          const w = 0.78 - tier * 0.14;
          const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, w), darkSlateMat);
          slab.position.y = 0.28 + tier * 0.24;
          slab.castShadow = !isSoftwareGl;
          nodeGroup.add(slab);

          const spacer = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.06, w * 0.85), beaconMat);
          spacer.position.y = 0.39 + tier * 0.24;
          nodeGroup.add(spacer);
        }
        const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), titaniumTrimMat);
        crown.position.y = 1.14;
        nodeGroup.add(crown);
      } else if (idx === 1) {
        const lathePts = [
          new THREE.Vector2(0.01, 0.18),
          new THREE.Vector2(0.46, 0.18),
          new THREE.Vector2(0.46, 0.52),
          new THREE.Vector2(0.36, 0.62),
          new THREE.Vector2(0.36, 0.96),
          new THREE.Vector2(0.44, 1.04),
          new THREE.Vector2(0.01, 1.04),
        ];
        const stackBody = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 28), darkSlateMat);
        stackBody.castShadow = !isSoftwareGl;
        nodeGroup.add(stackBody);

        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.26, 24), beaconMat);
        sleeve.position.y = 0.78;
        nodeGroup.add(sleeve);

        const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.12, 24), titaniumTrimMat);
        topCap.position.y = 1.1;
        nodeGroup.add(topCap);
      } else {
        const colGeo = new THREE.BoxGeometry(0.26, 0.78, 0.36);
        const colL = new THREE.Mesh(colGeo, darkSlateMat);
        colL.position.set(-0.2, 0.56, 0);
        colL.castShadow = !isSoftwareGl;
        nodeGroup.add(colL);

        const colR = new THREE.Mesh(colGeo, darkSlateMat);
        colR.position.set(0.2, 0.56, 0);
        colR.castShadow = !isSoftwareGl;
        nodeGroup.add(colR);

        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.12, 0.42), titaniumTrimMat);
        bridge.position.y = 0.98;
        nodeGroup.add(bridge);

        const coreBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.64, 16), beaconMat);
        coreBar.position.y = 0.54;
        nodeGroup.add(coreBar);
      }

      const haloMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.66, 0.76, 32),
        new THREE.MeshBasicMaterial({
          color: cfg.colorHex,
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      haloMesh.rotation.x = -Math.PI / 2;
      haloMesh.position.y = 0.02;
      nodeGroup.add(haloMesh);

      const proxyMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.76, 0.76, 1.35, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      proxyMesh.position.y = 0.68;
      proxyMesh.userData = { scenarioId: cfg.scenarioId, title: cfg.title };
      nodeGroup.add(proxyMesh);
      interactables.push(proxyMesh);

      const midX = cfg.pos[0] * 0.52;
      const midZ = cfg.pos[2] * 0.52;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.48, 0),
        new THREE.Vector3(midX, 0.24, midZ),
        new THREE.Vector3(cfg.pos[0], 0.34, cfg.pos[2]),
      ]);
      const conduitMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: cfg.colorHex,
        emissiveIntensity: 0.22,
        roughness: 0.35,
        metalness: 0.6,
      });
      const conduitMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.035, 8, false), conduitMat);
      scene.add(conduitMesh);

      const nodePlaque = create3DPlaqueSprite(
        cfg.title,
        cfg.sublabel,
        cfg.accentCss,
        maxAniso,
        1.32
      );
      nodePlaque.sprite.position.set(
        cfg.pos[0] < 0 ? 0.24 : cfg.pos[0] > 0 ? -0.24 : 1.02,
        cfg.pos[0] === 0 ? 1.72 : 1.56,
        0
      );
      nodeGroup.add(nodePlaque.sprite);

      nodeGroups.push({
        scenarioId: cfg.scenarioId,
        title: cfg.title,
        group: nodeGroup,
        beaconMat,
        haloMesh,
        conduitMat,
        curve,
        proxyMesh,
      });
    });

    // --- 3. INSTANCED ANIMATED HEXAGONAL LLM TOKEN COIN STREAM (48 tokens) ---
    const PACKETS_PER_CHANNEL = 16;
    const TOTAL_PACKETS = PACKETS_PER_CHANNEL * nodeGroups.length;
    const packetGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.028, 6);
    const packetMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x6366f1,
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.45,
    });
    const packetInstances = new THREE.InstancedMesh(packetGeo, packetMat, TOTAL_PACKETS);
    packetInstances.frustumCulled = false;

    const packetColors = [new THREE.Color(0x818cf8), new THREE.Color(0x34d399), new THREE.Color(0x38bdf8)];
    for (let i = 0; i < TOTAL_PACKETS; i++) {
      const ch = Math.floor(i / PACKETS_PER_CHANNEL);
      packetInstances.setColorAt(i, packetColors[ch]);
    }
    if (packetInstances.instanceColor) {
      packetInstances.instanceColor.needsUpdate = true;
    }
    scene.add(packetInstances);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting hover & pointer parallax
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycastTime = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      stateRef.current.pointerNormX = pointer.x;
      stateRef.current.pointerNormY = pointer.y;
      stateRef.current.pointerInside = true;
    };

    const onPointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      const now = performance.now();
      if (now - lastRaycastTime < 45) return;
      lastRaycastTime = now;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const hitTitle = String(hits[0].object.userData.title ?? '');
        renderer.domElement.style.cursor = 'pointer';
        setHoveredTitle((prev) => (prev === hitTitle ? prev : hitTitle));
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredTitle((prev) => (prev === null ? prev : null));
      }
    };

    const onPointerLeave = () => {
      stateRef.current.pointerInside = false;
      stateRef.current.pointerNormX = 0;
      stateRef.current.pointerNormY = 0;
      setHoveredTitle(null);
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
        const scId = hits[0].object.userData.scenarioId as HeroScenarioKey | undefined;
        if (scId && stateRef.current.onSelectScenario) {
          stateRef.current.onSelectScenario(scId);
        }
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
      const focus = getScenarioFocusConfig(stateRef.current.scenarioId);
      if (!stateRef.current.isPaused && !prefersReducedMotion) {
        elapsed += dt * focus.packetSpeedMultiplier;
      }

      // Custom GLSL floor pulse & Fresnel aura uniforms
      stagePulse.update(elapsed, focus.accentHex);
      fresnelMat.uniforms.uTime.value = elapsed;
      fresnelMat.uniforms.uColor.value.setHex(focus.accentHex);
      ambientField.update(elapsed);

      // Mouse parallax tilt on central core group
      const [tiltX, tiltY] = stateRef.current.pointerInside
        ? computeMouseParallaxOffset(
            stateRef.current.pointerNormX,
            stateRef.current.pointerNormY,
            0.14
          )
        : [0, 0];
      coreGroup.rotation.z = dampScalar(coreGroup.rotation.z, -tiltX, 5, dt);
      coreGroup.rotation.x = dampScalar(coreGroup.rotation.x, tiltY * 0.75, 5, dt);

      // Central prism & gyroscope kinematics
      prismCrystal.rotation.y = elapsed * 0.55;
      prismCrystal.position.y = 1.18 + Math.sin(elapsed * 1.8) * 0.05;
      innerSeed.rotation.x = -elapsed * 0.9;
      innerSeed.rotation.z = elapsed * 0.7;
      fresnelAura.position.y = prismCrystal.position.y;

      innerGyro.rotation.x = Math.PI / 3 + Math.sin(elapsed * 0.7) * 0.25;
      innerGyro.rotation.y = elapsed * 0.8;

      outerGyro.rotation.z = -elapsed * 0.45;
      outerGyro.rotation.x = Math.cos(elapsed * 0.5) * 0.35;

      // Update active scenario node glow + conduit glow + scale pulse
      for (let i = 0; i < nodeGroups.length; i++) {
        const ng = nodeGroups[i];
        const isActive = ng.scenarioId === stateRef.current.scenarioId;
        const targetIntensity = isActive ? 1.8 : 0.42;
        ng.beaconMat.emissiveIntensity = dampScalar(
          ng.beaconMat.emissiveIntensity,
          targetIntensity,
          8,
          dt
        );
        ng.conduitMat.emissiveIntensity = dampScalar(
          ng.conduitMat.emissiveIntensity,
          isActive ? 0.65 : 0.16,
          8,
          dt
        );
        const haloMat = ng.haloMesh.material as THREE.MeshBasicMaterial;
        haloMat.opacity = dampScalar(haloMat.opacity, isActive ? 0.88 : 0.25, 8, dt);
        const targetScale = isActive ? 1.08 + Math.sin(elapsed * 3) * 0.025 : 0.98;
        const nextScale = dampScalar(ng.group.scale.x, targetScale, 8, dt);
        ng.group.scale.setScalar(nextScale);
      }

      // Smoothly update instanced token packets along Bezier fiber curves
      let instanceIdx = 0;
      for (let ch = 0; ch < nodeGroups.length; ch++) {
        const ng = nodeGroups[ch];
        const isActive = ng.scenarioId === stateRef.current.scenarioId;
        for (let k = 0; k < PACKETS_PER_CHANNEL; k++) {
          const speed = isActive ? 0.44 : 0.22;
          const t = (elapsed * speed + k / PACKETS_PER_CHANNEL) % 1;
          ng.curve.getPointAt(t, _scratchVec);
          _scratchDummy.position.copy(_scratchVec);
          _scratchDummy.position.y += Math.sin(t * Math.PI) * 0.14;
          _scratchDummy.rotation.set(elapsed * 2 + k, elapsed * 1.5, 0);
          const pktScale = isActive ? 1.28 : 0.72;
          _scratchDummy.scale.setScalar(pktScale * (0.65 + Math.sin(t * Math.PI) * 0.55));
          _scratchDummy.updateMatrix();
          packetInstances.setMatrixAt(instanceIdx++, _scratchDummy.matrix);
        }
      }
      packetInstances.instanceMatrix.needsUpdate = true;

      // Smooth damped camera preset transitions
      if (stateRef.current.transitionActive) {
        const targetCfg = CAMERA_PRESETS[stateRef.current.preset];
        camera.position.x = dampScalar(
          camera.position.x,
          targetCfg.pos[0] + focus.cameraOffsetAzimuth * 2.2,
          5.5,
          dt
        );
        camera.position.y = dampScalar(camera.position.y, targetCfg.pos[1], 5.5, dt);
        camera.position.z = dampScalar(camera.position.z, targetCfg.pos[2], 5.5, dt);
        controls.target.x = dampScalar(controls.target.x, targetCfg.target[0], 6, dt);
        controls.target.y = dampScalar(controls.target.y, targetCfg.target[1], 6, dt);
        controls.target.z = dampScalar(controls.target.z, targetCfg.target[2], 6, dt);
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
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      envTexture.dispose();
      floorGridTex.dispose();
      brushedRoughTex.dispose();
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
      <div className="flex h-full min-h-[360px] w-full flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
        <Sparkles className="h-10 w-10 text-indigo-400" aria-hidden="true" />
        <p className="mt-3 font-display text-lg font-semibold text-white">
          Multi-Provider Token Architecture
        </p>
        <p className="mt-1 text-xs text-slate-400">
          {recommendedModelName} · -{savingsPercent.toFixed(0)}% spend
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="hero-3d-scene"
      data-scenario={scenarioId}
      className="relative flex h-full min-h-[380px] w-full flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-[#070b16] shadow-2xl shadow-black/45"
    >
      {/* Dedicated WebGL Mount Ref */}
      <div ref={mountRef} className="h-full w-full flex-1" />

      {/* Top-left static telemetry label (no pulsating dot, no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute left-3.5 top-3.5 flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0a1020]/95 px-3 py-1.5">
        <Cpu className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
        <span className="text-[11px] font-medium text-slate-200 whitespace-nowrap">
          {hoveredTitle ? `Inspecting: ${hoveredTitle}` : 'Interactive 3D Router · Drag to Orbit'}
        </span>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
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
          <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/80 bg-[#0a1020]/95 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <p className="text-xs text-slate-300 truncate max-w-[230px]">
                Target:{' '}
                <span className="font-semibold text-white">{recommendedModelName}</span>{' '}
                <span className="font-mono text-emerald-400 tabular-nums whitespace-nowrap">
                  · -{savingsPercent.toFixed(0)}%
                </span>
              </p>

              {onSelectScenario && (
                <div
                  className="hidden sm:flex items-center gap-1 border-l border-slate-800 pl-2"
                  role="group"
                  aria-label="3D node selector"
                >
                  {NODE_SCENARIOS.map((node) => {
                    const active = scenarioId === node.scenarioId;
                    return (
                      <button
                        key={node.scenarioId}
                        type="button"
                        onClick={() => onSelectScenario(node.scenarioId)}
                        aria-pressed={active}
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-indigo-600/90 text-white'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {node.shortTag}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0" role="group" aria-label="3D camera presets">
              {(['iso', 'top', 'front'] as const).map((view) => (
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
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Resume 3D token stream' : 'Pause 3D token stream'}
                className="ml-1 inline-flex items-center justify-center rounded-md border border-slate-700 p-1 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              >
                {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setPreset('iso')}
                aria-label="Reset 3D camera view"
                className="inline-flex items-center justify-center rounded-md border border-slate-700 p-1 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
