/**
 * pythonBridge.js  (v2 — HTTP bridge to FastAPI service)
 * ─────────────────────────────────────────────────────────
 * Replaces child-process spawning with HTTP calls to the persistent
 * FastAPI matching service (service.py).
 *
 * Architecture:
 *   Express ──HTTP──▶ FastAPI service (port 8100)
 *                      ↓ background thread
 *                    BGE + SpaCy (pre-loaded, warm)
 *
 * Two modes:
 *   1. Async (default): POST /jobs → returns job_id immediately
 *      Frontend polls GET /api/match-materials/jobs/:id
 *   2. Legacy sync: waits for job to complete (for backward compat)
 *
 * Falls back to child-process spawning if the FastAPI service is unreachable.
 */

const path  = require('path');
const http  = require('http');
const https = require('https');

const SERVICE_URL = process.env.MATRIX_SERVICE_URL || 'http://localhost:8100';
const POLL_INTERVAL_MS = 500;    // Poll every 500ms when waiting synchronously
const SYNC_TIMEOUT_MS  = 300_000; // 5 min timeout for sync fallback

// ── HTTP helpers ────────────────────────────────────────────────────────────

function httpRequest(url, options, body) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const lib = parsedUrl.protocol === 'https:' ? https : http;

    const req = lib.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data: data });
        }
      });
    });

    req.on('error', reject);
    if (options.timeout) {
      req.setTimeout(options.timeout, () => {
        req.destroy(new Error(`Request timed out after ${options.timeout}ms`));
      });
    }
    if (body) req.write(body);
    req.end();
  });
}

// ── Service health check ────────────────────────────────────────────────────

async function isServiceHealthy() {
  try {
    const res = await httpRequest(`${SERVICE_URL}/health`, {
      method: 'GET',
      timeout: 3000,
    });
    return res.status === 200 && res.data?.status === 'ok';
  } catch {
    return false;
  }
}

// ── Submit job (async — returns job_id immediately) ─────────────────────────

async function submitMatchingJob(materialsData) {
  const body = JSON.stringify({ materials: materialsData });

  const res = await httpRequest(`${SERVICE_URL}/jobs`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    },
    timeout: 10_000,
  }, body);

  if (res.status !== 200 || !res.data?.job_id) {
    throw new Error(`Failed to submit job: ${JSON.stringify(res.data)}`);
  }

  return res.data;
}

// ── Poll job status ─────────────────────────────────────────────────────────

async function getJobStatus(jobId) {
  const res = await httpRequest(`${SERVICE_URL}/jobs/${jobId}`, {
    method: 'GET',
    timeout: 10_000,
  });

  if (res.status === 404) {
    throw new Error(`Job ${jobId} not found`);
  }
  if (res.status !== 200) {
    throw new Error(`Failed to get job status: ${JSON.stringify(res.data)}`);
  }

  return res.data;
}

// ── Sync wrapper (backward compat) ──────────────────────────────────────────

async function callPythonMatchingEngine(materialsData) {
  // Try FastAPI service first
  const healthy = await isServiceHealthy();

  if (healthy) {
    console.log('[PythonBridge] Using FastAPI service (warm models)');

    // Submit job
    const { job_id } = await submitMatchingJob(materialsData);
    console.log(`[PythonBridge] Job ${job_id.slice(0, 8)} submitted, polling...`);

    // Poll until complete
    const deadline = Date.now() + SYNC_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));

      const status = await getJobStatus(job_id);

      if (status.status === 'complete') {
        const matches = status.result?.matches || [];
        console.log(`[PythonBridge] Job complete: ${matches.length} matches`);
        return matches;
      }

      if (status.status === 'failed') {
        throw new Error(`Matching engine failed: ${status.error}`);
      }

      // Still processing — log progress
      if (status.progress % 20 === 0) {
        console.log(`[PythonBridge] Progress: ${status.progress}% — ${status.stage}`);
      }
    }

    throw new Error(`Job timed out after ${SYNC_TIMEOUT_MS / 1000}s`);
  }

  // ── Fallback: child process (legacy) ────────────────────────────────────
  console.warn('[PythonBridge] FastAPI service unavailable — falling back to child process');
  return callPythonMatchingEngineLegacy(materialsData);
}

// ── Legacy child-process bridge (fallback only) ─────────────────────────────

function callPythonMatchingEngineLegacy(materialsData) {
  const { spawn } = require('child_process');
  const TIMEOUT_MS = 600_000;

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

    const pythonBin = process.env.PYTHON_PATH || (process.platform === 'win32' ? 'python' : 'python3');
    const scriptPath = path.join(__dirname, '../python/matching_engine_v4.py');

    try {
      child = spawn(pythonBin, [scriptPath], {
        env: { ...process.env, PYTHONUNBUFFERED: '1' },
      });
    } catch (spawnErr) {
      return settle(reject, new Error(`Failed to spawn Python process: ${spawnErr.message}`));
    }

    let stdout = '';
    let stderr = '';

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

    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => {
      const msg = chunk.toString().trim();
      stderr += msg + '\n';
      if (msg) console.log('[Python]', msg);
    });

    child.on('close', (code) => {
      if (code !== 0) {
        const errSnippet = stderr.slice(-500);
        settle(reject, new Error(
          `Python exited with code ${code}.\nStderr tail:\n${errSnippet || '(empty)'}\nStdout: ${stdout.slice(0, 200) || '(empty)'}`
        ));
        return;
      }

      const firstBracket = stdout.search(/[{[]/);
      if (firstBracket === -1) {
        settle(reject, new Error(`Python exited cleanly but produced no JSON.\nstdout: ${stdout.slice(0, 300)}`));
        return;
      }

      const jsonStr = stdout.slice(firstBracket);
      try {
        const matches = JSON.parse(jsonStr.trim());
        settle(resolve, Array.isArray(matches) ? matches : []);
      } catch (parseErr) {
        settle(reject, new Error(`Failed to parse Python JSON: ${parseErr.message}\nOutput snippet: ${jsonStr.slice(0, 200)}`));
      }
    });

    child.on('error', (err) => {
      settle(reject, new Error(`Failed to spawn Python: ${err.message}`));
    });

    try {
      const payload = JSON.stringify(materialsData);
      child.stdin.write(payload);
      child.stdin.end();
    } catch (writeErr) {
      settle(reject, new Error(`Failed to write to Python stdin: ${writeErr.message}`));
    }
  });
}

module.exports = {
  callPythonMatchingEngine,
  submitMatchingJob,
  getJobStatus,
  isServiceHealthy,
};
