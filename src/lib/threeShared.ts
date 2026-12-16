import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { isSoftwareRendererString } from './threeSceneMath';

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoftwareRendererString(gpu);
  } catch {
    return true;
  }
}

export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene
): THREE.Texture {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  roomEnv.dispose();
  pmremGenerator.dispose();
  return envTarget.texture;
}

export function createArchitecturalGridTexture(
  maxAnisotropy: number,
  accentColor = '#312e81',
  bgHex = '#080d1a'
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(99, 102, 241, 0.14)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  texture.needsUpdate = true;
  return texture;
}

export function createBrushedMetalRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const shade = 110 + Math.floor(Math.sin(y * 0.7) * 26 + ((y * 17) % 24));
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.fillRect(0, y, size, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  texture.needsUpdate = true;
  return texture;
}

export function createSoftShadowDiscTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
    grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Extends a PBR MeshStandardMaterial with a radial pulse wave across the floor
 * via onBeforeCompile while preserving shadows and RoomEnvironment lighting.
 */
export function applyStagePulseShader(
  material: THREE.MeshStandardMaterial,
  initialColor = 0x6366f1
): { update: (time: number, accentColorHex?: number) => void } {
  const pulseState = {
    time: { value: 0 },
    accentColor: { value: new THREE.Color(initialColor) },
  };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPulseTime = pulseState.time;
    shader.uniforms.uPulseColor = pulseState.accentColor;

    shader.vertexShader =
      'varying vec3 vStageWorldPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vStageWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader =
      'uniform float uPulseTime;\nuniform vec3 uPulseColor;\nvarying vec3 vStageWorldPos;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float radialDist = length(vStageWorldPos.xz);
        float ringWave = sin(radialDist * 2.2 - uPulseTime * 1.9);
        float pulseMask = smoothstep(0.92, 1.0, ringWave) * exp(-radialDist * 0.16);
        diffuseColor.rgb += uPulseColor * pulseMask * 0.35;`
      );
  };

  return {
    update: (time: number, accentColorHex?: number) => {
      pulseState.time.value = time;
      if (typeof accentColorHex === 'number') {
        pulseState.accentColor.value.setHex(accentColorHex);
      }
    },
  };
}

/**
 * Creates a translucent volumetric Fresnel energy aura shader material.
 */
export function createFresnelShieldMaterial(colorHex = 0x6366f1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalDir;
      varying vec3 vWorldPos;
      void main() {
        vNormalDir = normalize(normalMatrix * normal);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      varying vec3 vNormalDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormalDir))), 2.6);
        float scan = 0.85 + 0.15 * sin(vWorldPos.y * 12.0 - uTime * 2.4);
        gl_FragColor = vec4(uColor * scan, fresnel * 0.42);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

export interface AmbientDustField {
  mesh: THREE.InstancedMesh;
  update: (elapsed: number) => void;
}

const _dustDummy = new THREE.Object3D();

export function createAmbientParticleField(
  count = 44,
  minRadius = 2.6,
  maxRadius = 6.4,
  maxHeight = 3.8
): AmbientDustField {
  const geo = new THREE.OctahedronGeometry(0.032, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const seeds: Array<{ angle: number; radius: number; yBase: number; speed: number; scale: number }> =
    [];
  const palette = [new THREE.Color(0x818cf8), new THREE.Color(0x38bdf8), new THREE.Color(0x34d399)];

  for (let i = 0; i < count; i++) {
    const t = i / count;
    const angle = t * Math.PI * 2 + (i % 5) * 0.37;
    const radius = minRadius + ((i * 73) % 100) / 100 * (maxRadius - minRadius);
    const yBase = 0.35 + (((i * 41) % 100) / 100) * (maxHeight - 0.35);
    const speed = 0.08 + ((i * 19) % 10) * 0.015;
    const scale = 0.7 + ((i * 29) % 10) * 0.06;
    seeds.push({ angle, radius, yBase, speed, scale });
    mesh.setColorAt(i, palette[i % palette.length]);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  const update = (elapsed: number) => {
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const a = s.angle + elapsed * s.speed;
      _dustDummy.position.set(
        Math.cos(a) * s.radius,
        s.yBase + Math.sin(elapsed * 1.1 + i) * 0.16,
        Math.sin(a) * s.radius
      );
      _dustDummy.rotation.set(elapsed * 0.8 + i, elapsed * 0.5, 0);
      _dustDummy.scale.setScalar(s.scale);
      _dustDummy.updateMatrix();
      mesh.setMatrixAt(i, _dustDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  update(0);
  return { mesh, update };
}

export function scheduleAfterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  registerTimer: (id: number) => void
): void {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  if (!gl || typeof gl.fenceSync !== 'function') {
    registerTimer(window.setTimeout(cb, 80));
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
    if (state === gl.UNSIGNALED) {
      registerTimer(window.setTimeout(poll, 5));
    } else {
      if (sync) gl.deleteSync(sync);
      registerTimer(window.setTimeout(cb, 80));
    }
  };
  registerTimer(window.setTimeout(poll, 5));
}

export function create3DPlaqueSprite(
  title: string,
  subtitle: string,
  accentHex = '#818cf8',
  maxAnisotropy = 4,
  scaleX = 1.65
): { sprite: THREE.Sprite; texture: THREE.CanvasTexture } {
  const width = 512;
  const height = 136;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    // Rounded dark card background
    const r = 20;
    ctx.beginPath();
    ctx.roundRect(8, 8, width - 16, height - 16, r);
    ctx.fillStyle = 'rgba(7, 11, 22, 0.92)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    // Accent dot/bar inside plaque
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.roundRect(28, 30, 10, height - 60, 5);
    ctx.fill();

    const fitText = (str: string, max: number) =>
      str.length > max ? `${str.slice(0, max - 1).trimEnd()}…` : str;

    // Primary label
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 30px Inter, system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitText(title, 21), 54, 48);

    // Secondary label
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 23px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(fitText(subtitle, 27), 54, 92);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  texture.needsUpdate = true;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scaleX, scaleX * (height / width), 1);

  return { sprite, texture };
}

export function disposeSceneObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.Sprite;
    if ('geometry' in mesh && mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        if ('map' in m && m.map instanceof THREE.Texture) m.map.dispose();
        m.dispose();
      });
    } else if (mat) {
      if ('map' in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
      mat.dispose();
    }
  });
}
