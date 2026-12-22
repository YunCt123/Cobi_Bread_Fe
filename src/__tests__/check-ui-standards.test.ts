import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const scriptUrl = pathToFileURL(
  path.resolve(process.cwd(), 'scripts/check-ui-standards.mjs')
).href;

const dynamicImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string
) => Promise<unknown>;

test('check-ui-standards catches all forbidden portal patterns and accepts compliant code', async () => {
  const { analyzeFileContent } = (await dynamicImport(scriptUrl)) as {
    analyzeFileContent: (
      relPath: string,
      rawContent: string
    ) => {
      errors: Array<{ rule: string; line: number; message: string }>;
      warnings: Array<{ rule: string; line: number; message: string }>;
      exemptions: Array<{ rule: string; line: number; detail: string }>;
    };
  };

  // 1. Legacy PortalModal / ConfirmDialog / ui/dialog in portal -> ERROR
  const legacyRes = analyzeFileContent(
    'components/admin/NewFeatureView.tsx',
    `import { PortalModal, ConfirmDialog } from '@/components/common';\nimport { Dialog } from '@/components/ui/dialog';\n`
  );
  assert.equal(
    legacyRes.errors.filter((e) => e.rule === 'no-legacy-modal-in-portal').length,
    3
  );

  // 2. Cream bg #FAF8F5 & new hex in a brand-new portal file -> ERROR
  const hexRes = analyzeFileContent(
    'components/manager/NewManagerWidget.tsx',
    `export const Box = () => <div className="bg-[#FAF8F5] text-[#F37021]">Hi</div>;\n`
  );
  assert.ok(hexRes.errors.some((e) => e.rule === 'no-cream-bg-in-portal'));
  assert.ok(hexRes.errors.some((e) => e.rule === 'no-new-hex-in-portal'));

  // 3. Cross-boundary imports -> ERROR (except exempted legacy ProductCard)
  const crossPortalRes = analyzeFileContent(
    'components/admin/NewFeatureView.tsx',
    `import { Header } from '@/components/storefront/Header';\n`
  );
  assert.ok(crossPortalRes.errors.some((e) => e.rule === 'no-cross-boundary-import'));

  const crossStorefrontRes = analyzeFileContent(
    'components/storefront/HeroBanner.tsx',
    `import { PortalShell } from '@/components/layout/PortalShell';\n`
  );
  assert.ok(crossStorefrontRes.errors.some((e) => e.rule === 'no-cross-boundary-import'));

  // 4. Hard-coded status pill outside StatusBadge / status.ts -> ERROR
  const statusRes = analyzeFileContent(
    'components/admin/NewOrdersWidget.tsx',
    `export const Pill = ({ o }: any) => <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200">{o.status}</span>;\n`
  );
  assert.ok(statusRes.errors.some((e) => e.rule === 'no-hardcoded-status-badge'));

  // 5. Boxed 32px action button -> WARN (non-blocking)
  const boxedRes = analyzeFileContent(
    'components/admin/NewTableView.tsx',
    `export const Row = () => <button className="h-8 w-8 rounded-lg border border-stone-200 bg-white">X</button>;\n`
  );
  assert.equal(boxedRes.errors.length, 0);
  assert.ok(boxedRes.warnings.some((w) => w.rule === 'boxed-table-action-button'));

  // 6. Clean compliant portal component -> 0 errors, 0 warnings
  const cleanRes = analyzeFileContent(
    'components/admin/CompliantView.tsx',
    `import { PortalDialog, StatusBadge, ActionButtons, FilterPills, RankBadge } from '@/components/common';\nexport const CompliantView = () => <StatusBadge variant="order" value="DELIVERED" />;\n`
  );
  assert.equal(cleanRes.errors.length, 0);
  assert.equal(cleanRes.warnings.length, 0);
});
