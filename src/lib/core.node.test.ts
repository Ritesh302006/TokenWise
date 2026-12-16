import assert from 'node:assert/strict';
import test from 'node:test';
import { validateAndNormalizeAiExtraction } from './aiExtractionSchema';
import { analyzePortfolio, analyzeWorkload } from './costEngine';

import {
  computeMouseParallaxOffset,
  computeQuadraticBezierPoint,
  computeScrollOrbitAngle,
  computeTopologyPillars,
  computeWaterfallLayerOffsets,
  dampScalar,
  getScenarioFocusConfig,
  isSoftwareRendererString,
} from './threeSceneMath';

test('node:test sanity: portfolio analysis is strictly deterministic and non-overlapping', () => {
  const analysis = analyzeWorkload({
    id: 'node-1',
    name: 'Support Bot',
    provider: 'openai',
    modelId: 'openai-gpt-4.1',
    monthlyRequests: 40_000,
    avgInputTokens: 2_000,
    avgOutputTokens: 500,
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    repeatedPrefixPct: 50,
    batchEligiblePct: 25,
  });

  assert.equal(analysis.currentMonthlyCost, 320);
  assert.ok(analysis.optimizedMonthlyCost > 0);
  assert.ok(analysis.monthlySavings > 0);

  const portfolio = analyzePortfolio([analysis.workload]);
  assert.equal(portfolio.totalCurrentMonthlyCost, 320);
});

test('node:test sanity: AI extraction schema rejects invalid provider', () => {
  assert.throws(() =>
    validateAndNormalizeAiExtraction({
      provider: 'invalid',
      modelId: null,
      monthlyRequests: 100,
      avgInputTokens: 100,
      avgOutputTokens: 100,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      repeatedPrefixPct: 0,
      batchEligiblePct: 0,
    })
  );
});

test('node:test sanity: 3D scene math helpers compute monotonic waterfall layers and bezier endpoints', () => {
  assert.equal(isSoftwareRendererString('Google SwiftShader'), true);
  assert.equal(isSoftwareRendererString('Apple M3 Pro'), false);

  const extractionCfg = getScenarioFocusConfig('extraction');
  assert.equal(extractionCfg.channelIndex, 2);

  const compactOffsets = computeWaterfallLayerOffsets(1, false);
  const explodedOffsets = computeWaterfallLayerOffsets(1, true);
  assert.ok(compactOffsets[1] < compactOffsets[2] && compactOffsets[2] < compactOffsets[3]);
  assert.ok(explodedOffsets[3] > compactOffsets[3]);

  const start = computeQuadraticBezierPoint([0, 0, 0], [1, 2, 0], [2, 0, 0], 0);
  const end = computeQuadraticBezierPoint([0, 0, 0], [1, 2, 0], [2, 0, 0], 1);
  assert.deepEqual(start, [0, 0, 0]);
  assert.deepEqual(end, [2, 0, 0]);

  const damped = dampScalar(0, 10, 8, 0.05);
  assert.ok(damped > 0 && damped < 10);
});

test('node:test sanity: 3D parallax, scroll orbit, and topology pillar specs remain bounded and symmetric', () => {
  const [px, py] = computeMouseParallaxOffset(2.5, -2.5, 0.4);
  assert.equal(px, 0.4);
  assert.equal(py, -0.4);

  const orbitMid = computeScrollOrbitAngle(0.5, 0.8);
  assert.equal(orbitMid, 0.8);
  const orbitEnd = computeScrollOrbitAngle(1.0, 0.8);
  assert.ok(orbitEnd > orbitMid);

  const pillars = computeTopologyPillars([
    {
      id: 'w1',
      name: 'Support',
      currentMonthlyCost: 1000,
      optimizedMonthlyCost: 200,
      optimizedWithCommittedCost: 160,
      percentageReduction: 80,
    },
    {
      id: 'w2',
      name: 'Extract',
      currentMonthlyCost: 500,
      optimizedMonthlyCost: 50,
      optimizedWithCommittedCost: 40,
      percentageReduction: 90,
    },
  ]);

  assert.equal(pillars.length, 2);
  assert.equal(pillars[0].xPos, -pillars[1].xPos);
  assert.equal(pillars[0].currentHeight, 2.6);
  assert.ok(pillars[0].optimizedHeight < pillars[0].currentHeight);
  assert.ok(pillars[1].committedHeight <= pillars[1].optimizedHeight);
});
