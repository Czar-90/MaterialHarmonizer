import React, { useState, useCallback } from 'react';
import { useMutation } from 'react-query';
import toast from 'react-hot-toast';
import axios from 'axios';
import { Upload, FileText, CheckCircle, Loader, Zap, Database, GitMerge } from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function UploadForm({ onSuccess }) {
  const [isDragging, setIsDragging] = useState(false);
  const [file, setFile]             = useState(null);
  const [phase, setPhase]           = useState('idle');

  const uploadMutation = useMutation(
    async (formData) => {
      const res = await axios.post(`${API_URL}/api/upload-materials`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      return res.data;
    },
    {
      onSuccess: (data) => {
        toast.success(`${data.count} materials uploaded`);
        setPhase('matching');
        matchMutation.mutate(data.materials);
      },
      onError: (err) => {
        toast.error('Upload failed: ' + (err.response?.data?.error || err.message));
        setPhase('idle');
      }
    }
  );

  const matchMutation = useMutation(
    async (materials) => {
      const res = await axios.post(`${API_URL}/api/match-materials`, { materials });
      return res.data;
    },
    {
      onSuccess: (data) => {
        toast.success(`Found ${data.matchCount} potential matches`);
        setPhase('done');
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
  const handleFileSelect = (e) => { if (e.target.files[0]) setFile(e.target.files[0]); };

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
      <div className="text-center mb-10">
        <div
          className="inline-flex items-center justify-center w-14 h-14 rounded-full mb-5"
          style={{ background: 'var(--surface-floating)', border: '1px solid var(--color-slate)' }}
        >
          <Database className="w-6 h-6 text-copper" />
        </div>
        <h2
          className="text-paper-white font-medium"
          style={{ fontSize: 32, letterSpacing: '-0.01em' }}
        >
          Upload Material Data
        </h2>
        <p className="text-fog mt-2" style={{ fontSize: 15 }}>
          Upload a CSV with material codes from multiple CPSEs to start harmonization
        </p>
      </div>

      {/* Drop zone */}
      <div
        id="upload-dropzone"
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => !file && document.getElementById('file-input')?.click()}
        className="relative rounded-xl p-12 text-center cursor-pointer transition-all duration-300"
        style={{
          background: isDragging
            ? 'rgba(42,127,255,0.06)'
            : file
            ? 'rgba(34,197,94,0.05)'
            : 'var(--surface-panel)',
          border: `1px dashed ${
            isDragging
              ? 'var(--color-prism-cyan)'
              : file
              ? 'rgba(34,197,94,0.5)'
              : 'var(--color-slate)'
          }`,
          transform: isDragging ? 'scale(1.01)' : 'scale(1)',
        }}
      >
        {file ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)' }}>
              <CheckCircle className="w-6 h-6" style={{ color: '#4ade80' }} />
            </div>
            <div>
              <p className="font-medium text-paper-white" style={{ fontSize: 16 }}>{file.name}</p>
              <p className="text-fog mt-0.5" style={{ fontSize: 13 }}>{(file.size / 1024).toFixed(1)} KB</p>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); setFile(null); }}
              className="text-steel hover:text-mist transition-colors"
              style={{ fontSize: 13 }}
            >
              Remove file
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ background: 'var(--surface-floating)', border: '1px solid var(--color-slate)' }}>
              <Upload className="w-5 h-5 text-fog" />
            </div>
            <div>
              <p className="text-bone font-medium" style={{ fontSize: 16 }}>
                Drag & drop your CSV here
              </p>
              <p className="text-ash mt-1" style={{ fontSize: 13 }}>or click to browse files</p>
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
              onClick={(e) => e.stopPropagation()}
              className="btn-secondary cursor-pointer"
              style={{ fontSize: 13 }}
            >
              <FileText className="w-3.5 h-3.5" />
              Select CSV File
            </label>
          </div>
        )}
      </div>

      {/* CSV format hint */}
      <div
        className="mt-4 p-4 rounded-lg"
        style={{ background: 'var(--surface-floating)', border: '1px solid var(--color-slate)' }}
      >
        <p className="text-mist font-medium mb-1" style={{ fontSize: 13 }}>Expected CSV columns:</p>
        <code className="text-copper" style={{ fontSize: 12, fontFamily: 'monospace' }}>
          Material_Code, Description, CPSE, Specifications, UOM, Qty, Supplier
        </code>
      </div>

      {/* Upload button */}
      {file && !isLoading && (
        <button
          id="upload-submit-btn"
          onClick={handleUpload}
          className="btn-primary w-full mt-6 justify-center"
          style={{ fontSize: 15, padding: '13px 24px' }}
        >
          <Zap className="w-4 h-4" />
          Upload & Analyze Materials
        </button>
      )}

      {/* Progress */}
      {isLoading && (
        <div className="mt-6 space-y-3">
          <PhaseRow
            icon={<Database className="w-4 h-4" />}
            label="Parsing & saving materials…"
            active={phase === 'uploading'}
            done={phase === 'matching' || phase === 'done'}
          />
          <PhaseRow
            icon={<GitMerge className="w-4 h-4" />}
            label="Running 4-layer AI matching engine…"
            active={phase === 'matching'}
            done={phase === 'done'}
          />
          {/* Progress bar */}
          <div
            className="h-1 rounded-full overflow-hidden"
            style={{ background: 'var(--color-graphite)' }}
          >
            <div
              className="h-full rounded-full progress-indeterminate w-1/3"
              style={{ background: 'linear-gradient(90deg, var(--color-prism-cyan), var(--color-copper))' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PhaseRow({ icon, label, active, done }) {
  return (
    <div
      className="flex items-center gap-3 p-3 rounded-lg transition-all"
      style={{
        background: active
          ? 'rgba(42,127,255,0.06)'
          : done
          ? 'rgba(34,197,94,0.05)'
          : 'var(--surface-panel)',
        border: `1px solid ${
          active ? 'rgba(42,127,255,0.3)' : done ? 'rgba(34,197,94,0.25)' : 'var(--color-graphite)'
        }`,
        opacity: !active && !done ? 0.45 : 1,
      }}
    >
      <span style={{ color: active ? 'var(--color-prism-cyan)' : done ? '#4ade80' : 'var(--color-ash)' }}
        className={active ? 'animate-spin' : ''}>
        {done ? <CheckCircle className="w-4 h-4" /> : active ? <Loader className="w-4 h-4" /> : icon}
      </span>
      <span
        className="font-medium"
        style={{
          fontSize: 14,
          color: active ? 'var(--color-silver)' : done ? '#4ade80' : 'var(--color-ash)',
        }}
      >
        {label}
      </span>
    </div>
  );
}
