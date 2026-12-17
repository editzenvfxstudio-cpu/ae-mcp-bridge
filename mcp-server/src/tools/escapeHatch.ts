import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { executeInAE, formatToolResult } from "../bridge.js";

export function registerEscapeHatchTool(server: McpServer) {
  server.tool(
    "execute_custom_extendscript",
    "Execute raw Adobe ExtendScript (strict ES3) directly inside After Effects, wrapped safely in an Undo Group and try/catch with JSON serialization. " +
      "CRITICAL ES3 RULES: Use 'var' (NO const/let), NO arrow functions (=>), NO template literals (`), NO Array.map/forEach/filter. " +
      "Remember After Effects collections (app.project.items, comp.layers, prop.numKeys) are 1-INDEXED, not 0-indexed. Use 'return ...;' to send data back.",
    {
      code: z.string().describe("ES3 ExtendScript function body to execute. Use 'return value;' to return JSON-serializable data."),
      undoLabel: z.string().optional().describe("Custom label for the After Effects Undo Group (Cmd+Z).")
    },
    async (args) => {
      const res = await executeInAE({
        rawScript: args.code,
        undoLabel: args.undoLabel
      });
      return formatToolResult(res);
    }
  );
}
