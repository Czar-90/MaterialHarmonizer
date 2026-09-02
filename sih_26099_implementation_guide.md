# SIH 26099: COMPLETE IMPLEMENTATION GUIDE
## AI-Driven Material Code Harmonization Platform

**Timeline:** 36 hours (Sept 16-17, 2026)  
**Target:** Working MVP + Dashboard + Export functionality

---

## PART 1: PROJECT ARCHITECTURE

### System Overview
```
┌──────────────────────────────────────────────────────────────┐
│                   FRONTEND (React)                           │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ - CSV Upload Form (Drag & Drop)                         │ │
│  │ - Material List Viewer                                  │ │
│  │ - Match Results Table (with confidence scores)          │ │
│  │ - Validation Workflow (Accept/Reject/Flag)              │ │
│  │ - Analytics Dashboard (stats & charts)                  │ │
│  │ - Export Button (JSON/CSV)                              │ │
│  └─────────────────────────────────────────────────────────┘ │
└────────────────────┬─────────────────────────────────────────┘
                     │ HTTP/REST APIs
┌────────────────────▼─────────────────────────────────────────┐
│                   BACKEND (Node.js)                          │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Routes:                                                 │ │
│  │ - POST /api/upload-materials (CSV processing)           │ │
│  │ - POST /api/match-materials (trigger matching)          │ │
│  │ - GET /api/matches (retrieve results)                   │ │
│  │ - POST /api/validate-match (human approval)             │ │
│  │ - GET /api/export-mapping (generate SAP file)           │ │
│  └─────────────────────────────────────────────────────────┘ │
└────────────────────┬─────────────────────────────────────────┘
                     │ Process Delegation
┌────────────────────▼─────────────────────────────────────────┐
│            MATCHING ENGINE (Python Microservice)             │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ 1. Data Normalization                                   │ │
│  │    - Unit conversion (mm→m→cm)                          │ │
│  │    - Text standardization (uppercase, trim)             │ │
│  │    - Specification extraction                           │ │
│  │                                                         │ │
│  │ 2. Multi-Layer Matching                                 │ │
│  │    - Layer 1: Exact Match (100%)                        │ │
│  │    - Layer 2: Fuzzy String Match (Levenshtein)          │ │
│  │    - Layer 3: Attribute Match (spec comparison)         │ │
│  │    - Layer 4: Semantic Match (LLM via API)              │ │
│  │                                                         │ │
│  │ 3. Result Scoring                                       │ │
│  │    - Confidence: 0.0 to 1.0                             │ │
│  │    - Reason: "Exact match", "90% similar", etc.         │ │
│  │    - Action: Auto-merge, Review, Keep separate          │ │
│  └─────────────────────────────────────────────────────────┘ │
└────────────────────┬─────────────────────────────────────────┘
                     │
┌────────────────────▼─────────────────────────────────────────┐
│              DATABASE (PostgreSQL)                           │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │ Tables:                                                 │ │
│  │ - materials (id, cpse_name, original_code, desc, ...) │ │
│  │ - matches (id, mat1_id, mat2_id, score, status, ...)  │ │
│  │ - standard_codes (proposed_code, approved, ...)        │ │
│  │ - audit_log (who changed what, when)                   │ │
│  └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

---

## PART 2: TECHNOLOGY STACK (EXACT)

### Frontend
```json
{
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "react-query": "^3.39.0",
    "axios": "^1.4.0",
    "tailwindcss": "^3.3.0",
    "recharts": "^2.8.0",
    "react-hot-toast": "^2.4.1",
    "react-table": "^8.9.1"
  },
  "devDependencies": {
    "typescript": "^5.1.0",
    "vite": "^4.4.0"
  }
}
```

### Backend
```json
{
  "dependencies": {
    "express": "^4.18.2",
    "multer": "^1.4.5",
    "csv-parse": "^5.4.0",
    "pg": "^8.11.0",
    "cors": "^2.8.5",
    "dotenv": "^16.3.1",
    "axios": "^1.4.0"
  },
  "devDependencies": {
    "nodemon": "^3.0.1"
  }
}
```

### Python (Matching Engine)
```
fuzzywuzzy==0.18.0
python-Levenshtein==0.21.1
pandas==1.5.3
numpy==1.24.3
scikit-learn==1.3.0
requests==2.31.0
python-dotenv==1.0.0
```

### Database
```
PostgreSQL 14+
(No complex setup needed for MVP)
```

---

## PART 3: BACKEND IMPLEMENTATION

### 3.1 Project Structure
```
backend/
├── server.js              (main Express app)
├── routes/
│   ├── upload.js          (CSV upload)
│   ├── matching.js        (trigger matching)
│   ├── validation.js      (human approval)
│   └── export.js          (export results)
├── controllers/
│   ├── uploadController.js
│   ├── matchingController.js
│   └── exportController.js
├── models/
│   ├── Material.js
│   └── Match.js
├── utils/
│   ├── csvParser.js
│   ├── dataValidator.js
│   └── pythonBridge.js    (calls Python microservice)
├── config/
│   └── database.js
└── .env                   (API keys, DB config)
```

### 3.2 Server Setup (server.js)
```javascript
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// File upload setup
const upload = multer({
  dest: 'uploads/',
  fileFilter: (req, file, cb) => {
    if (file.mimetype !== 'text/csv') {
      return cb(new Error('Only CSV files allowed'));
    }
    cb(null, true);
  }
});

// Routes
app.post('/api/upload-materials', upload.single('file'), async (req, res) => {
  try {
    const filePath = req.file.path;
    // Process CSV (see 3.3)
    const materials = await processCsvFile(filePath);
    
    // Save to database
    const savedMaterials = await saveMaterialsToDB(materials);
    
    res.json({
      success: true,
      count: savedMaterials.length,
      materials: savedMaterials
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/match-materials', async (req, res) => {
  try {
    // Trigger Python matching engine
    const matches = await callPythonMatchingEngine();
    
    // Save matches to DB
    await saveMatchesToDB(matches);
    
    res.json({
      success: true,
      matchCount: matches.length,
      matches: matches
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/matches', async (req, res) => {
  try {
    const { status = 'pending', limit = 50 } = req.query;
    
    // Query matches from DB
    const matches = await getMatchesFromDB({ status, limit });
    
    res.json({
      success: true,
      count: matches.length,
      matches: matches
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/validate-match', async (req, res) => {
  try {
    const { matchId, action, notes } = req.body; // action: 'approve' | 'reject' | 'flag'
    
    // Update match status
    await updateMatchStatus(matchId, action, notes);
    
    res.json({ success: true, message: 'Match validation recorded' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/export-mapping', async (req, res) => {
  try {
    // Generate SAP-ready mapping file
    const exportData = await generateMappingExport();
    
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename=material_mapping.json');
    res.send(exportData);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = app;
```

### 3.3 CSV Processing (utils/csvParser.js)
```javascript
const fs = require('fs');
const { parse } = require('csv-parse');

async function processCsvFile(filePath) {
  return new Promise((resolve, reject) => {
    const materials = [];
    
    fs.createReadStream(filePath)
      .pipe(parse({
        columns: true,  // First row = headers
        skip_empty_lines: true
      }))
      .on('data', (row) => {
        // Normalize the data
        const material = {
          original_code: row['Material_Code']?.trim() || '',
          description: row['Description']?.trim() || '',
          cpse: row['CPSE']?.trim() || 'Unknown',
          specifications: row['Specifications']?.trim() || '',
          uom: row['UOM']?.trim() || 'Piece',
          quantity: parseFloat(row['Qty']) || 0,
          supplier: row['Supplier']?.trim() || '',
          last_procured: row['Last_Procured_Date'] || null
        };
        
        // Validate
        if (material.original_code && material.description) {
          materials.push(material);
        }
      })
      .on('end', () => {
        resolve(materials);
      })
      .on('error', (error) => {
        reject(error);
      });
  });
}

module.exports = { processCsvFile };
```

### 3.4 Database Schema (config/database.js)
```sql
-- Create tables
CREATE TABLE materials (
  id SERIAL PRIMARY KEY,
  original_code VARCHAR(100) NOT NULL,
  cpse VARCHAR(100),
  description TEXT,
  specifications TEXT,
  uom VARCHAR(50),
  quantity NUMERIC,
  supplier VARCHAR(200),
  last_procured DATE,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE matches (
  id SERIAL PRIMARY KEY,
  material1_id INT REFERENCES materials(id),
  material2_id INT REFERENCES materials(id),
  match_score NUMERIC(3,2),  -- 0.00 to 1.00
  match_reason VARCHAR(500),
  status VARCHAR(50) DEFAULT 'pending',  -- pending, approved, rejected, flagged
  proposed_standard_code VARCHAR(100),
  approved_by VARCHAR(100),
  approved_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE audit_log (
  id SERIAL PRIMARY KEY,
  action VARCHAR(200),
  material_id INT REFERENCES materials(id),
  match_id INT REFERENCES matches(id),
  changed_by VARCHAR(100),
  timestamp TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_matches_status ON matches(status);
CREATE INDEX idx_matches_score ON matches(match_score DESC);
```

### 3.5 Python Matching Engine (matching_engine.py)
```python
import pandas as pd
import numpy as np
from fuzzywuzzy import fuzz
from sklearn.preprocessing import StandardScaler
import json
import sys

class MaterialMatcher:
    def __init__(self):
        self.materials = []
        self.matches = []
        
    def normalize_text(self, text):
        """Clean and standardize text"""
        if not text:
            return ""
        return text.upper().strip().replace("-", " ").replace("_", " ")
    
    def normalize_unit(self, value, unit):
        """Convert all units to standard meters/kg"""
        conversion = {
            'mm': 0.001, 'cm': 0.01, 'm': 1.0,
            'gm': 0.001, 'kg': 1.0,
            'ml': 0.001, 'l': 1.0
        }
        try:
            return float(value) * conversion.get(unit.lower(), 1.0)
        except:
            return None
    
    def extract_specs(self, spec_string):
        """Extract numeric values from specification strings"""
        if not spec_string:
            return {}
        
        specs = {}
        # Simple regex to find patterns like "10mm", "5kg", etc.
        import re
        pattern = r'(\d+\.?\d*)\s*(mm|cm|m|kg|gm|ml|l)?'
        matches = re.findall(pattern, spec_string.lower())
        
        for value, unit in matches:
            normalized = self.normalize_unit(float(value), unit)
            if normalized:
                specs[f"{unit}"] = normalized
        
        return specs
    
    def layer1_exact_match(self, mat1, mat2):
        """Layer 1: Check for exact duplicates"""
        if (mat1['code'] == mat2['code'] and 
            mat1['cpse'] != mat2['cpse']):  # Same code, different CPSE
            return 1.0, "Exact duplicate code across CPSEs"
        
        if (self.normalize_text(mat1['desc']) == 
            self.normalize_text(mat2['desc'])):  # Exact description match
            return 0.95, "Exact description match"
        
        return None, None
    
    def layer2_fuzzy_match(self, mat1, mat2):
        """Layer 2: Fuzzy string matching"""
        desc1 = self.normalize_text(mat1['desc'])
        desc2 = self.normalize_text(mat2['desc'])
        
        # Token set ratio handles word order
        score = fuzz.token_set_ratio(desc1, desc2) / 100.0
        
        if score > 0.85:
            return score, f"Fuzzy match: {int(score*100)}% description similarity"
        
        return None, None
    
    def layer3_attribute_match(self, mat1, mat2):
        """Layer 3: Compare specifications"""
        specs1 = self.extract_specs(mat1['specs'])
        specs2 = self.extract_specs(mat2['specs'])
        
        if not specs1 or not specs2:
            return None, None
        
        matches = 0
        total = 0
        
        for key in set(specs1.keys()) & set(specs2.keys()):
            total += 1
            # Allow 5% variance for specifications
            if abs(specs1[key] - specs2[key]) / max(specs1[key], specs2[key]) < 0.05:
                matches += 1
        
        if total > 0:
            score = matches / total
            if score > 0.8:
                return score * 0.9, f"Attribute match: {matches}/{total} specs match"
        
        return None, None
    
    def layer4_semantic_match(self, mat1, mat2):
        """Layer 4: Use LLM for semantic understanding"""
        # Note: This requires OpenAI API key in .env
        import os
        import requests
        
        api_key = os.getenv('OPENAI_API_KEY')
        if not api_key:
            return None, None
        
        prompt = f"""Are these two materials functionally equivalent?
Material 1: {mat1['desc']} ({mat1['specs']})
Material 2: {mat2['desc']} ({mat2['specs']})

Respond with: YES (equivalent) or NO (different) with confidence 0-100."""
        
        try:
            response = requests.post(
                'https://api.openai.com/v1/chat/completions',
                headers={'Authorization': f'Bearer {api_key}'},
                json={
                    'model': 'gpt-3.5-turbo',
                    'messages': [{'role': 'user', 'content': prompt}],
                    'temperature': 0.3
                }
            )
            
            result = response.json()['choices'][0]['message']['content']
            
            if 'YES' in result.upper():
                # Extract confidence
                confidence = 0.85
                if '100' in result:
                    confidence = 1.0
                elif '90' in result:
                    confidence = 0.9
                
                return confidence, f"Semantic match (LLM): {result[:50]}"
            
            return None, None
        except:
            return None, None
    
    def match_materials(self, materials_list):
        """Main matching logic"""
        self.materials = materials_list
        self.matches = []
        
        # For each pair of materials
        for i in range(len(materials_list)):
            for j in range(i + 1, len(materials_list)):
                mat1 = materials_list[i]
                mat2 = materials_list[j]
                
                score = None
                reason = None
                
                # Try each layer sequentially
                for layer_func in [self.layer1_exact_match, 
                                   self.layer2_fuzzy_match,
                                   self.layer3_attribute_match,
                                   self.layer4_semantic_match]:
                    score, reason = layer_func(mat1, mat2)
                    if score is not None:
                        break
                
                # Only record if score > 0.5 (potential match)
                if score and score >= 0.5:
                    match = {
                        'material1_id': mat1['id'],
                        'material2_id': mat2['id'],
                        'material1_code': mat1['code'],
                        'material1_desc': mat1['desc'],
                        'material2_code': mat2['code'],
                        'material2_desc': mat2['desc'],
                        'match_score': round(score, 2),
                        'reason': reason,
                        'action': self.get_action(score)
                    }
                    self.matches.append(match)
        
        # Sort by score (highest first)
        self.matches.sort(key=lambda x: x['match_score'], reverse=True)
        
        return self.matches
    
    def get_action(self, score):
        """Determine action based on confidence score"""
        if score >= 0.90:
            return 'auto_merge'
        elif score >= 0.75:
            return 'human_review'
        else:
            return 'keep_separate'

# Main execution
if __name__ == '__main__':
    # Read materials from stdin (passed from Node.js)
    materials_json = sys.stdin.read()
    materials = json.loads(materials_json)
    
    matcher = MaterialMatcher()
    matches = matcher.match_materials(materials)
    
    # Output results as JSON
    print(json.dumps(matches))
```

### 3.6 Python Bridge (utils/pythonBridge.js)
```javascript
const { spawn } = require('child_process');
const path = require('path');

async function callPythonMatchingEngine(materialsData) {
  return new Promise((resolve, reject) => {
    // Spawn Python process
    const pythonProcess = spawn('python', [
      path.join(__dirname, '../python/matching_engine.py')
    ]);
    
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
    });
    
    pythonProcess.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`Python error: ${errorOutput}`));
      } else {
        try {
          const matches = JSON.parse(output);
          resolve(matches);
        } catch (e) {
          reject(new Error('Failed to parse Python output'));
        }
      }
    });
  });
}

module.exports = { callPythonMatchingEngine };
```

---

## PART 4: FRONTEND IMPLEMENTATION

### 4.1 Project Structure
```
frontend/
├── src/
│   ├── App.jsx
│   ├── components/
│   │   ├── UploadForm.jsx
│   │   ├── MaterialsList.jsx
│   │   ├── MatchResults.jsx
│   │   ├── ValidationDashboard.jsx
│   │   └── AnalyticsDashboard.jsx
│   ├── pages/
│   │   ├── HomePage.jsx
│   │   ├── ResultsPage.jsx
│   │   └── DashboardPage.jsx
│   ├── hooks/
│   │   ├── useMatchingAPI.js
│   │   └── useFileUpload.js
│   ├── utils/
│   │   ├── formatters.js
│   │   └── validators.js
│   └── styles/
│       └── tailwind.config.js
├── index.html
└── vite.config.js
```

### 4.2 Main App (App.jsx)
```jsx
import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from 'react-query';
import Toaster from 'react-hot-toast';
import UploadForm from './components/UploadForm';
import MaterialsList from './components/MaterialsList';
import MatchResults from './components/MatchResults';
import AnalyticsDashboard from './components/AnalyticsDashboard';

const queryClient = new QueryClient();

export default function App() {
  const [currentStep, setCurrentStep] = useState('upload'); // upload -> results -> validation
  const [materials, setMaterials] = useState([]);
  const [matches, setMatches] = useState([]);
  const [stats, setStats] = useState(null);

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
        {/* Header */}
        <header className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg">
          <div className="max-w-7xl mx-auto px-4 py-6">
            <h1 className="text-4xl font-bold">Material Master Harmonization</h1>
            <p className="text-blue-100 mt-2">One Nation, One Material Code</p>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-7xl mx-auto px-4 py-8">
          {currentStep === 'upload' && (
            <UploadForm 
              onSuccess={(uploadedMaterials) => {
                setMaterials(uploadedMaterials);
                setCurrentStep('results');
              }}
            />
          )}

          {currentStep === 'results' && materials.length > 0 && (
            <>
              <AnalyticsDashboard materials={materials} matches={matches} />
              <MatchResults 
                matches={matches}
                onValidate={(matchId, action) => {
                  // Handle validation
                }}
              />
            </>
          )}

          {currentStep === 'validation' && (
            <div className="bg-white rounded-lg shadow-lg p-8">
              <h2 className="text-2xl font-bold mb-6">Validation Workflow</h2>
              <p>Validation interface here</p>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="bg-gray-800 text-white mt-12 py-6">
          <div className="max-w-7xl mx-auto px-4 text-center">
            <p>SIH 2026 | Team: [Your Team Name] | Nirma University</p>
          </div>
        </footer>
      </div>
      
      <Toaster position="top-right" />
    </QueryClientProvider>
  );
}
```

### 4.3 Upload Form (components/UploadForm.jsx)
```jsx
import React, { useState } from 'react';
import { useMutation } from 'react-query';
import toast from 'react-hot-toast';
import { Upload, CheckCircle, AlertCircle } from 'lucide-react';
import axios from 'axios';

export default function UploadForm({ onSuccess }) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile] = useState(null);

  const uploadMutation = useMutation(async (formData) => {
    const response = await axios.post(
      'http://localhost:5000/api/upload-materials',
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' }
      }
    );
    return response.data;
  }, {
    onSuccess: (data) => {
      toast.success(`Successfully uploaded ${data.count} materials`);
      
      // Trigger matching
      triggerMatchingMutation.mutate(data.materials);
    },
    onError: (error) => {
      toast.error('Upload failed: ' + error.message);
    }
  });

  const triggerMatchingMutation = useMutation(async (materials) => {
    const response = await axios.post(
      'http://localhost:5000/api/match-materials',
      { materials }
    );
    return response.data;
  }, {
    onSuccess: (data) => {
      toast.success(`Found ${data.matchCount} potential matches`);
      onSuccess(data.matches);
    }
  });

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile.type === 'text/csv') {
      setFile(droppedFile);
    } else {
      toast.error('Please drop a CSV file');
    }
  };

  const handleFileSelect = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
    }
  };

  const handleUpload = () => {
    if (!file) {
      toast.error('Please select a file');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    uploadMutation.mutate(formData);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div
        onDragOver={() => setIsDragging(true)}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-lg p-12 text-center transition-all ${
          isDragging
            ? 'border-blue-500 bg-blue-50'
            : 'border-gray-300 bg-gray-50 hover:border-blue-400'
        }`}
      >
        <Upload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
        
        <h2 className="text-2xl font-bold text-gray-900 mb-2">
          Upload Material Master Data
        </h2>
        <p className="text-gray-600 mb-4">
          Drag and drop your CSV file here, or click to select
        </p>

        <input
          type="file"
          accept=".csv"
          onChange={handleFileSelect}
          className="hidden"
          id="file-input"
        />

        <label
          htmlFor="file-input"
          className="inline-block bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg cursor-pointer transition-colors"
        >
          Select CSV File
        </label>

        {file && (
          <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
            <div className="flex items-center">
              <CheckCircle className="text-green-600 mr-2" />
              <span className="font-medium text-green-800">{file.name}</span>
            </div>
          </div>
        )}
      </div>

      {file && (
        <button
          onClick={handleUpload}
          disabled={uploadMutation.isLoading}
          className="mt-6 w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white font-bold py-3 px-6 rounded-lg transition-all"
        >
          {uploadMutation.isLoading ? 'Processing...' : 'Upload & Analyze'}
        </button>
      )}

      {uploadMutation.isLoading && (
        <div className="mt-4 text-center">
          <p className="text-gray-600">Analyzing materials...</p>
          <div className="mt-2 h-2 bg-gray-200 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 animate-pulse"></div>
          </div>
        </div>
      )}
    </div>
  );
}
```

### 4.4 Match Results (components/MatchResults.jsx)
```jsx
import React, { useState } from 'react';
import { CheckCircle, AlertCircle, XCircle } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

export default function MatchResults({ matches, onValidate }) {
  const [filter, setFilter] = useState('all'); // all, auto, review, separate

  const handleApprove = async (matchId) => {
    try {
      await axios.post('http://localhost:5000/api/validate-match', {
        matchId,
        action: 'approve'
      });
      toast.success('Match approved');
      onValidate(matchId, 'approve');
    } catch (error) {
      toast.error('Failed to approve');
    }
  };

  const handleReject = async (matchId) => {
    try {
      await axios.post('http://localhost:5000/api/validate-match', {
        matchId,
        action: 'reject'
      });
      toast.success('Match rejected');
      onValidate(matchId, 'reject');
    } catch (error) {
      toast.error('Failed to reject');
    }
  };

  const filteredMatches = matches.filter((m) => {
    if (filter === 'all') return true;
    return m.action === filter;
  });

  return (
    <div className="mt-8">
      <h2 className="text-2xl font-bold mb-4">Match Results</h2>

      {/* Filter Tabs */}
      <div className="flex gap-4 mb-6">
        {['all', 'auto_merge', 'human_review', 'keep_separate'].map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === tab
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
            }`}
          >
            {tab.replace('_', ' ').toUpperCase()}
          </button>
        ))}
      </div>

      {/* Results Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse bg-white rounded-lg shadow">
          <thead>
            <tr className="bg-gray-100">
              <th className="px-4 py-3 text-left font-bold">Material 1</th>
              <th className="px-4 py-3 text-left font-bold">Material 2</th>
              <th className="px-4 py-3 text-left font-bold">Score</th>
              <th className="px-4 py-3 text-left font-bold">Action</th>
              <th className="px-4 py-3 text-left font-bold">Reason</th>
              <th className="px-4 py-3 text-center font-bold">Approve?</th>
            </tr>
          </thead>
          <tbody>
            {filteredMatches.map((match, idx) => (
              <tr key={idx} className="border-t hover:bg-gray-50">
                <td className="px-4 py-3">
                  <div className="font-medium">{match.material1_code}</div>
                  <div className="text-sm text-gray-600">{match.material1_desc}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium">{match.material2_code}</div>
                  <div className="text-sm text-gray-600">{match.material2_desc}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {match.match_score >= 0.90 ? (
                      <CheckCircle className="text-green-600 w-5 h-5" />
                    ) : match.match_score >= 0.75 ? (
                      <AlertCircle className="text-yellow-600 w-5 h-5" />
                    ) : (
                      <XCircle className="text-gray-400 w-5 h-5" />
                    )}
                    <span className="font-bold">{(match.match_score * 100).toFixed(0)}%</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-1 rounded text-sm font-medium ${
                    match.action === 'auto_merge'
                      ? 'bg-green-100 text-green-800'
                      : match.action === 'human_review'
                      ? 'bg-yellow-100 text-yellow-800'
                      : 'bg-gray-100 text-gray-800'
                  }`}>
                    {match.action.replace('_', ' ')}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">
                  {match.reason}
                </td>
                <td className="px-4 py-3 text-center">
                  {match.action === 'human_review' && (
                    <div className="flex gap-2 justify-center">
                      <button
                        onClick={() => handleApprove(match.id)}
                        className="bg-green-500 hover:bg-green-600 text-white px-3 py-1 rounded text-sm"
                      >
                        ✓
                      </button>
                      <button
                        onClick={() => handleReject(match.id)}
                        className="bg-red-500 hover:bg-red-600 text-white px-3 py-1 rounded text-sm"
                      >
                        ✗
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
```

### 4.5 Analytics Dashboard (components/AnalyticsDashboard.jsx)
```jsx
import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { TrendingUp, Package, AlertTriangle } from 'lucide-react';

export default function AnalyticsDashboard({ materials, matches }) {
  const totalMaterials = materials.length;
  const duplicatesFound = matches.filter(m => m.match_score >= 0.90).length;
  const forReview = matches.filter(m => m.match_score >= 0.75 && m.match_score < 0.90).length;
  const potentialSavings = (duplicatesFound * 15000) + (forReview * 5000); // Mock calculation

  const cpseSummary = materials.reduce((acc, mat) => {
    const existing = acc.find(item => item.name === mat.cpse);
    if (existing) {
      existing.count++;
    } else {
      acc.push({ name: mat.cpse, count: 1 });
    }
    return acc;
  }, []);

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
      {/* Card 1: Total Materials */}
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-gray-600 text-sm">Total Materials</p>
            <p className="text-3xl font-bold text-blue-600">{totalMaterials}</p>
          </div>
          <Package className="text-blue-600 w-12 h-12 opacity-20" />
        </div>
      </div>

      {/* Card 2: Duplicates Found */}
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-gray-600 text-sm">Duplicates Detected</p>
            <p className="text-3xl font-bold text-green-600">{duplicatesFound}</p>
          </div>
          <TrendingUp className="text-green-600 w-12 h-12 opacity-20" />
        </div>
      </div>

      {/* Card 3: Potential Savings */}
      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-gray-600 text-sm">Est. Annual Savings</p>
            <p className="text-2xl font-bold text-yellow-600">₹{(potentialSavings / 100000).toFixed(0)}L+</p>
          </div>
          <AlertTriangle className="text-yellow-600 w-12 h-12 opacity-20" />
        </div>
      </div>
    </div>
  );
}
```

---

## PART 5: DEPLOYMENT & TESTING

### 5.1 Quick Start (.env file)
```bash
# Backend
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://user:password@localhost:5432/material_master
OPENAI_API_KEY=sk-...your-api-key

# Frontend
VITE_API_URL=http://localhost:5000
```

### 5.2 Docker Setup (optional for judges)
```dockerfile
# Dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy both backend and frontend
COPY backend ./backend
COPY frontend ./frontend

# Install dependencies
WORKDIR /app/backend
RUN npm install

WORKDIR /app/frontend
RUN npm install && npm run build

EXPOSE 5000 3000

CMD ["node", "/app/backend/server.js"]
```

### 5.3 Testing Script
```bash
#!/bin/bash

# Start backend
cd backend && npm start &

# Wait for backend to start
sleep 3

# Start frontend
cd ../frontend && npm run dev &

echo "Application running at http://localhost:5173"
```

---

## PART 6: WHAT TO SHOW JUDGES (36-Hour Deliverable)

### ✅ Must-Have (15 hours)
- [x] CSV upload with validation
- [x] Material normalization pipeline
- [x] Fuzzy matching algorithm
- [x] Results table with scores
- [x] Export functionality

### ✅ Should-Have (10 hours)
- [x] Interactive validation workflow
- [x] Analytics dashboard
- [x] Color-coded confidence levels
- [x] Audit trail (basic)

### ✅ Nice-to-Have (if time permits, 6 hours)
- [x] LLM semantic layer
- [x] SAP export format
- [x] Multi-language support
- [x] Deployment script

---

## PART 7: SAMPLE CSV FOR TESTING

```csv
Material_Code,Description,CPSE,Specifications,UOM,Qty,Supplier
M-15247-SS,Roller Bearing 10mm Steel,Oil & Gas,"Diameter: 10mm, Width: 5mm",Piece,500,Supplier A
PT-9834-B,Ball Bearing 10mm Bearing,Power,"Size: 10 millimeters, Thickness: 5mm",Unit,450,Supplier B
HE-4521-R,10 mm Steel Bearing,Heavy Eng,"10mm diameter, 5mm wide",Piece,480,Supplier C
ST-2847-X,Steel Plate 50mm,Steel,"Thickness: 50mm, Grade: A36",Kg,1000,Supplier D
ST-2850-Y,Steel Plate 50 Millimeter,Steel,"50mm thick, Grade A36",Kg,950,Supplier D
M-15248-SS,Roller Bearing 12mm,Oil & Gas,"Diameter: 12mm",Piece,300,Supplier A
```

---

## QUICK CHECKLIST FOR ROUND 1:

- [ ] 6-slide PDF presentation ready
- [ ] Tech stack documented
- [ ] Backend API endpoints working
- [ ] Frontend UI responsive
- [ ] Sample CSV for demo
- [ ] Presentation script practiced
- [ ] Export functionality working
- [ ] Team members assigned (who does what in 36 hrs)
- [ ] GitHub repo initialized (for judges)
- [ ] README.md with setup instructions

---

**Good luck! You've got this.** 🚀
