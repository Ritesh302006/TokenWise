export type HeroScenarioKey = 'support' | 'extraction' | 'code';

export interface ChannelFocusConfig {
  channelIndex: number;
  label: string;
  cameraOffsetAzimuth: number;
  accentHex: number;
  packetSpeedMultiplier: number;
}

export interface TopologyPillarInput {
  id: string;
  name: string;
  currentMonthlyCost: number;
  optimizedMonthlyCost: number;
  optimizedWithCommittedCost: number;
  percentageReduction: number;
}

export interface TopologyPillarSpec {
  id: string;
  name: string;
  xPos: number;
  currentHeight: number;
  optimizedHeight: number;
  committedHeight: number;
  savingsPct: number;
}

export function isSoftwareRendererString(rendererName: string): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
}

export function getScenarioFocusConfig(scenarioId: HeroScenarioKey): ChannelFocusConfig {
  switch (scenarioId) {
    case 'extraction':
      return {
        channelIndex: 2,
        label: '24h Batch API Offload',
        cameraOffsetAzimuth: 0.24,
        accentHex: 0x0ea5e9,
        packetSpeedMultiplier: 1.25,
      };
    case 'code':
      return {
        channelIndex: 1,
        label: 'Prompt Cache & Frontier Match',
        cameraOffsetAzimuth: -0.22,
        accentHex: 0x10b981,
        packetSpeedMultiplier: 1.15,
      };
    case 'support':
    default:
      return {
        channelIndex: 0,
        label: 'Model Calibration & Routing',
        cameraOffsetAzimuth: 0.0,
        accentHex: 0x6366f1,
        packetSpeedMultiplier: 1.0,
      };
  }
}

export function computeWaterfallLayerOffsets(
  activeIndex: number,
  exploded: boolean
): [number, number, number, number] {
  const baseGap = exploded ? 0.52 : 0.14;
  const clampedActive = Math.max(0, Math.min(3, Math.round(activeIndex)));

  const offsets: [number, number, number, number] = [0, 0, 0, 0];
  let cursorY = 0;

  for (let i = 0; i < 4; i++) {
    if (i > 0) {
      const extraActiveLift = i === clampedActive || i - 1 === clampedActive ? 0.24 : 0;
      cursorY += baseGap + extraActiveLift;
    }
    offsets[i] = Number(cursorY.toFixed(4));
  }

  return offsets;
}

export function dampScalar(current: number, target: number, lambda: number, dt: number): number {
  const clampedDt = Math.max(0, Math.min(0.1, dt));
  return current + (target - current) * (1 - Math.exp(-lambda * clampedDt));
}

export function computeQuadraticBezierPoint(
  p0: readonly [number, number, number],
  p1: readonly [number, number, number],
  p2: readonly [number, number, number],
  t: number
): [number, number, number] {
  const u = Math.max(0, Math.min(1, t));
  const inv = 1 - u;
  const x = inv * inv * p0[0] + 2 * inv * u * p1[0] + u * u * p2[0];
  const y = inv * inv * p0[1] + 2 * inv * u * p1[1] + u * u * p2[1];
  const z = inv * inv * p0[2] + 2 * inv * u * p1[2] + u * u * p2[2];
  return [x, y, z];
}

export function computeMouseParallaxOffset(
  normX: number,
  normY: number,
  maxOffset: number
): [number, number] {
  const cx = Math.max(-1, Math.min(1, normX));
  const cy = Math.max(-1, Math.min(1, normY));
  return [Number((cx * maxOffset).toFixed(4)), Number((cy * maxOffset).toFixed(4))];
}

export function computeScrollOrbitAngle(scrollProgress: number, baseAzimuth: number): number {
  const clamped = Math.max(0, Math.min(1, scrollProgress));
  return Number((baseAzimuth + (clamped - 0.5) * 0.48).toFixed(4));
}

export function computeTopologyPillars(
  items: readonly TopologyPillarInput[],
  maxHeight = 2.6,
  minHeight = 0.22
): TopologyPillarSpec[] {
  const sliced = items.slice(0, 6);
  if (sliced.length === 0) return [];

  const peakCost = Math.max(
    1,
    ...sliced.map((item) => Math.max(0, item.currentMonthlyCost, item.optimizedMonthlyCost))
  );
  const spacing = sliced.length <= 3 ? 2.0 : 1.55;
  const totalSpan = (sliced.length - 1) * spacing;

  return sliced.map((item, idx) => {
    const normalize = (cost: number) => {
      const ratio = Math.max(0, cost) / peakCost;
      return Number((minHeight + ratio * (maxHeight - minHeight)).toFixed(4));
    };
    return {
      id: item.id,
      name: item.name,
      xPos: Number((-totalSpan / 2 + idx * spacing).toFixed(4)),
      currentHeight: normalize(item.currentMonthlyCost),
      optimizedHeight: normalize(item.optimizedMonthlyCost),
      committedHeight: normalize(item.optimizedWithCommittedCost),
      savingsPct: Number(Math.max(0, Math.min(100, item.percentageReduction)).toFixed(1)),
    };
  });
}
