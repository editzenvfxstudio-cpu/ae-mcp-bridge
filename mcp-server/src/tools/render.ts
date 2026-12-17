import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { executeInAE, formatToolResult } from "../bridge.js";

export function registerRenderTools(server: McpServer) {
  server.tool(
    "capture_comp_frame",
    "Render a single PNG frame of a composition at a specified timestamp (default current time) to /tmp/ae-mcp-frames/ and return both the file path and base64 PNG image for visual inspection.",
    {
      compId: z.number().int().positive().optional().describe("Composition ID. Defaults to active comp."),
      timeInSeconds: z.number().min(0).optional().describe("Timestamp in seconds to capture (defaults to current comp time)."),
      outputPath: z.string().optional().describe("Optional custom PNG output path.")
    },
    async (args) => {
      const res = await executeInAE({ fn: "capture_comp_frame", args }, 30000);
      if (!res.ok || typeof res.filePath !== "string") {
        return formatToolResult(res);
      }

      const imageBytes = await readFile(res.filePath);
      const base64 = imageBytes.toString("base64");

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(res, null, 2)
          },
          {
            type: "image" as const,
            data: base64,
            mimeType: "image/png"
          }
        ]
      };
    }
  );

  server.tool(
    "queue_render",
    "Add a composition to the After Effects Render Queue with optional output path, output module template, and render settings template, and optionally start rendering.",
    {
      compId: z.number().int().positive().optional().describe("Composition ID. Defaults to active comp."),
      outputPath: z.string().optional().describe("Absolute output file path for the rendered movie/sequence."),
      outputModuleTemplate: z.string().optional().describe("Output Module template name (e.g. 'Lossless', 'High Quality')."),
      renderSettingsTemplate: z.string().optional().describe("Render Settings template name (e.g. 'Best Settings')."),
      startRender: z.boolean().optional().describe("If true, immediately triggers app.project.renderQueue.render() (blocks until finished).")
    },
    async (args) => {
      const timeout = args.startRender ? 300000 : 20000;
      const res = await executeInAE({ fn: "queue_render", args }, timeout);
      return formatToolResult(res);
    }
  );
}
