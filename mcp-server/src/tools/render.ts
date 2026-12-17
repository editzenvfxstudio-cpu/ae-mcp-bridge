import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { mkdir, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { executeInAE, formatToolResult } from "../bridge.js";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForStablePng(filePath: string, timeoutMs = 30000): Promise<Buffer> {
  const deadline = Date.now() + timeoutMs;
  let lastSize = -1;
  while (Date.now() < deadline) {
    try {
      const info = await stat(filePath);
      if (info.size > 0) {
        if (info.size === lastSize) {
          return await readFile(filePath);
        }
        lastSize = info.size;
        await sleep(80);
        continue;
      }
    } catch {
      // file not created yet while AE main thread renders
    }
    await sleep(75);
  }
  throw new Error(`Timed out waiting ${timeoutMs}ms for saveFrameToPng output at: ${filePath}`);
}

export function registerRenderTools(server: McpServer) {
  server.tool(
    "capture_comp_frame",
    "Render a single PNG frame of a composition at a specified timestamp (default current time) to the OS temp directory and return both the file path and base64 PNG image for visual inspection.",
    {
      compId: z.number().int().positive().optional().describe("Composition ID. Defaults to active comp."),
      timeInSeconds: z.number().min(0).optional().describe("Timestamp in seconds to capture (defaults to current comp time)."),
      outputPath: z.string().optional().describe("Optional custom PNG output path.")
    },
    async (args) => {
      let resolvedArgs = args;
      if (!args.outputPath) {
        const frameDir = path.join(tmpdir(), "ae-mcp-frames");
        await mkdir(frameDir, { recursive: true });
        const compTag = args.compId ?? "active";
        resolvedArgs = {
          ...args,
          outputPath: path.join(frameDir, `frame_${compTag}_${Date.now()}.png`)
        };
      }
      const res = await executeInAE({ fn: "capture_comp_frame", args: resolvedArgs }, 30000);
      if (!res.ok || typeof res.filePath !== "string") {
        return formatToolResult(res);
      }

      const imageBytes = await waitForStablePng(res.filePath, 30000);
      const base64 = imageBytes.toString("base64");
      const summary = { ...res, bytes: imageBytes.length };

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(summary, null, 2)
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
