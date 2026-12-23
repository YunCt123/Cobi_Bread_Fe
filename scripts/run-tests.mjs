import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import ts from 'typescript';

const srcDir = path.resolve(import.meta.dirname, '../src');

// Register custom synchronous loader for @/* and .ts/.tsx files via Module._load
const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  let target = request;
  if (target.startsWith('@/')) {
    target = path.join(srcDir, target.slice(2));
  } else if (
    (target.startsWith('./') || target.startsWith('../')) &&
    parent &&
    parent.filename
  ) {
    target = path.resolve(path.dirname(parent.filename), target);
  }

  if (path.isAbsolute(target)) {
    const candidates = [
      target,
      `${target}.ts`,
      `${target}.tsx`,
      path.join(target, 'index.ts'),
      path.join(target, 'index.tsx'),
    ];
    for (const c of candidates) {
      if (fs.existsSync(c) && fs.statSync(c).isFile()) {
        return c;
      }
    }
  }
  return origResolveFilename.call(this, request, parent, isMain, options);
};

for (const ext of ['.ts', '.tsx']) {
  Module._extensions[ext] = function (mod, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
      fileName: filename,
    });
    mod._compile(transpiled.outputText, filename);
  };
}

const requireFn = Module.createRequire(import.meta.url);
requireFn(path.join(srcDir, '__tests__', 'customer-ux.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'qr-and-upload.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'b2b-rfq.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'branch-stock-order.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'realtime-and-availability.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'phase2-contracts.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'scroll-lock-and-pagination.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'order-shipping-fee.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'staff-b2b-roles.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'pos-staff-and-b2b-completed.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'vietqr-payments.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'b2b-revenue-and-source.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'branch-dashboard-filter.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'ai-chatbot.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'ui-standards-round2.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'check-ui-standards.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'todo-ui-round.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'accessibility-helpers.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'csv-export.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'portal-global-search.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'dashboard-filter-links.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'manager-staff.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'branch-analytics-mapping.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'near-expiry-discount.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'dashboard-charts.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'cancelled-order-actions.test.ts'));
requireFn(path.join(srcDir, '__tests__', 'payos-payments.test.ts'));
