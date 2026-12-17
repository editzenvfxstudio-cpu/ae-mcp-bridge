import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { executeInAE, formatToolResult } from "../bridge.js";

const easeSchema = z
  .union([
    z.object({
      speed: z.number().default(0).describe("Speed in units/sec (0 for smooth ease)."),
      influence: z.number().min(0.1).max(100).default(33.33).describe("Bezier handle influence percentage (0.1 to 100, e.g. 75 for snappy ease).")
    }),
    z.array(z.number()).length(2).describe("[speed, influence]")
  ])
  .optional();

export function registerAnimationTools(server: McpServer) {
  server.tool(
    "set_property_or_keyframes",
    "Set a static value or an array of keyframes with Cubic Bezier easing (KeyframeEase) on any layer property path (e.g. 'Transform.Position', 'Transform.Scale', 'Transform.Opacity', 'Effects.Gaussian Blur.Blurriness').",
    {
      compId: z.number().int().positive().optional().describe("Composition ID. Defaults to active comp."),
      layerIndex: z.number().int().positive().optional().describe("1-based layer index."),
      layerName: z.string().optional().describe("Exact layer name (used if layerIndex is omitted)."),
      propertyPath: z.string().describe("Dot-separated property path or matchName (e.g. 'Transform.Position', 'Transform.Opacity')."),
      value: z.unknown().optional().describe("Static value to set (omit when passing keyframes)."),
      keyframes: z
        .array(
          z.object({
            time: z.number().describe("Keyframe time in seconds."),
            value: z.unknown().describe("Keyframe value (number or array matching property dimensions)."),
            easeIn: easeSchema.describe("Incoming KeyframeEase { speed, influence }."),
            easeOut: easeSchema.describe("Outgoing KeyframeEase { speed, influence }."),
            interpolationType: z.enum(["LINEAR", "BEZIER", "HOLD"]).optional().describe("Interpolation type (default BEZIER).")
          })
        )
        .optional()
        .describe("Array of keyframes to add."),
      clearExistingKeyframes: z.boolean().optional().describe("Remove existing keyframes before applying new ones.")
    },
    async (args) => {
      const res = await executeInAE({ fn: "set_property_or_keyframes", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "set_expression",
    "Apply, update, or remove an After Effects JavaScript expression on any property, and immediately check property.expressionError for compile errors.",
    {
      compId: z.number().int().positive().optional().describe("Composition ID. Defaults to active comp."),
      layerIndex: z.number().int().positive().optional().describe("1-based layer index."),
      layerName: z.string().optional().describe("Exact layer name (used if layerIndex is omitted)."),
      propertyPath: z.string().describe("Dot-separated property path (e.g. 'Transform.Position', 'Transform.Rotation')."),
      expression: z.string().describe("After Effects expression code. Pass empty string '' to remove the expression."),
      enabled: z.boolean().optional().describe("Enable or disable the expression (default true).")
    },
    async (args) => {
      const res = await executeInAE({ fn: "set_expression", args });
      return formatToolResult(res);
    }
  );
}
