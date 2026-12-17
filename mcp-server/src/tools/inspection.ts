import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { executeInAE, formatToolResult } from "../bridge.js";

export function registerInspectionTools(server: McpServer) {
  server.tool(
    "get_project_overview",
    "Returns the active After Effects project path, all project items (comps, folders, footage with IDs, dimensions, FPS, duration), and the currently active composition.",
    {},
    async () => {
      const res = await executeInAE({ fn: "get_project_overview", args: {} });
      return formatToolResult(res);
    }
  );

  server.tool(
    "get_comp_hierarchy",
    "Returns all layers in stack order (1-based index) for a composition, including layer type, 3D switch, parent index, in/out points, blending mode, track matte, applied effects, and transform values.",
    {
      compId: z.number().int().positive().optional().describe("Composition item ID from get_project_overview. Defaults to the currently active composition.")
    },
    async (args) => {
      const res = await executeInAE({ fn: "get_comp_hierarchy", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "get_layer_properties",
    "Deep-inspects any property tree or expression on a specific layer (e.g. 'ADBE Transform Group', 'ADBE Text Properties', 'ADBE Effect Parade', or 'Transform.Position'), including values, expressions, and keyframes.",
    {
      compId: z.number().int().positive().optional().describe("Composition item ID. Defaults to active composition."),
      layerIndex: z.number().int().positive().optional().describe("1-based layer index."),
      layerName: z.string().optional().describe("Exact layer name (used if layerIndex is omitted)."),
      propertyPath: z.string().optional().describe("Dot-separated property path or matchName (e.g. 'Transform', 'ADBE Effect Parade', 'Transform.Position'). Omit to inspect the root layer tree."),
      maxDepth: z.number().int().min(1).max(8).optional().describe("Maximum recursion depth (default 4)."),
      includeKeyframes: z.boolean().optional().describe("Whether to include keyframe arrays (default true).")
    },
    async (args) => {
      const res = await executeInAE({ fn: "get_layer_properties", args });
      return formatToolResult(res);
    }
  );
}
