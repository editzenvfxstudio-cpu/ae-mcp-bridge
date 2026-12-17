import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerInspectionTools } from "./tools/inspection.js";
import { registerCreationTools } from "./tools/creation.js";
import { registerAnimationTools } from "./tools/animation.js";
import { registerEffectTools } from "./tools/effects.js";
import { registerRenderTools } from "./tools/render.js";
import { registerEscapeHatchTool } from "./tools/escapeHatch.js";

async function main() {
  const server = new McpServer({
    name: "ae-mcp-bridge",
    version: "1.0.0"
  });

  registerInspectionTools(server);
  registerCreationTools(server);
  registerAnimationTools(server);
  registerEffectTools(server);
  registerRenderTools(server);
  registerEscapeHatchTool(server);

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal error in ae-mcp-bridge MCP server:", err);
  process.exit(1);
});
