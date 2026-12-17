#!/usr/bin/env node

const BRIDGE_URL = process.env.AE_MCP_URL || "http://127.0.0.1:7788";

async function main() {
  console.log(`Pinging AE MCP Bridge at ${BRIDGE_URL}/health ...`);

  let healthRes;
  try {
    healthRes = await fetch(`${BRIDGE_URL}/health`);
  } catch (err) {
    console.error("FAILED: Could not reach CEP bridge at", BRIDGE_URL);
    console.error("Make sure Adobe After Effects is open and Window > Extensions > AE MCP Bridge is visible.");
    process.exit(1);
  }

  const healthJson = await healthRes.json();
  console.log("Health response:", JSON.stringify(healthJson));
  if (!healthRes.ok || !healthJson.ok) {
    console.error("FAILED: Bridge health check returned an error.");
    process.exit(1);
  }

  console.log("Running read-only ExtendScript check (app.version)...");
  const execRes = await fetch(`${BRIDGE_URL}/execute`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      rawScript: "return { aeVersion: app.version, buildName: app.buildName, numItems: app.project ? app.project.numItems : 0 };",
      undoLabel: "smoke_test"
    })
  });

  const execJson = await execRes.json();
  console.log("ExtendScript response:", JSON.stringify(execJson, null, 2));

  if (!execRes.ok || !execJson.ok) {
    console.error("FAILED: ExtendScript check failed.");
    process.exit(1);
  }

  console.log("SUCCESS: After Effects CEP Bridge and ExtendScript engine are connected!");
}

main().catch((err) => {
  console.error("Unexpected error:", err);
  process.exit(1);
});
