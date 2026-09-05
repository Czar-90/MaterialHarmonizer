import { useState, useCallback } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Hook: handles CSV file selection, drag-drop, upload, and matching trigger
 */
export function useFileUpload({ onSuccess } = {}) {
  const [file, setFile]       = useState(null);
  const [isDragging, setDrag] = useState(false);
  const [phase, setPhase]     = useState('idle'); // idle | uploading | matching | done
  const [error, setError]     = useState(null);

  const isLoading = phase === 'uploading' || phase === 'matching';

  const selectFile = useCallback((f) => {
    if (!f) return;
    if (!f.name.endsWith('.csv')) {
      toast.error('Only .csv files are accepted');
      return;
    }
    setFile(f);
    setError(null);
  }, []);

  const handleDragOver  = useCallback((e) => { e.preventDefault(); setDrag(true); }, []);
  const handleDragLeave = useCallback(() => setDrag(false), []);
  const handleDrop      = useCallback((e) => {
    e.preventDefault();
    setDrag(false);
    selectFile(e.dataTransfer.files[0]);
  }, [selectFile]);

  const upload = useCallback(async () => {
    if (!file) return toast.error('No file selected');

    setError(null);
    setPhase('uploading');

    try {
      const fd = new FormData();
      fd.append('file', file);

      const uploadRes = await axios.post(`${API_URL}/api/upload-materials`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast.success(`${uploadRes.data.count} materials uploaded`);

      setPhase('matching');
      const matchRes = await axios.post(`${API_URL}/api/match-materials`, {
        materials: uploadRes.data.materials
      });
      toast.success(`Found ${matchRes.data.matchCount} potential matches`);

      setPhase('done');
      onSuccess?.(uploadRes.data.materials, matchRes.data.matches);

    } catch (err) {
      const msg = err.response?.data?.error || err.message;
      setError(msg);
      toast.error(msg);
      setPhase('idle');
    }
  }, [file, onSuccess]);

  const reset = useCallback(() => {
    setFile(null);
    setPhase('idle');
    setError(null);
  }, []);

  return {
    file, isDragging, phase, isLoading, error,
    selectFile, handleDragOver, handleDragLeave, handleDrop,
    upload, reset
  };
}
