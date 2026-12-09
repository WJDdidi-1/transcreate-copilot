import { describeMissingCredentials, loadGrowthConfig } from "../env.js";
import { pollFeedback } from "../feedback-loop/poll.js";
import { processFeedback } from "../feedback-loop/process.js";

export async function main(): Promise<number> {
  const config = loadGrowthConfig();
  const missing = describeMissingCredentials(config);
  console.log(`DRY_RUN=${config.dryRun} AUTO_REPLY=${config.autoReply}`);
  for (const [platform, names] of Object.entries(missing)) {
    if (names.length > 0) {
      console.log(`  ${platform}: missing ${names.join(", ")}`);
    }
  }

  console.log("\nPolling mentions, comments, issues, and discussions...");
  const polled = await pollFeedback({ config });
  console.log(`Fetched ${polled.items.length} item(s).`);
  for (const error of polled.errors) {
    console.log(`  poll error [${error.code}]: ${error.message}`);
  }

  if (polled.items.length === 0) {
    console.log("Nothing new. Check credentials and the poll targets.");
    return 0;
  }

  const result = await processFeedback(polled.items, { config });
  console.log("\nProcessed feedback:");
  for (const entry of result.processed) {
    const flags = [
      entry.sent ? "sent" : entry.dryRun ? "dry-run" : "not sent",
      entry.regressionAdded ? "regression added" : "regression existing",
      entry.fixTaskPath ? `task: ${entry.fixTaskPath}` : "",
      entry.issueUrl ? `issue: ${entry.issueUrl}` : "",
      entry.error ? `error: ${entry.error}` : "",
    ].filter(Boolean);
    console.log(`  [${entry.classification.intent}] ${entry.item.platform}:${entry.item.id} — ${flags.join(", ")}`);
  }
  for (const error of result.errors) {
    console.log(`  error [${error.code}]: ${error.message}`);
  }
  return 0;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
