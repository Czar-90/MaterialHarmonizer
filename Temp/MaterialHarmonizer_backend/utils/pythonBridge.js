/**
 * pythonBridge.js
 * ───────────────
 * Spawns the Python matching engine as a child process.
 * Sends materials JSON via stdin, receives matches JSON via stdout.
 *
 * Key reliability fixes over v1:
 *  - Timeout reduced to 90 s (BGE + SpaCy load in <30 s on CPU)
 *  - SIGKILL fallback if SIGTERM doesn't stop the process
 *  - All Python stderr is piped to Node console (no silent swallow)
 *  - Robust JSON extraction: handles multi-line JSON by extracting from first '[' or '{'
 *  - Promise never hangs: error/close/timeout all call reject/resolve exactly once
 *  - Dynamically uses 'python' on Windows, 'python3' on Unix, configurable via PYTHON_PATH
 */

const { spawn }  = require('child_process');
const path       = require('path');

const TIMEOUT_MS = 600_000;   // 600 seconds (10 min) for heavy 2,500-record batch inference on CPU

async function callPythonMatchingEngine(materialsData) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let child = null;

    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child && child.exitCode === null && !child.killed) {
        try { child.kill('SIGKILL'); } catch (e) {}
      }
      fn(value);
    };

    // ── Spawn ──────────────────────────────────────────────────────────────
    const pythonBin = process.env.PYTHON_PATH || (process.platform === 'win32' ? 'python' : 'python3');
    const scriptPath = path.join(__dirname, '../python/matching_engine.py');

    try {
      child = spawn(pythonBin, [scriptPath], {
        env: { ...process.env, PYTHONUNBUFFERED: '1' },   // ensure stdout flushed immediately
      });
    } catch (spawnErr) {
      return settle(reject, new Error(`Failed to spawn Python process: ${spawnErr.message}`));
    }

    let stdout = '';
    let stderr = '';

    // ── Hard timeout ───────────────────────────────────────────────────────
    const timer = setTimeout(() => {
      console.error(`[PythonBridge] Timeout after ${TIMEOUT_MS / 1000}s — killing process`);
      if (child && !child.killed) {
        child.kill('SIGTERM');
        setTimeout(() => {
          if (child && !child.killed) {
            try { child.kill('SIGKILL'); } catch (_) {}
          }
        }, 3000);
      }
      settle(reject, new Error(`Python matching engine timed out after ${TIMEOUT_MS / 1000}s`));
    }, TIMEOUT_MS);

    // ── Collect stdout ─────────────────────────────────────────────────────
    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });

    // ── Forward stderr to console (so you can see model loading progress) ─
    child.stderr.on('data', (chunk) => {
      const msg = chunk.toString().trim();
      stderr += msg + '\n';
      // Only print non-empty lines to avoid log spam
      if (msg) console.log('[Python]', msg);
    });

    // ── Process exited ─────────────────────────────────────────────────────
    child.on('close', (code) => {
      if (code !== 0) {
        const errSnippet = stderr.slice(-500);   // last 500 chars of stderr
        settle(
          reject,
          new Error(
            `Python exited with code ${code}.\n` +
            `Stderr tail:\n${errSnippet || '(empty)'}\n` +
            `Stdout: ${stdout.slice(0, 200) || '(empty)'}`
          )
        );
        return;
      }

      // Robust JSON extraction
      // Find the first occurrence of '[' or '{' to ignore any initial Python info logs in stdout
      const firstBracket = stdout.search(/[{[]/);

      if (firstBracket === -1) {
        settle(
          reject,
          new Error(
            `Python exited cleanly but produced no JSON.\n` +
            `stdout: ${stdout.slice(0, 300)}`
          )
        );
        return;
      }

      const jsonStr = stdout.slice(firstBracket);

      try {
        const matches = JSON.parse(jsonStr.trim());
        settle(resolve, Array.isArray(matches) ? matches : []);
      } catch (parseErr) {
        settle(
          reject,
          new Error(`Failed to parse Python JSON: ${parseErr.message}\nOutput snippet: ${jsonStr.slice(0, 200)}`)
        );
      }
    });

    // ── Spawn error (e.g. python3 not found) ──────────────────────────────
    child.on('error', (err) => {
      settle(reject, new Error(`Failed to spawn Python: ${err.message}`));
    });

    // ── Write materials to stdin ───────────────────────────────────────────
    try {
      const payload = JSON.stringify(materialsData);
      child.stdin.write(payload);
      child.stdin.end();
    } catch (writeErr) {
      settle(reject, new Error(`Failed to write to Python stdin: ${writeErr.message}`));
    }
  });
}

module.exports = { callPythonMatchingEngine };
