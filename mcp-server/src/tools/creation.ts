import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { executeInAE, formatToolResult } from "../bridge.js";

const colorSchema = z
  .union([
    z.array(z.number()).min(3).max(4),
    z.string().regex(/^#?[0-9a-fA-F]{3,8}$/)
  ])
  .describe("RGB/RGBA color array in 0..1 (e.g. [1, 0.2, 0.2]) or 0..255 (e.g. [255, 50, 50]), or hex string (e.g. '#FF6B00').");

export function registerCreationTools(server: McpServer) {
  server.tool(
    "manage_composition",
    "Create, duplicate, resize, update properties (duration, FPS, background color, current time), or open an After Effects composition in the viewer.",
    {
      action: z.enum(["create", "duplicate", "resize", "set_properties", "open"]).describe("Operation to perform."),
      compId: z.number().int().positive().optional().describe("Target composition ID (required for duplicate/resize/set_properties/open unless active comp is used)."),
      name: z.string().optional().describe("Composition name."),
      width: z.number().int().positive().optional().describe("Width in pixels (default 1920)."),
      height: z.number().int().positive().optional().describe("Height in pixels (default 1080)."),
      pixelAspect: z.number().positive().optional().describe("Pixel aspect ratio (default 1.0)."),
      duration: z.number().positive().optional().describe("Duration in seconds (default 10.0)."),
      frameRate: z.number().positive().optional().describe("Frames per second (default 30.0)."),
      bgColor: colorSchema.optional().describe("Composition background color."),
      time: z.number().min(0).optional().describe("Current playhead time in seconds."),
      open: z.boolean().optional().describe("Open the composition in the AE viewer (default true on create).")
    },
    async (args) => {
      const res = await executeInAE({ fn: "manage_composition", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "create_layer",
    "Unified factory tool to create Text, Solid, Null, Adjustment, Shape, 3D Camera, or 3D Light layers inside a composition.",
    {
      compId: z.number().int().positive().optional().describe("Target composition ID. Defaults to active comp."),
      layerType: z.enum(["text", "solid", "null", "adjustment", "shape", "camera", "light"]).describe("Type of layer to create."),
      name: z.string().optional().describe("Layer name."),
      threeDLayer: z.boolean().optional().describe("Enable 3D layer switch."),
      position: z.array(z.number()).min(2).max(3).optional().describe("Initial [x, y] or [x, y, z] position."),
      startTime: z.number().optional().describe("Layer start time in seconds."),
      inPoint: z.number().optional().describe("Layer inPoint in seconds."),
      outPoint: z.number().optional().describe("Layer outPoint in seconds."),
      duration: z.number().positive().optional().describe("Layer duration in seconds."),
      parentIndex: z.number().int().positive().optional().describe("1-based index of parent layer."),
      // Text options
      text: z.string().optional().describe("[text] Text content."),
      font: z.string().optional().describe("[text] PostScript font name (e.g. 'HelveticaNeue-Bold')."),
      fontSize: z.number().positive().optional().describe("[text] Font size in px."),
      color: colorSchema.optional().describe("[text/solid/light] Layer or fill color."),
      justification: z.enum(["left", "center", "right"]).optional().describe("[text] Paragraph justification."),
      tracking: z.number().optional().describe("[text] Letter tracking."),
      boxSize: z.array(z.number().positive()).length(2).optional().describe("[text] [width, height] for box text."),
      // Solid / Adjustment options
      width: z.number().int().positive().optional().describe("[solid/adjustment] Width in px."),
      height: z.number().int().positive().optional().describe("[solid/adjustment] Height in px."),
      // Shape options
      shapes: z
        .array(
          z.object({
            name: z.string().optional(),
            type: z.enum(["rect", "rectangle", "ellipse", "circle", "star", "polygon", "path"]).default("rect"),
            size: z.array(z.number()).length(2).optional(),
            position: z.array(z.number()).length(2).optional(),
            roundness: z.number().optional(),
            points: z.number().optional(),
            outerRadius: z.number().optional(),
            innerRadius: z.number().optional(),
            vertices: z.array(z.array(z.number()).length(2)).optional(),
            inTangents: z.array(z.array(z.number()).length(2)).optional(),
            outTangents: z.array(z.array(z.number()).length(2)).optional(),
            closed: z.boolean().optional(),
            fillColor: colorSchema.nullable().optional(),
            fillOpacity: z.number().min(0).max(100).optional(),
            strokeColor: colorSchema.optional(),
            strokeWidth: z.number().min(0).optional()
          })
        )
        .optional()
        .describe("[shape] Array of vector shape definitions."),
      // Camera options
      oneNode: z.boolean().optional().describe("[camera] Create a one-node camera (disables auto-orient)."),
      zoom: z.number().positive().optional().describe("[camera] Camera zoom in pixels."),
      pointOfInterest: z.array(z.number()).length(3).optional().describe("[camera] 3D Point of Interest [x, y, z]."),
      // Light options
      lightType: z.enum(["parallel", "spot", "point", "ambient"]).optional().describe("[light] Light type."),
      intensity: z.number().optional().describe("[light] Light intensity percentage."),
      coneAngle: z.number().optional().describe("[light] Spot light cone angle."),
      coneFeather: z.number().optional().describe("[light] Spot light cone feather."),
      castsShadows: z.boolean().optional().describe("[light] Whether light casts shadows."),
      shadowDarkness: z.number().optional().describe("[light] Shadow darkness percentage."),
      shadowDiffusion: z.number().optional().describe("[light] Shadow diffusion in px.")
    },
    async (args) => {
      const res = await executeInAE({ fn: "create_layer", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "import_and_place_footage",
    "Import a local image, video, audio, or image sequence file into the After Effects project bin and optionally place it into a composition.",
    {
      filePath: z.string().describe("Absolute path to the local media file."),
      compId: z.number().int().positive().optional().describe("Target composition ID. Defaults to active comp."),
      addToComp: z.boolean().optional().describe("Whether to add the imported footage to the target comp (default true)."),
      startTime: z.number().optional().describe("Layer startTime in seconds."),
      inPoint: z.number().optional().describe("Layer inPoint in seconds."),
      outPoint: z.number().optional().describe("Layer outPoint in seconds."),
      sequence: z.boolean().optional().describe("Import as an image sequence."),
      folderName: z.string().optional().describe("Project bin folder name to organize the imported item into.")
    },
    async (args) => {
      const res = await executeInAE({ fn: "import_and_place_footage", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "modify_layer_state",
    "Modify layer switches and attributes: 3D switch, motion blur, shy, solo, lock, visibility (enabled), parenting, blending mode, track matte, in/out points, and time remapping.",
    {
      compId: z.number().int().positive().optional().describe("Target composition ID. Defaults to active comp."),
      layerIndex: z.number().int().positive().optional().describe("1-based layer index."),
      layerName: z.string().optional().describe("Exact layer name (used if layerIndex is omitted)."),
      name: z.string().optional().describe("Rename the layer."),
      threeDLayer: z.boolean().optional().describe("Toggle 3D layer."),
      motionBlur: z.boolean().optional().describe("Toggle motion blur."),
      shy: z.boolean().optional().describe("Toggle shy switch."),
      solo: z.boolean().optional().describe("Toggle solo switch."),
      locked: z.boolean().optional().describe("Toggle layer lock."),
      enabled: z.boolean().optional().describe("Toggle layer visibility (eyeball)."),
      parentIndex: z.number().int().min(0).nullable().optional().describe("1-based parent layer index, or 0/null to unparent."),
      blendingMode: z.string().optional().describe("Blending mode name (e.g. 'NORMAL', 'ADD', 'SCREEN', 'MULTIPLY', 'OVERLAY')."),
      trackMatteType: z.enum(["NONE", "ALPHA", "ALPHA_INVERTED", "LUMA", "LUMA_INVERTED"]).optional().describe("Track matte type."),
      trackMatteLayerIndex: z.number().int().positive().optional().describe("1-based track matte source layer index (AE 2023+)."),
      startTime: z.number().optional().describe("Start time in seconds."),
      inPoint: z.number().optional().describe("In point in seconds."),
      outPoint: z.number().optional().describe("Out point in seconds."),
      timeRemapEnabled: z.boolean().optional().describe("Enable or disable time remapping."),
      label: z.number().int().min(0).max(16).optional().describe("Layer label color index (0..16).")
    },
    async (args) => {
      const res = await executeInAE({ fn: "modify_layer_state", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "create_3d_text",
    "Create multi-pass 3D extruded, 4-stop gradient, beveled, stroked, and outer-glowed display typography inside an auto-sized precomp and place it into the composition.",
    {
      compId: z.number().int().positive().optional().describe("Target composition ID. Defaults to active comp."),
      text: z.string().describe("Text string to render."),
      name: z.string().optional().describe("Layer name inside target comp."),
      font: z.string().optional().describe("PostScript font name (e.g. 'BurbankBigCondensed-Black', 'Impact')."),
      fontSize: z.number().positive().optional().describe("Font size in px (default 180)."),
      tracking: z.number().optional().describe("Letter tracking (default 20)."),
      justification: z.enum(["left", "center", "right"]).optional().describe("Paragraph justification (default 'center')."),
      position: z.array(z.number()).min(2).max(3).optional().describe("Layer [x, y] position in target comp."),
      rotation: z.number().optional().describe("Layer rotation in degrees."),
      scale: z.array(z.number()).min(2).max(3).optional().describe("Layer [sx, sy] scale percentage."),
      gradientColors: z.array(colorSchema).min(2).max(4).optional().describe("2 to 4 color stops for the 4-Color Gradient face fill."),
      gradientAngle: z.enum(["vertical", "diagonal"]).optional().describe("Gradient layout ('vertical' or 'diagonal')."),
      extrudeDepth: z.number().int().min(0).max(24).optional().describe("Number of stepped 3D extrusion layers behind the face (default 8)."),
      extrudeOffset: z.array(z.number()).length(2).optional().describe("[dx, dy] offset per extrusion step in px (default [1.4, 2.0])."),
      extrudeColor: colorSchema.optional().describe("3D extrusion side/depth fill color."),
      strokeColor: colorSchema.optional().describe("Outer contour stroke color."),
      strokeSize: z.number().min(0).optional().describe("Outer stroke width in px (default 12)."),
      bevelDepth: z.number().optional().describe("Bevel and Emboss depth percentage (default 230)."),
      bevelSize: z.number().min(0).optional().describe("Bevel size in px (default 10)."),
      bevelTechnique: z.enum(["Smooth", "Chisel Hard", "Chisel Soft"]).optional().describe("Bevel technique (default 'Chisel Hard')."),
      dropShadowDistance: z.number().optional().describe("Drop shadow distance in px (default 18)."),
      dropShadowSize: z.number().optional().describe("Drop shadow blur size in px (default 24)."),
      dropShadowOpacity: z.number().min(0).max(100).optional().describe("Drop shadow opacity percentage (default 90)."),
      outerGlowColor: colorSchema.optional().describe("Optional Outer Glow color."),
      outerGlowOpacity: z.number().min(0).max(100).optional().describe("Outer Glow opacity percentage (default 55)."),
      outerGlowSize: z.number().min(0).optional().describe("Outer Glow blur size in px (default 28)."),
      folderName: z.string().optional().describe("Project bin folder for generated precomp (default '3D_Text_Precomps').")
    },
    async (args) => {
      const res = await executeInAE({ fn: "create_3d_text", args });
      return formatToolResult(res);
    }
  );

  server.tool(
    "create_radial_glow",
    "Create a full-comp solid with a feathered elliptical mask for seamless radial backglows or vignettes with zero rectangular Shape Layer blur clipping.",
    {
      compId: z.number().int().positive().optional().describe("Target composition ID. Defaults to active comp."),
      name: z.string().optional().describe("Layer name (default 'Radial_Glow')."),
      center: z.array(z.number()).length(2).optional().describe("Ellipse center [x, y] in comp coordinates."),
      radiusX: z.number().positive().optional().describe("Horizontal radius in px (default 340)."),
      radiusY: z.number().positive().optional().describe("Vertical radius in px (defaults to radiusX)."),
      color: colorSchema.optional().describe("Glow solid color."),
      opacity: z.number().min(0).max(100).optional().describe("Layer opacity percentage (default 50)."),
      feather: z.number().min(0).optional().describe("Mask feather in px (default 220)."),
      inverted: z.boolean().optional().describe("Invert mask (true for edge vignettes)."),
      blendingMode: z.string().optional().describe("Blending mode (default 'SCREEN')."),
      belowLayerIndex: z.number().int().positive().optional().describe("Place immediately below this 1-based layer index."),
      belowLayerName: z.string().optional().describe("Place immediately below this layer name.")
    },
    async (args) => {
      const res = await executeInAE({ fn: "create_radial_glow", args });
      return formatToolResult(res);
    }
  );
}