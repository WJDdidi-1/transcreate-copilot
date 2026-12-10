#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createTranscreateServer } from "./server.js";

async function main(): Promise<void> {
  const server = createTranscreateServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stdout is the MCP protocol channel. Logs must go to stderr.
  process.stderr.write("transcreate-mcp ready on stdio\n");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.stderr.write(`transcreate-mcp failed: ${message}\n`);
  process.exitCode = 1;
});
