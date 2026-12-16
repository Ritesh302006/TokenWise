import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { LeadCaptureInput, PortfolioAnalysis, SavedReportPublic } from '../types/tokenwise.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'tokenwise.db');

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    create table if not exists reports (
      id text primary key,
      created_at text not null,
      total_current_monthly_usd real not null,
      total_optimized_monthly_usd real not null,
      total_monthly_savings_usd real not null,
      total_annual_savings_usd real not null,
      total_percentage_reduction real not null,
      business_recommendation text not null,
      analysis_json text not null
    );

    create table if not exists workloads (
      id text primary key,
      report_id text not null references reports(id) on delete cascade,
      workload_name text not null,
      provider text not null,
      model_id text not null,
      recommended_model_id text not null,
      monthly_requests integer not null,
      avg_input_tokens integer not null,
      avg_output_tokens integer not null,
      task_type text not null,
      quality_requirement text not null,
      repeated_prefix_pct real not null default 0,
      batch_eligible_pct real not null default 0,
      current_monthly_cost_usd real not null,
      optimized_monthly_cost_usd real not null,
      created_at text not null
    );

    create table if not exists leads (
      id text primary key,
      report_id text references reports(id) on delete set null,
      email text not null,
      company_name text,
      job_role text,
      monthly_spend_band text,
      created_at text not null
    );

    create table if not exists price_alert_subscriptions (
      id text primary key,
      report_id text references reports(id) on delete set null,
      email text not null,
      watched_models_json text not null,
      active integer not null default 1,
      created_at text not null
    );
  `);
  dbInstance = db;
  return db;
}

export function generateReportId(): string {
  return crypto.randomBytes(5).toString('hex');
}

export async function savePublicReport(analysis: PortfolioAnalysis): Promise<{
  report: SavedReportPublic;
  storageBackend: 'local_sqlite';
}> {
  const db = getDb();
  const reportId = generateReportId();
  const createdAt = new Date().toISOString();
  const report: SavedReportPublic = {
    id: reportId,
    createdAt,
    analysis,
  };

  const insertReport = db.prepare(`
    insert into reports (
      id, created_at, total_current_monthly_usd, total_optimized_monthly_usd,
      total_monthly_savings_usd, total_annual_savings_usd, total_percentage_reduction,
      business_recommendation, analysis_json
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertReport.run(
    report.id,
    report.createdAt,
    Number(analysis.totalCurrentMonthlyCost.toFixed(2)),
    Number(analysis.totalOptimizedMonthlyCost.toFixed(2)),
    Number(analysis.totalMonthlySavings.toFixed(2)),
    Number(analysis.totalAnnualSavings.toFixed(2)),
    Number(analysis.totalPercentageReduction.toFixed(2)),
    analysis.businessRecommendation,
    JSON.stringify(analysis)
  );

  const insertWorkload = db.prepare(`
    insert into workloads (
      id, report_id, workload_name, provider, model_id, recommended_model_id,
      monthly_requests, avg_input_tokens, avg_output_tokens, task_type,
      quality_requirement, repeated_prefix_pct, batch_eligible_pct,
      current_monthly_cost_usd, optimized_monthly_cost_usd, created_at
    ) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of analysis.workloads) {
    insertWorkload.run(
      crypto.randomUUID(),
      report.id,
      item.workload.name,
      item.workload.provider,
      item.workload.modelId,
      item.recommendedModel.id,
      Math.round(item.workload.monthlyRequests),
      Math.round(item.workload.avgInputTokens),
      Math.round(item.workload.avgOutputTokens),
      item.workload.taskType,
      item.workload.qualityRequirement,
      Number(item.workload.repeatedPrefixPct.toFixed(2)),
      Number(item.workload.batchEligiblePct.toFixed(2)),
      Number(item.currentMonthlyCost.toFixed(2)),
      Number(item.optimizedMonthlyCost.toFixed(2)),
      createdAt
    );
  }

  return { report, storageBackend: 'local_sqlite' };
}

export async function getPublicReportById(reportId: string): Promise<{
  report: SavedReportPublic | null;
  storageBackend: 'local_sqlite';
}> {
  if (!/^[a-zA-Z0-9_-]{4,32}$/.test(reportId)) {
    return { report: null, storageBackend: 'local_sqlite' };
  }

  const db = getDb();
  const row = db
    .prepare('select id, created_at, analysis_json from reports where id = ?')
    .get(reportId) as { id: string; created_at: string; analysis_json: string } | undefined;

  if (!row) {
    return { report: null, storageBackend: 'local_sqlite' };
  }

  return {
    report: {
      id: row.id,
      createdAt: row.created_at,
      analysis: JSON.parse(row.analysis_json) as PortfolioAnalysis,
    },
    storageBackend: 'local_sqlite',
  };
}

export async function saveLeadRecord(params: {
  reportId: string | null;
  lead: LeadCaptureInput;
  watchedModels?: string[];
}): Promise<{ leadId: string; storageBackend: 'local_sqlite' }> {
  const db = getDb();
  const leadId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    insert into leads (id, report_id, email, company_name, job_role, monthly_spend_band, created_at)
    values (?, ?, ?, ?, ?, ?, ?)
  `).run(
    leadId,
    params.reportId,
    params.lead.email.trim().toLowerCase(),
    params.lead.companyName?.trim() || null,
    params.lead.jobRole?.trim() || null,
    params.lead.monthlySpendBand || null,
    createdAt
  );

  if (params.lead.subscribePriceAlerts) {
    db.prepare(`
      insert into price_alert_subscriptions (id, report_id, email, watched_models_json, active, created_at)
      values (?, ?, ?, ?, 1, ?)
    `).run(
      crypto.randomUUID(),
      params.reportId,
      params.lead.email.trim().toLowerCase(),
      JSON.stringify(params.watchedModels ?? []),
      createdAt
    );
  }

  return { leadId, storageBackend: 'local_sqlite' };
}

export async function savePriceAlertSubscription(params: {
  reportId: string | null;
  email: string;
  watchedModels: string[];
}): Promise<{ subscriptionId: string; storageBackend: 'local_sqlite' }> {
  const db = getDb();
  const subscriptionId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  db.prepare(`
    insert into price_alert_subscriptions (id, report_id, email, watched_models_json, active, created_at)
    values (?, ?, ?, ?, 1, ?)
  `).run(
    subscriptionId,
    params.reportId,
    params.email.trim().toLowerCase(),
    JSON.stringify(params.watchedModels),
    createdAt
  );

  return { subscriptionId, storageBackend: 'local_sqlite' };
}
