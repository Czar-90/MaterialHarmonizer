import React, { useState, useCallback } from 'react';
import { useMutation } from 'react-query';
import toast from 'react-hot-toast';
import axios from 'axios';
import { Upload, FileText, CheckCircle, AlertCircle, Loader, Zap, Database, GitMerge } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function UploadForm({ onSuccess }) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile]             = useState(null);
  const [phase, setPhase]           = useState('idle'); // idle | uploading | matching | done

  // ── Upload mutation ───────────────────────────────────────────
  const uploadMutation = useMutation(
    async (formData) => {
      const res = await axios.post(`${API_URL}/api/upload-materials`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return res.data;
    },
    {
      onSuccess: (data) => {
        toast.success(`✅ ${data.count} materials uploaded`);
        setPhase('matching');
        matchMutation.mutate(data.materials);
      },
      onError: (err) => {
        toast.error('Upload failed: ' + (err.response?.data?.error || err.message));
        setPhase('idle');
      }
    }
  );

  // ── Matching mutation ─────────────────────────────────────────
  const matchMutation = useMutation(
    async (materials) => {
      const res = await axios.post(`${API_URL}/api/match-materials`, { materials });
      return res.data;
    },
    {
      onSuccess: (data) => {
        toast.success(`🎯 Found ${data.matchCount} potential matches`);
        setPhase('done');
        // Retrieve the full material list
        axios.get(`${API_URL}/api/materials`).then(r => {
          onSuccess(r.data.materials, data.matches);
        }).catch(() => {
          onSuccess([], data.matches);
        });
      },
      onError: (err) => {
        toast.error('Matching failed: ' + (err.response?.data?.error || err.message));
        setPhase('idle');
      }
    }
  );

  // ── Drag & Drop ───────────────────────────────────────────────
  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped && (dropped.name.endsWith('.csv') || dropped.type.includes('csv'))) {
      setFile(dropped);
    } else {
      toast.error('Please drop a .csv file');
    }
  }, []);

  const handleDragOver  = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = ()  => setIsDragging(false);

  const handleFileSelect = (e) => {
    if (e.target.files[0]) setFile(e.target.files[0]);
  };

  const handleUpload = () => {
    if (!file) return toast.error('No file selected');
    setPhase('uploading');
    const fd = new FormData();
    fd.append('file', file);
    uploadMutation.mutate(fd);
  };

  const isLoading = phase === 'uploading' || phase === 'matching';

  return (
    <div className="max-w-2xl mx-auto animate-slide-up">

      {/* Title */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 shadow-lg mb-4">
          <Database className="w-8 h-8 text-white" />
        </div>
        <h2 className="text-3xl font-black text-gray-900">Upload Material Data</h2>
        <p className="text-gray-500 mt-2">
          Upload a CSV with material codes from multiple CPSEs to start harmonization
        </p>
      </div>

      {/* Drop zone */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-300 cursor-pointer ${
          isDragging
            ? 'border-blue-500 bg-blue-50 scale-[1.02] shadow-lg'
            : file
            ? 'border-green-400 bg-green-50'
            : 'border-gray-300 bg-white hover:border-blue-400 hover:bg-blue-50/40'
        }`}
      >
        {file ? (
          <div className="flex flex-col items-center gap-3">
            <CheckCircle className="w-12 h-12 text-green-500" />
            <div>
              <p className="font-bold text-gray-900 text-lg">{file.name}</p>
              <p className="text-gray-500 text-sm">{(file.size / 1024).toFixed(1)} KB</p>
            </div>
            <button
              onClick={() => setFile(null)}
              className="text-red-500 text-sm hover:underline"
            >
              Remove file
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <Upload className="w-12 h-12 text-gray-400" />
            <div>
              <p className="font-semibold text-gray-700 text-lg">Drag & drop your CSV here</p>
              <p className="text-gray-500 text-sm mt-1">or click to browse files</p>
            </div>
            <input
              id="file-input"
              type="file"
              accept=".csv"
              onChange={handleFileSelect}
              className="hidden"
            />
            <label
              htmlFor="file-input"
              className="btn-primary cursor-pointer inline-block"
            >
              <FileText className="inline w-4 h-4 mr-2 -mt-0.5" />
              Select CSV File
            </label>
          </div>
        )}
      </div>

      {/* CSV Format hint */}
      <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-xl text-sm text-blue-800">
        <p className="font-semibold mb-1">Expected CSV columns:</p>
        <code className="text-xs font-mono text-blue-700">
          Material_Code, Description, CPSE, Specifications, UOM, Qty, Supplier
        </code>
      </div>

      {/* Upload button */}
      {file && !isLoading && (
        <button
          onClick={handleUpload}
          className="btn-primary w-full mt-6 py-3 text-base flex items-center justify-center gap-2"
        >
          <Zap className="w-5 h-5" />
          Upload & Analyze Materials
        </button>
      )}

      {/* Progress phases */}
      {isLoading && (
        <div className="mt-6 space-y-4">
          <PhaseRow
            icon={<Database className="w-5 h-5" />}
            label="Parsing & saving materials…"
            active={phase === 'uploading'}
            done={phase === 'matching' || phase === 'done'}
          />
          <PhaseRow
            icon={<GitMerge className="w-5 h-5" />}
            label="Running 4-layer AI matching engine…"
            active={phase === 'matching'}
            done={phase === 'done'}
          />
          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 progress-indeterminate w-1/3 rounded-full" />
          </div>
        </div>
      )}
    </div>
  );
}

function PhaseRow({ icon, label, active, done }) {
  return (
    <div className={`flex items-center gap-3 p-3 rounded-lg transition-all ${
      active ? 'bg-blue-50 border border-blue-200' :
      done   ? 'bg-green-50 border border-green-200' :
               'bg-gray-50 border border-gray-200 opacity-50'
    }`}>
      <span className={active ? 'text-blue-600 animate-spin' : done ? 'text-green-600' : 'text-gray-400'}>
        {done ? <CheckCircle className="w-5 h-5" /> : active ? <Loader className="w-5 h-5" /> : icon}
      </span>
      <span className={`text-sm font-medium ${active ? 'text-blue-800' : done ? 'text-green-800' : 'text-gray-500'}`}>
        {label}
      </span>
    </div>
  );
}
