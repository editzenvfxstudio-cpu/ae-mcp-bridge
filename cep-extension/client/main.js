/* global CSInterface, SystemPath */
(function () {
  "use strict";

  var fs = require("fs");
  var http = require("http");
  var path = require("path");

  var HOST = "127.0.0.1";
  var PORT = parseInt(process.env.AE_MCP_PORT || "7788", 10);
  var MAX_LOGS = 25;
  var lastHostMtimeMs = 0;

  var csInterface = new CSInterface();
  var server = null;
  var evalQueue = Promise.resolve();

  var statusDot = document.getElementById("status-dot");
  var statusText = document.getElementById("status-text");
  var logBox = document.getElementById("log-box");
  var btnReconnect = document.getElementById("btn-reconnect");
  var btnClear = document.getElementById("btn-clear");

  function setStatus(ok, text) {
    if (ok) {
      statusDot.classList.remove("error");
      statusText.textContent = text || ("Listening on :" + PORT);
    } else {
      statusDot.classList.add("error");
      statusText.textContent = text || "Disconnected";
    }
  }

  function addLog(cmd, ok, detail) {
    var entry = document.createElement("div");
    entry.className = "log-entry";

    var now = new Date();
    var hh = String(now.getHours()).padStart(2, "0");
    var mm = String(now.getMinutes()).padStart(2, "0");
    var ss = String(now.getSeconds()).padStart(2, "0");

    var timeSpan = document.createElement("span");
    timeSpan.className = "log-time";
    timeSpan.textContent = hh + ":" + mm + ":" + ss;

    var cmdSpan = document.createElement("span");
    cmdSpan.className = "log-cmd";
    cmdSpan.textContent = cmd + (detail ? " — " + detail : "");
    cmdSpan.title = cmdSpan.textContent;

    var badge = document.createElement("span");
    badge.className = ok ? "log-ok" : "log-err";
    badge.textContent = ok ? "OK" : "ERR";

    entry.appendChild(timeSpan);
    entry.appendChild(cmdSpan);
    entry.appendChild(badge);

    logBox.insertBefore(entry, logBox.firstChild);
    while (logBox.children.length > MAX_LOGS) {
      logBox.removeChild(logBox.lastChild);
    }
  }

  function evalScriptAsync(script) {
    var task = evalQueue.then(function () {
      return new Promise(function (resolve) {
        csInterface.evalScript(script, function (res) {
          resolve(res);
        });
      });
    });
    evalQueue = task.catch(function () {});
    return task;
  }

  function getHostJsxPath() {
    var extPath = csInterface.getSystemPath(SystemPath.EXTENSION);
    return path.join(extPath, "jsx", "host.jsx").replace(/\\/g, "/");
  }

  function ensureHostLoaded(forceReload) {
    var jsxPath = getHostJsxPath();
    var mtimeMs = 0;
    try {
      mtimeMs = fs.statSync(jsxPath).mtimeMs;
    } catch (e) {
      mtimeMs = 0;
    }
    var shouldReload = Boolean(forceReload || (mtimeMs && mtimeMs !== lastHostMtimeMs));
    var escapedPath = JSON.stringify(jsxPath);
    var checkScript = shouldReload
      ? "$.evalFile(" + escapedPath + "); typeof AEMCP_dispatch;"
      : "(typeof AEMCP_dispatch === 'function') ? 'function' : ($.evalFile(" + escapedPath + "), typeof AEMCP_dispatch);";

    return evalScriptAsync(checkScript).then(function (res) {
      if (res !== "function") {
        throw new Error("Failed to load host.jsx: " + res);
      }
      if (mtimeMs) {
        lastHostMtimeMs = mtimeMs;
      }
      return true;
    });
  }

  function executeCommand(payload) {
    var startedAt = Date.now();
    var label = payload && payload.fn ? payload.fn : (payload && payload.rawScript ? "raw_extendscript" : "unknown");

    return ensureHostLoaded(false).then(function () {
      var serialized = JSON.stringify(payload || {});
      // Escape backslashes and quotes safely by passing JSON literal directly into ExtendScript
      var script = "AEMCP_dispatch(" + JSON.stringify(serialized) + ")";
      return evalScriptAsync(script);
    }).then(function (rawResult) {
      var elapsed = Date.now() - startedAt;
      var parsed;
      try {
        parsed = JSON.parse(rawResult);
      } catch (e) {
        parsed = {
          ok: false,
          error: "Invalid JSON returned from ExtendScript: " + String(rawResult)
        };
      }
      addLog(label, Boolean(parsed && parsed.ok), elapsed + "ms");
      return parsed;
    }).catch(function (err) {
      var elapsed = Date.now() - startedAt;
      addLog(label, false, err.message);
      return {
        ok: false,
        error: err && err.message ? err.message : String(err)
      };
    });
  }

  function readJsonBody(req) {
    return new Promise(function (resolve, reject) {
      var chunks = [];
      req.on("data", function (chunk) {
        chunks.push(chunk);
      });
      req.on("end", function () {
        var raw = Buffer.concat(chunks).toString("utf8");
        if (!raw) {
          resolve({});
          return;
        }
        try {
          resolve(JSON.parse(raw));
        } catch (err) {
          reject(new Error("Invalid JSON request body: " + err.message));
        }
      });
      req.on("error", reject);
    });
  }

  function sendJson(res, statusCode, data) {
    var body = JSON.stringify(data);
    res.writeHead(statusCode, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": Buffer.byteLength(body, "utf8")
    });
    res.end(body);
  }

  function startServer() {
    if (server) {
      try {
        server.close();
      } catch (e) {
        // ignore close error
      }
      server = null;
    }

    server = http.createServer(function (req, res) {
      if (req.method === "GET" && req.url === "/health") {
        ensureHostLoaded(false)
          .then(function () {
            sendJson(res, 200, {
              ok: true,
              status: "listening",
              port: PORT,
              bridge: "ae-mcp-bridge"
            });
          })
          .catch(function (err) {
            sendJson(res, 500, {
              ok: false,
              status: "host_error",
              error: err.message
            });
          });
        return;
      }

      if (req.method === "POST" && req.url === "/execute") {
        readJsonBody(req)
          .then(function (payload) {
            return executeCommand(payload);
          })
          .then(function (result) {
            sendJson(res, 200, result);
          })
          .catch(function (err) {
            sendJson(res, 400, {
              ok: false,
              error: err.message
            });
          });
        return;
      }

      sendJson(res, 404, { ok: false, error: "Not found" });
    });

    server.on("error", function (err) {
      setStatus(false, "Port " + PORT + " error: " + err.code);
      addLog("http.listen", false, err.message);
    });

    server.listen(PORT, HOST, function () {
      setStatus(true, "Listening on :" + PORT);
      addLog("http.listen", true, HOST + ":" + PORT);
      ensureHostLoaded(true).catch(function (err) {
        addLog("host.jsx", false, err.message);
      });
    });
  }

  btnReconnect.addEventListener("click", function () {
    addLog("reconnect", true, "Reloading server & host.jsx");
    startServer();
  });

  btnClear.addEventListener("click", function () {
    logBox.innerHTML = "";
  });

  startServer();
})();
