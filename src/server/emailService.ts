import type { PortfolioAnalysis } from '../types/tokenwise.ts';

export function buildFormattedReportSummary(params: {
  companyName?: string;
  reportUrl: string;
  analysis: PortfolioAnalysis;
}): string {
  const header = params.companyName
    ? `TokenWise Cost Optimization Report for ${params.companyName}`
    : 'TokenWise Cost Optimization Report';

  const lines = [
    header,
    '='.repeat(header.length),
    `Generated: ${params.analysis.calculatedAt}`,
    `Shareable Public Report: ${params.reportUrl}`,
    '',
    `Current Monthly Spend:   $${params.analysis.totalCurrentMonthlyCost.toFixed(2)}/mo`,
    `Optimized Monthly Spend: $${params.analysis.totalOptimizedMonthlyCost.toFixed(2)}/mo`,
    `Monthly Savings:         $${params.analysis.totalMonthlySavings.toFixed(2)}/mo (${params.analysis.totalPercentageReduction.toFixed(1)}%)`,
    `Annual Savings:          $${params.analysis.totalAnnualSavings.toFixed(2)}/yr`,
    '',
    'Workload Recommendations:',
  ];

  for (const item of params.analysis.workloads) {
    lines.push(
      `- ${item.workload.name}: ${item.currentModel.providerName} ${item.currentModel.name} ($${item.currentMonthlyCost.toFixed(2)}/mo) -> ${item.recommendedModel.providerName} ${item.recommendedModel.name} ($${item.optimizedMonthlyCost.toFixed(2)}/mo) | Save $${item.monthlySavings.toFixed(2)}/mo`
    );
  }

  return lines.join('\n');
}
