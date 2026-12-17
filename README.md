# AE MCP Bridge

Production-ready **Model Context Protocol (MCP) Server** and **Adobe After Effects CEP Extension Bridge** for macOS. Enables any MCP-compatible AI agent to inspect, build, animate, visually verify, and render inside a live Adobe After Effects session over a zero-lag local HTTP bridge (`127.0.0.1:7788`).

## Architecture

1. **MCP Server (`mcp-server/`)**: Node.js + TypeScript (`@modelcontextprotocol/sdk` & `zod`) speaking `stdio` to the AI client and forwarding JSON payloads to `http://127.0.0.1:7788/execute`.
2. **CEP Extension (`cep-extension/`)**: Adobe CEP 11/12 dockable panel (`Window > Extensions > AE MCP Bridge`) running a native Node.js HTTP server (`--enable-nodejs`, `--mixed-context`) and dispatching commands via `CSInterface.evalScript()`.
3. **ExtendScript Engine (`cep-extension/jsx/host.jsx`)**: Strict ES3 ExtendScript with bundled `json2.js`, 1-based index validation, and `app.beginUndoGroup("MCP: ...")` wrapping every mutating operation for single-step `Cmd+Z` undo.

## Recent Fixes & Capabilities
- **Non-blocking `capture_comp_frame`:** `saveFrameToPng` flushes asynchronously on After Effects' main UI/render thread, so ExtendScript returns immediately and the Node MCP server polls the PNG file until flushed and size-stable.
- **Native Layer Styles (`apply_layer_style`):** Programmatically activate and configure native AE Layer Styles (`Bevel and Emboss`, `Stroke`, `Drop Shadow`, `Inner Shadow`, `Outer Glow`, `Inner Glow`, `Color Overlay`, `Gradient Overlay`, `Satin`) on any layer.
- **Auto-reload `host.jsx`:** The CEP bridge automatically detects `host.jsx` file modification timestamps and reloads the ExtendScript engine without restarting After Effects.
- **Multi-Pass 3D Typography (`create_3d_text`):** Builds an auto-sized precomp with stepped 3D extrusion depth, 4-stop `ADBE 4ColorGradient` fills, and native AE `Bevel and Emboss`, `Stroke`, `Drop Shadow`, and `Outer Glow`.
- **Seamless Radial Glows (`create_radial_glow`):** Generates full-comp Solids with feathered elliptical masks to eliminate rectangular Shape Layer blur clipping.
- **Cutout Halo Cleanup (`clean_cutout_edges`):** Applies `Remove Color Matting` + `Simple Choker` (with hex/array color normalization) to strip dark/bright edge fringes from segmented PNG cutouts.

## Quickstart (macOS)

1. Run the installer:
   ```bash
   chmod +x scripts/install-mac.sh
   ./scripts/install-mac.sh
   ```
2. In After Effects, enable **Settings > Scripting & Expressions > Allow Scripts to Write Files and Access Network**.
3. Open **Window > Extensions > AE MCP Bridge** (verify `Listening on :7788`).
4. Run the smoke test:
   ```bash
   node scripts/test-bridge.mjs
   ```