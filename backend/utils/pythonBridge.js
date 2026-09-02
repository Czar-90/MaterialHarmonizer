const { spawn } = require('child_process');
const path = require('path');

/**
 * Call the Python matching engine as a child process.
 * Sends materials as JSON via stdin, receives matches as JSON via stdout.
 */
async function callPythonMatchingEngine(materialsData) {
  return new Promise((resolve, reject) => {
    const pythonExecutable = process.env.PYTHON_PATH || 'python3';
    const scriptPath = path.join(__dirname, '../python/matching_engine.py');

    const pythonProcess = spawn(pythonExecutable, [scriptPath], {
      env: { ...process.env }
    });

    let output = '';
    let errorOutput = '';

    // Send materials as JSON to Python stdin
    pythonProcess.stdin.write(JSON.stringify(materialsData));
    pythonProcess.stdin.end();

    pythonProcess.stdout.on('data', (data) => {
      output += data.toString();
    });

    pythonProcess.stderr.on('data', (data) => {
      errorOutput += data.toString();
      // Log stderr as info (Python warnings, progress logs)
      console.log('[Python]', data.toString().trim());
    });

    pythonProcess.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Python process exited with code ${code}: ${errorOutput}`));
      } else {
        try {
          // Find first valid JSON line
          const lines = output.trim().split('\n');
          const jsonLine = lines.find(l => l.trim().startsWith('['));
          if (!jsonLine) {
            reject(new Error('No valid JSON array found in Python output'));
            return;
          }
          const matches = JSON.parse(jsonLine);
          resolve(matches);
        } catch (e) {
          reject(new Error(`Failed to parse Python output: ${e.message}\nOutput: ${output.slice(0, 200)}`));
        }
      }
    });

    pythonProcess.on('error', (err) => {
      reject(new Error(`Failed to spawn Python process: ${err.message}`));
    });

    // Timeout after 5 minutes
    setTimeout(() => {
      pythonProcess.kill();
      reject(new Error('Python matching engine timed out after 5 minutes'));
    }, 5 * 60 * 1000);
  });
}

module.exports = { callPythonMatchingEngine };
