#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
CEP_SRC="${REPO_ROOT}/cep-extension"
MCP_DIR="${REPO_ROOT}/mcp-server"
CEP_EXT_DIR="${HOME}/Library/Application Support/Adobe/CEP/extensions"
CEP_DEST="${CEP_EXT_DIR}/com.antigravity.aemcp"

echo "==> [1/4] Enabling unsigned Adobe CEP extension debug mode (CSXS 10-12)..."
defaults write com.adobe.CSXS.10 PlayerDebugMode 1
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
defaults write com.adobe.CSXS.12 PlayerDebugMode 1

echo "==> [2/4] Symlinking CEP extension to ${CEP_DEST}..."
mkdir -p "${CEP_EXT_DIR}"
if [ -L "${CEP_DEST}" ] || [ -e "${CEP_DEST}" ]; then
  rm -rf "${CEP_DEST}"
fi
ln -s "${CEP_SRC}" "${CEP_DEST}"

echo "==> [3/4] Installing dependencies and building MCP server..."
cd "${MCP_DIR}"
npm install
npm run build

NODE_BIN="$(command -v node || echo "/usr/local/bin/node")"
DIST_ENTRY="${MCP_DIR}/dist/index.js"

echo "==> [4/4] Setup complete!"
echo ""
echo "Add this entry to your MCP client config (e.g. ~/.gemini/config/mcp_config.json):"
echo ""
cat <<EOF
{
  "mcpServers": {
    "ae-mcp-bridge": {
      "command": "${NODE_BIN}",
      "args": [
        "${DIST_ENTRY}"
      ]
    }
  }
}
EOF
echo ""
echo "Next in After Effects:"
echo "  1. Settings > Scripting & Expressions > enable 'Allow Scripts to Write Files and Access Network'"
echo "  2. Open Window > Extensions > AE MCP Bridge"
echo "  3. Run: node ${SCRIPT_DIR}/test-bridge.mjs"
