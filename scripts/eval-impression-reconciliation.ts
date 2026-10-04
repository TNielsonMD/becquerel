import { generateImpressionOnly } from "../lib/impression/service";
import { RECONCILIATION_FIXTURES } from "../tests/impression/fixtures";

async function main() {
  for (const fixture of RECONCILIATION_FIXTURES) {
    const output = await generateImpressionOnly(fixture.report, true);
    const observed = output.reconciliationAlerts.length > 0;
    console.log(`${fixture.id}: expected ${fixture.expectAlert ? "alert" : "none"}; observed ${observed ? "alert" : "none"}`);
    for (const alert of output.reconciliationAlerts) console.log(`  ${alert.message}`);
  }
}

main().catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
