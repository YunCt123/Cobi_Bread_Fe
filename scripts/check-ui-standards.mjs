#!/usr/bin/env node
/**
 * Automated UI & Architecture Standards Guard (`npm run check:ui`)
 * Pure Node.js — zero extra dependencies.
 *
 * Enforces locked Cobi Bread FE standards (2026-12-21):
 * 1. `no-legacy-modal-in-portal` (ERROR): forbids PortalModal / ConfirmDialog / ui/dialog in portal files.
 * 2. `no-cream-bg-in-portal` (ERROR): forbids legacy `#FAF8F5` cream background in portal files.
 * 3. `no-cross-boundary-import` (ERROR): forbids portal <-> storefront cross-imports outside 7 legacy ProductCard exemptions.
 * 4. `no-new-hex-in-portal` (ERROR): ratchet baseline — forbids NEW hard-coded hex colors in portal files
 *    (chart SVG palette files exempted with reason; legacy counts capped per file).
 * 5. `no-hardcoded-status-badge` (ERROR): catches inline rounded-full spans with static color classes rendering `.status`
 *    directly instead of `StatusBadge` / `status.ts`.
 *    Limitation: static regex heuristic on single/nearby JSX lines; custom multiline badge components still need code review.
 * 6. `boxed-table-action-button` (WARN): warns when raw inline boxed 32px action buttons appear outside `ActionButtons.tsx`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_SRC_DIR = path.resolve(__dirname, '../src');

/**
 * Chart files require raw hex color strings for Recharts SVG `fill`/`stroke` props.
 */
export const CHART_HEX_EXEMPT_FILES = new Set([
  'components/admin/AdminDashboardCharts.tsx',
  'components/admin/DashboardChartPrimitives.tsx',
  'components/manager/ManagerDashboardCharts.tsx',
]);

/**
 * Legacy portal files still importing `formatVND` / `getStorageBadge` from Storefront `ProductCard`.
 * Cleanup plan: migrate each file to `@/utils/format` + `@/components/common/StatusBadge` when next edited.
 */
export const LEGACY_PRODUCT_CARD_EXEMPT_FILES = new Set([
  'components/admin/AdminBranchesView.tsx',
  'components/admin/AdminDashboardView.tsx',
  'components/admin/AdminProductsView.tsx',
  'components/admin/InventoryFefoBoard.tsx',
  'components/admin/OrdersManagementBoard.tsx',
  'components/manager/ManagerDashboardView.tsx',
  'components/manager/ManagerReportsView.tsx',
]);

/**
 * Ratchet baseline of existing legacy hex occurrences in portal files (captured 2026-12-21 after commit b6d5f9d).
 * Rule: existing count must NEVER increase, and any NEW portal file must have 0 hard-coded hex colors.
 * Cleanup plan: replace with globals.css tokens / Tailwind semantic colors incrementally when touching each file.
 */
export const LEGACY_PORTAL_HEX_BASELINE = {
  'components/admin/AdminB2bRfqView.tsx': 26,
  'components/admin/AdminBranchesView.tsx': 27,
  'components/admin/AdminCategoriesView.tsx': 12,
  'components/admin/AdminDashboardView.tsx': 62,
  'components/admin/AdminProductsView.tsx': 44,
  'components/admin/AdminUsersView.tsx': 17,
  'components/admin/BranchPaymentConfigModal.tsx': 15,
  'components/admin/ConfirmManualPaymentModal.tsx': 10,
  'components/admin/InventoryFefoBoard.tsx': 17,
  'components/admin/OrdersManagementBoard.tsx': 39,
  'components/admin/PaymentsManagementBoard.tsx': 10,
  'components/admin/ProductQrScanner.tsx': 13,
  'components/layout/PortalShell.tsx': 34,
  'components/manager/ManagerDashboardView.tsx': 36,
  'components/manager/ManagerReportsView.tsx': 17,
  'components/manager/ManagerStaffView.tsx': 3,
  'components/staff/StaffPosView.tsx': 48,
  'components/staff/StaffSalesReportView.tsx': 29,
  'components/staff/StockReportsBoard.tsx': 19,
};

const PORTAL_PATH_RE =
  /^(components\/(admin|manager|staff)\/|components\/layout\/PortalShell\.tsx$|app\/\(portal\)\/)/;
const B2B_PORTAL_PATH_RE = /^components\/storefront\/B2b(SubNav|RequestsView|CatalogView|RfqForm)\.tsx$/;
const STOREFRONT_PATH_RE =
  /^(components\/(storefront|account)\/|components\/layout\/(Header|Footer|MobileDrawer|AccountShell)\.tsx$|app\/\(storefront\)\/)/;

function walkSourceFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      walkSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function getLineNumber(content, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function stripLineAndBlockComments(content) {
  // Preserve newlines so line numbers stay accurate when scanning code tokens
  return content
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, (m, prefix) => prefix + ' '.repeat(m.length - prefix.length));
}

export function analyzeFileContent(relPath, rawContent) {
  const errors = [];
  const warnings = [];
  const exemptions = [];

  const isPortal = PORTAL_PATH_RE.test(relPath);
  const isB2bPortal = B2B_PORTAL_PATH_RE.test(relPath);
  const isStorefront = STOREFRONT_PATH_RE.test(relPath);
  const code = stripLineAndBlockComments(rawContent);

  // 1. Legacy modals forbidden in portal & B2B portal
  if (isPortal || isB2bPortal) {
    const legacyPatterns = [
      { re: /\bPortalModal\b/g, name: 'PortalModal' },
      { re: /\bConfirmDialog\b/g, name: 'ConfirmDialog' },
      { re: /from\s+['"]@\/components\/ui\/dialog['"]/g, name: '@/components/ui/dialog' },
    ];
    for (const { re, name } of legacyPatterns) {
      for (const match of code.matchAll(re)) {
        errors.push({
          rule: 'no-legacy-modal-in-portal',
          file: relPath,
          line: getLineNumber(code, match.index ?? 0),
          message: `Legacy "${name}" is forbidden in portal. Use PortalDialog / PortalAlertDialog / PortalSheet.`,
        });
      }
    }
  }

  // 2. Legacy cream background forbidden in portal
  if (isPortal) {
    for (const match of code.matchAll(/#FAF8F5/gi)) {
      errors.push({
        rule: 'no-cream-bg-in-portal',
        file: relPath,
        line: getLineNumber(code, match.index ?? 0),
        message: 'Legacy cream hex #FAF8F5 is forbidden in portal.',
      });
    }
  }

  // 3. Cross-boundary imports (portal <-> storefront)
  if (isPortal) {
    for (const match of code.matchAll(/from\s+['"]([^'"]*(?:components\/(?:storefront|account)|storefront\/)[^'"]*)['"]/g)) {
      const target = match[1];
      const line = getLineNumber(code, match.index ?? 0);
      if (
        LEGACY_PRODUCT_CARD_EXEMPT_FILES.has(relPath) &&
        target === '@/components/storefront/ProductCard'
      ) {
        exemptions.push({
          rule: 'no-cross-boundary-import',
          file: relPath,
          line,
          detail: 'Legacy ProductCard helper import (formatVND/getStorageBadge)',
        });
      } else {
        errors.push({
          rule: 'no-cross-boundary-import',
          file: relPath,
          line,
          message: `Portal file must not import from storefront/account ("${target}"). Move shared code to components/common or utils.`,
        });
      }
    }
  }

  if (isStorefront) {
    for (const match of code.matchAll(/from\s+['"]([^'"]*(?:components\/(?:admin|manager|staff)\/|PortalShell)[^'"]*)['"]/g)) {
      const target = match[1];
      errors.push({
        rule: 'no-cross-boundary-import',
        file: relPath,
        line: getLineNumber(code, match.index ?? 0),
        message: `Storefront/Account file must not import from portal ("${target}").`,
      });
    }
  }

  // 4. Hard-coded hex colors ratchet in portal
  if (isPortal) {
    const hexMatches = [...code.matchAll(/#[0-9a-fA-F]{3,8}\b/g)];
    if (CHART_HEX_EXEMPT_FILES.has(relPath)) {
      if (hexMatches.length > 0) {
        exemptions.push({
          rule: 'no-new-hex-in-portal',
          file: relPath,
          line: 1,
          detail: `Chart SVG palette exemption (${hexMatches.length} hex literals)`,
        });
      }
    } else {
      const allowed = Object.prototype.hasOwnProperty.call(LEGACY_PORTAL_HEX_BASELINE, relPath)
        ? LEGACY_PORTAL_HEX_BASELINE[relPath]
        : 0;
      if (hexMatches.length > allowed) {
        const excessMatches = hexMatches.slice(allowed, allowed + 5);
        const sampleLines = excessMatches
          .map((m) => `L${getLineNumber(code, m.index ?? 0)}(${m[0]})`)
          .join(', ');
        errors.push({
          rule: 'no-new-hex-in-portal',
          file: relPath,
          line: getLineNumber(code, excessMatches[0]?.index ?? 0),
          message:
            allowed === 0
              ? `Found ${hexMatches.length} hard-coded hex color(s) in new/clean portal file (${sampleLines}). Use globals.css tokens or Tailwind semantic colors.`
              : `Hard-coded hex count increased from legacy baseline ${allowed} to ${hexMatches.length} (${sampleLines}). Do not add new hex literals in portal.`,
        });
      } else if (hexMatches.length > 0) {
        exemptions.push({
          rule: 'no-new-hex-in-portal',
          file: relPath,
          line: 1,
          detail: `Legacy hex baseline (${hexMatches.length}/${allowed})`,
        });
      }
    }
  }

  // 5. Hard-coded status pill badge outside StatusBadge / status.ts (heuristic)
  if (isPortal || isB2bPortal) {
    const hardcodedStatusPillRe =
      /<span[^>]*className="[^"]*rounded-full[^"]*bg-(?:sky|blue|indigo|purple|emerald|amber|red|rose|stone)-(?:50|100)[^"]*"[^>]*>[\s\S]{0,160}?\.(?:status\b|statuses\[)/g;
    for (const match of code.matchAll(hardcodedStatusPillRe)) {
      const snippet = match[0];
      if (
        snippet.includes('STATUS_STYLES') ||
        snippet.includes('BADGE_STYLES') ||
        snippet.includes('StatusBadge')
      ) {
        continue;
      }
      errors.push({
        rule: 'no-hardcoded-status-badge',
        file: relPath,
        line: getLineNumber(code, match.index ?? 0),
        message:
          'Hard-coded status pill colors detected. Use <StatusBadge /> with src/constants/status.ts or b2bRfq.ts.',
      });
    }
  }

  // 6. Boxed table action buttons (warning only to avoid false positives)
  if (isPortal) {
    const boxedIconBtnRe =
      /<button[^>]*className=["'`][^"'`]*\bh-8\b[^"'`]*\bw-8\b[^"'`]*\bborder-(?:stone|red|emerald|amber|orange)-\d+[^"'`]*["'`]/g;
    for (const match of code.matchAll(boxedIconBtnRe)) {
      warnings.push({
        rule: 'boxed-table-action-button',
        file: relPath,
        line: getLineNumber(code, match.index ?? 0),
        message:
          'Possible boxed 32px action button found. Prefer ghost <IconActionButton /> or <ActionButtons /> for table row actions.',
      });
    }
  }

  return { errors, warnings, exemptions };
}

export function runUiStandardsCheck(srcDir = DEFAULT_SRC_DIR) {
  const files = walkSourceFiles(srcDir);
  const errors = [];
  const warnings = [];
  const exemptions = [];

  for (const absFile of files) {
    const relPath = path.relative(srcDir, absFile).replace(/\\/g, '/');
    const content = fs.readFileSync(absFile, 'utf8');
    const result = analyzeFileContent(relPath, content);
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    exemptions.push(...result.exemptions);
  }

  return {
    scannedFiles: files.length,
    errors,
    warnings,
    exemptions,
  };
}

function summarizeByRule(items) {
  const counts = {};
  for (const item of items) {
    counts[item.rule] = (counts[item.rule] || 0) + 1;
  }
  return counts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const report = runUiStandardsCheck();
  const errorCounts = summarizeByRule(report.errors);
  const warningCounts = summarizeByRule(report.warnings);
  const exemptionCounts = summarizeByRule(report.exemptions);

  console.log(`\n[check:ui] Scanned ${report.scannedFiles} TS/TSX files in src/`);

  if (report.exemptions.length > 0) {
    console.log('\n[check:ui] Active legacy/chart exemptions:');
    for (const [rule, count] of Object.entries(exemptionCounts)) {
      console.log(`  - ${rule}: ${count} file(s)`);
    }
  }

  if (report.warnings.length > 0) {
    console.log(`\n[check:ui] Warnings (${report.warnings.length}):`);
    for (const w of report.warnings) {
      console.log(`  WARN [${w.rule}] ${w.file}:${w.line} — ${w.message}`);
    }
  }

  if (report.errors.length > 0) {
    console.error(`\n[check:ui] Errors (${report.errors.length}):`);
    for (const e of report.errors) {
      console.error(`  ERR  [${e.rule}] ${e.file}:${e.line} — ${e.message}`);
    }
    console.error('\n[check:ui] Summary by rule:', errorCounts);
    process.exit(1);
  }

  console.log(
    `\n[check:ui] PASS — 0 errors, ${report.warnings.length} warning(s), ${report.exemptions.length} tracked exemption(s).`
  );
  if (Object.keys(warningCounts).length > 0) {
    console.log('[check:ui] Warnings by rule:', warningCounts);
  }
}
