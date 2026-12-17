import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { executeInAE, formatToolResult } from "../bridge.js";

export function registerEffectTools(server: McpServer) {
  server.tool(
    "apply_and_configure_effect",
    "Apply any built-in or third-party effect by matchName or display name (e.g. 'ADBE Gaussian Blur 2', 'ADBE Glo2', 'ADBE Drop Shadow') and batch-set its parameters.",
    {
      compId: z.number().int().positive().optional().describe("Composition ID. Defaults to active comp."),
      layerIndex: z.number().int().positive().optional().describe("1-based layer index."),
      layerName: z.string().optional().describe("Exact layer name (used if layerIndex is omitted)."),
      effect: z.string().describe("Effect matchName or display name. Use list_available_effects if unsure."),
      params: z.record(z.unknown()).optional().describe("Object mapping parameter names or matchNames to values."),
      enabled: z.boolean().optional().describe("Enable or disable the effect (default true).")
    },
    async (args) => {
      const res = await executeInAE({ fn: "apply_and_configure_effect", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "apply_layer_style",
    "Apply and configure a native Adobe After Effects Layer Style ('Bevel and Emboss', 'Stroke', 'Drop Shadow', 'Inner Shadow', 'Outer Glow', 'Inner Glow', 'Color Overlay', 'Gradient Overlay', 'Satin') on any layer.",
    {
      compId: z.number().int().positive().optional().describe("Composition ID. Defaults to active comp."),
      layerIndex: z.number().int().positive().optional().describe("1-based layer index."),
      layerName: z.string().optional().describe("Exact layer name (used if layerIndex is omitted)."),
      style: z.string().describe("Layer Style name: 'Bevel and Emboss', 'Stroke', 'Drop Shadow', 'Inner Shadow', 'Outer Glow', 'Inner Glow', 'Color Overlay', 'Gradient Overlay', or 'Satin'."),
      params: z.record(z.unknown()).optional().describe("Object mapping Layer Style parameter names or matchNames (e.g. 'Depth', 'Size', 'Color', 'Highlight Color', 'Opacity', 'Distance') to values."),
      enabled: z.boolean().optional().describe("Enable or disable the Layer Style (default true).")
    },
    async (args) => {
      const res = await executeInAE({ fn: "apply_layer_style", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "clean_cutout_edges",
    "Remove studio background color fringes and edge halos from a PNG cutout layer using Remove Color Matting + Simple Choker + optional Drop Shadow.",
    {
      compId: z.number().int().positive().optional().describe("Composition ID. Defaults to active comp."),
      layerIndex: z.number().int().positive().optional().describe("1-based layer index."),
      layerName: z.string().optional().describe("Exact layer name (used if layerIndex is omitted)."),
      bgColor: z.union([z.array(z.number()).min(3).max(4), z.string()]).optional().describe("Original studio backdrop color to un-premultiply from edges (default '#080B14')."),
      clipping: z.number().optional().describe("Remove Color Matting clipping amount."),
      chokeMatte: z.number().optional().describe("Simple Choker choke amount in px (default 0.75)."),
      dropShadow: z.boolean().optional().describe("Also add a soft Drop Shadow for foreground separation."),
      dropShadowOpacity: z.number().min(0).max(255).optional().describe("Drop Shadow opacity 0..255 (default 185)."),
      dropShadowDistance: z.number().optional().describe("Drop Shadow distance in px (default 20)."),
      dropShadowSoftness: z.number().optional().describe("Drop Shadow softness in px (default 34).")
    },
    async (args) => {
      const res = await executeInAE({ fn: "clean_cutout_edges", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "list_available_effects",
    "Query app.effects installed in After Effects (with optional keyword/category filter) so you always use valid effect matchName strings.",
    {
      keyword: z.string().optional().describe("Case-insensitive substring to match against displayName or matchName."),
      category: z.string().optional().describe("Case-insensitive substring to match against effect category."),
      limit: z.number().int().min(1).max(500).optional().describe("Maximum number of effects to return (default 100).")
    },
    async (args) => {
      const res = await executeInAE({ fn: "list_available_effects", args });
      return formatToolResult(res);
    }
  );
}