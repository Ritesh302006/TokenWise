import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { analyzePortfolio } from './src/lib/costEngine.ts';
import { extractWorkloadLocally } from './src/lib/localExtractor.ts';
import { buildFormattedReportSummary } from './src/server/emailService.ts';
import { createIpRateLimiter, escapeHtml } from './src/server/security.ts';
import {
  getPublicReportById,
  saveLeadRecord,
  savePriceAlertSubscription,
  savePublicReport,
} from './src/server/storage.ts';
import { LeadCaptureSchema, WorkloadInputSchema } from './src/types/tokenwise.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ExtractRequestSchema = z.object({
  description: z
    .string()
    .trim()
    .min(10, 'Please enter at least 10 characters describing your AI workload.')
    .max(1500, 'Description must be 1,500 characters or fewer.'),
});

const CreateReportRequestSchema = z.object({
  workloads: z.array(WorkloadInputSchema).min(1).max(25),
});

const LeadSubmitRequestSchema = z.object({
  reportId: z.string().nullable().optional(),
  workloads: z.array(WorkloadInputSchema).min(1).max(25).optional(),
  lead: LeadCaptureSchema,
  honeypot: z.string().max(0).optional(),
});

const PriceAlertRequestSchema = z.object({
  reportId: z.string().nullable().optional(),
  email: z.string().email('Please enter a valid email address.').max(160),
  watchedModels: z.array(z.string().max(80)).max(20).default([]),
  honeypot: z.string().max(0).optional(),
});

function getBaseUrl(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') {
    return configured.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  const extractLimiter = createIpRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    keyPrefix: 'extract',
  });

  const writeLimiter = createIpRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    keyPrefix: 'api-write',
  });

  // Self-contained health status (zero external platform dependencies)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: 'self_contained_local',
      integrations: {
        extractor: 'local_deterministic',
        database: 'local_sqlite',
        reportExport: 'built_in_download_and_share',
      },
    });
  });

  // Deterministic local natural-language workload extraction (zero external APIs)
  app.post('/api/extract', extractLimiter, (req, res) => {
    const parsed = ExtractRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid workload description.',
      });
    }

    try {
      const result = extractWorkloadLocally(parsed.data.description);
      return res.json(result);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to parse workload description.',
        fallbackSuggested: true,
      });
    }
  });

  // Save anonymized public report in local SQLite
  app.post('/api/reports', writeLimiter, async (req, res) => {
    const parsed = CreateReportRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid workloads payload.',
      });
    }

    try {
      const analysis = analyzePortfolio(parsed.data.workloads);
      const saved = await savePublicReport(analysis);
      const baseUrl = getBaseUrl(req);
      return res.status(201).json({
        id: saved.report.id,
        shareUrl: `${baseUrl}/report/${saved.report.id}`,
        report: saved.report,
        storageBackend: saved.storageBackend,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save report.',
      });
    }
  });

  // Fetch public anonymized report (NEVER includes email, company, or PII)
  app.get('/api/reports/:id', async (req, res) => {
    try {
      const { report, storageBackend } = await getPublicReportById(req.params.id);
      if (!report) {
        return res.status(404).json({ error: 'Report not found.' });
      }
      return res.json({ report, storageBackend });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load report.',
      });
    }
  });

  // Save lead locally + generate anonymized report + downloadable formatted summary
  app.post('/api/leads', writeLimiter, async (req, res) => {
    const parsed = LeadSubmitRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid lead form submission.',
      });
    }

    try {
      let reportId = parsed.data.reportId || null;
      let analysis = null;

      if (reportId) {
        const existing = await getPublicReportById(reportId);
        if (existing.report) {
          analysis = existing.report.analysis;
        }
      }

      if (!analysis && parsed.data.workloads && parsed.data.workloads.length > 0) {
        analysis = analyzePortfolio(parsed.data.workloads);
        const saved = await savePublicReport(analysis);
        reportId = saved.report.id;
      }

      if (!analysis || !reportId) {
        return res.status(400).json({
          error: 'A valid report or workload list is required to save a report.',
        });
      }

      const watchedModels = Array.from(
        new Set(analysis.workloads.map((w) => w.currentModel.id))
      );

      const leadSaved = await saveLeadRecord({
        reportId,
        lead: parsed.data.lead,
        watchedModels,
      });

      const baseUrl = getBaseUrl(req);
      const shareUrl = `${baseUrl}/report/${reportId}`;
      const summaryText = buildFormattedReportSummary({
        companyName: parsed.data.lead.companyName || undefined,
        reportUrl: shareUrl,
        analysis,
      });

      return res.status(201).json({
        ok: true,
        reportId,
        shareUrl,
        leadId: leadSaved.leadId,
        storageBackend: leadSaved.storageBackend,
        summaryText,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save report details.',
      });
    }
  });

  // Price drop alert subscription saved locally in SQLite
  app.post('/api/alerts', writeLimiter, async (req, res) => {
    const parsed = PriceAlertRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid email or subscription details.',
      });
    }

    try {
      const saved = await savePriceAlertSubscription({
        reportId: parsed.data.reportId || null,
        email: parsed.data.email,
        watchedModels: parsed.data.watchedModels,
      });
      return res.status(201).json({
        ok: true,
        subscriptionId: saved.subscriptionId,
        storageBackend: saved.storageBackend,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to subscribe to price alerts.',
      });
    }
  });

  // Dynamic Open Graph SVG card for shared report links
  app.get('/api/og/:id.svg', async (req, res) => {
    try {
      const { report } = await getPublicReportById(req.params.id);
      const monthly = report ? report.analysis.totalMonthlySavings : 0;
      const annual = report ? report.analysis.totalAnnualSavings : 0;
      const pct = report ? report.analysis.totalPercentageReduction : 0;
      const count = report ? report.analysis.workloads.length : 0;

      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#091021"/>
      <stop offset="100%" stop-color="#132245"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="64" y="64" width="1072" height="502" rx="20" fill="#0f1a33" stroke="#263c6b" stroke-width="2"/>
  <text x="112" y="138" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="30" font-weight="700" fill="#93c5fd">TokenWise</text>
  <text x="112" y="218" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="44" font-weight="700" fill="#ffffff">AI API Cost Optimization Report</text>
  <text x="112" y="274" font-family="DM Sans, Arial, sans-serif" font-size="24" fill="#cbd5e1">${count} production ${count === 1 ? 'workload' : 'workloads'} analyzed across verified provider pricing</text>
  <rect x="112" y="330" width="460" height="170" rx="14" fill="#17254a" stroke="#3b82f6" stroke-width="1.5"/>
  <text x="142" y="378" font-family="DM Sans, Arial, sans-serif" font-size="20" fill="#93c5fd">Monthly Savings Potential</text>
  <text x="142" y="452" font-family="JetBrains Mono, monospace" font-size="56" font-weight="700" fill="#ffffff">$${monthly.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}/mo</text>
  <rect x="608" y="330" width="476" height="170" rx="14" fill="#111d3a" stroke="#334155" stroke-width="1.5"/>
  <text x="638" y="378" font-family="DM Sans, Arial, sans-serif" font-size="20" fill="#94a3b8">Annualized Reduction (${pct.toFixed(0)}%)</text>
  <text x="638" y="452" font-family="JetBrains Mono, monospace" font-size="52" font-weight="700" fill="#60a5fa">$${annual.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}/yr</text>
</svg>`;

      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.send(svg);
    } catch {
      return res.status(500).send('Unable to render OG image');
    }
  });

  // SEO robots.txt & sitemap.xml
  app.get('/robots.txt', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = getBaseUrl(req);
    const urls = ['/', '/calculator', '/docs', '/privacy', '/terms'];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeHtml(baseUrl + u)}</loc>\n    <changefreq>weekly</changefreq>\n  </url>`
      )
      .join('\n')}\n</urlset>`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.send(xml);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get('/report/:id', async (req, res, next) => {
      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await injectDynamicReportMeta(req, html);
        const transformed = await vite.transformIndexHtml(req.originalUrl, html);
        return res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        return next(e);
      }
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await injectDynamicReportMeta(req, html);
        const transformed = await vite.transformIndexHtml(url, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', async (req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      let html = fs.readFileSync(indexPath, 'utf-8');
      html = await injectDynamicReportMeta(req, html);
      res.status(200).set({ 'Content-Type': 'text/html' }).send(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TokenWise server running on http://0.0.0.0:${PORT}`);
  });
}

async function injectDynamicReportMeta(req: express.Request, html: string): Promise<string> {
  const match = req.originalUrl.match(/^\/report\/([a-zA-Z0-9_-]{4,32})(?:\?.*)?$/);
  if (!match) {
    return html;
  }
  try {
    const { report } = await getPublicReportById(match[1]);
    if (!report) {
      return html;
    }
    const baseUrl = getBaseUrl(req);
    const monthly = report.analysis.totalMonthlySavings.toFixed(0);
    const pct = report.analysis.totalPercentageReduction.toFixed(0);
    const title = `Save $${monthly}/mo (${pct}% off) — TokenWise AI Cost Report`;
    const desc = `Anonymized LLM cost analysis across ${report.analysis.workloads.length} workload(s), saving $${report.analysis.totalAnnualSavings.toFixed(0)}/year.`;
    const ogImg = `${baseUrl}/api/og/${report.id}.svg`;
    const canonical = `${baseUrl}/report/${report.id}`;

    return html
      .replace(/<title>.*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
      .replace(
        /<meta name="description" content=".*?" \/>/,
        `<meta name="description" content="${escapeHtml(desc)}" />`
      )
      .replace(
        /<link rel="canonical" href=".*?" \/>/,
        `<link rel="canonical" href="${escapeHtml(canonical)}" />`
      )
      .replace(
        /<meta property="og:title" content=".*?" \/>/,
        `<meta property="og:title" content="${escapeHtml(title)}" />`
      )
      .replace(
        /<meta property="og:description" content=".*?" \/>/,
        `<meta property="og:description" content="${escapeHtml(desc)}" />`
      )
      .replace(
        /<meta name="twitter:title" content=".*?" \/>/,
        `<meta name="twitter:title" content="${escapeHtml(title)}" />`
      )
      .replace(
        /<meta name="twitter:description" content=".*?" \/>/,
        `<meta name="twitter:description" content="${escapeHtml(desc)}" />`
      )
      .replace(
        '</head>',
        `  <meta property="og:image" content="${escapeHtml(ogImg)}" />\n    <meta name="twitter:image" content="${escapeHtml(ogImg)}" />\n  </head>`
      );
  } catch {
    return html;
  }
}

startServer().catch((err) => {
  console.error('Failed to start TokenWise server:', err);
  process.exit(1);
});
