/**
 * Read-only CLI runner for the ArtPrint -> AnjurXKassa dry-run migration report.
 * NEVER connects to or modifies production Firebase.
 *
 * Usage:
 *   npx tsx scripts/dry-run-artprint-migration.ts --input=/path/to/export.json
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  runArtprintMigrationDryRun,
  type LegacyArtprintSnapshot,
} from '../src/lib/saas/migration';

function main() {
  const inputArg = process.argv.find((arg) => arg.startsWith('--input='));
  if (!inputArg) {
    console.error('Usage: npx tsx scripts/dry-run-artprint-migration.ts --input=/path/to/export.json');
    process.exit(1);
  }

  const rawPath = inputArg.slice('--input='.length).trim();
  const resolved = path.resolve(rawPath);
  if (!fs.existsSync(resolved)) {
    console.error(`Snapshot file not found: ${resolved}`);
    process.exit(1);
  }

  const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as LegacyArtprintSnapshot;
  const report = runArtprintMigrationDryRun(parsed, new Date().toISOString());
  console.log(JSON.stringify(report, null, 2));

  if (report.errors.length > 0 || !report.accountingReconciliation.reconciled) {
    process.exit(2);
  }
}

main();
