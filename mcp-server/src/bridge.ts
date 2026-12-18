import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_BRIDGE_URL = process.env.AE_MCP_URL || "http://127.0.0.1:7788";
const DEFAULT_TIMEOUT_MS = Number(process.env.AE_MCP_TIMEOUT_MS || 20000);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const HOST_JSX_PATH = path.resolve(__dirname, "../../cep-extension/jsx/host.jsx").replace(/\\/g, "/");

export interface BridgeResponse<T = unknown> {
  ok: boolean;
  error?: string;
  line?: number | null;
  [key: string]: unknown;
  result?: T;
}

async function postBridgeExecute(
  payload: { fn: string; args?: Record<string, unknown> } | { rawScript: string; undoLabel?: string },
  timeoutMs: number
): Promise<BridgeResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${DEFAULT_BRIDGE_URL}/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`AE Bridge HTTP ${res.status}: ${text || res.statusText}`);
    }

    return (await res.json()) as BridgeResponse;
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === "AbortError") {
        throw new Error(
          `After Effects bridge timed out after ${timeoutMs}ms. ` +
            `Check if After Effects is busy rendering or blocked by a modal dialog.`
        );
      }
      const code = (err as NodeJS.ErrnoException).code;
      if (code === "ECONNREFUSED" || err.message.includes("ECONNREFUSED") || err.message.includes("fetch failed")) {
        throw new Error(
          `Cannot connect to After Effects CEP Bridge at ${DEFAULT_BRIDGE_URL}. ` +
            `Ensure Adobe After Effects is running and the panel is open (Window > Extensions > AE MCP Bridge).`
        );
      }
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

let bridgeQueue: Promise<unknown> = Promise.resolve();

/**
 * Sends a structured command or raw ES3 ExtendScript to the After Effects CEP HTTP bridge.
 * Serializes concurrent calls in-process and reloads host.jsx once if a cached CEP panel reports an unknown function.
 */
export async function executeInAE(
  payload: { fn: string; args?: Record<string, unknown> } | { rawScript: string; undoLabel?: string },
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<BridgeResponse> {
  const run = async (): Promise<BridgeResponse> => {
    const data = await postBridgeExecute(payload, timeoutMs);

    if (
      !data.ok &&
      "fn" in payload &&
      typeof data.error === "string" &&
      data.error.includes("Unknown ExtendScript function") &&
      fs.existsSync(HOST_JSX_PATH)
    ) {
      const reloadRes = await postBridgeExecute(
        {
          rawScript: `$.evalFile(${JSON.stringify(HOST_JSX_PATH)}); return true;`,
          undoLabel: "Reload AE MCP Bridge host.jsx"
        },
        timeoutMs
      );
      if (reloadRes.ok) {
        return await postBridgeExecute(payload, timeoutMs);
      }
    }

    return data;
  };

  const task = bridgeQueue.then(run, run);
  bridgeQueue = task.catch(() => {});
  return task;
}

export function formatToolResult(data: BridgeResponse) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2)
      }
    ],
    isError: !data.ok
  };
}
