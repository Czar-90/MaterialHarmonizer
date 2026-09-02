import { useMutation, useQuery, useQueryClient } from 'react-query';
import axios from 'axios';
import toast from 'react-hot-toast';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const api = axios.create({ baseURL: API_URL });

/**
 * Hook: fetch all matches with optional status filter
 */
export function useMatches(status = 'all') {
  return useQuery(['matches', status], async () => {
    const url = status === 'all' ? '/api/matches' : `/api/matches?status=${status}`;
    const res = await api.get(url);
    return res.data.matches || [];
  }, {
    staleTime: 10000,
    onError: (err) => toast.error('Failed to load matches: ' + err.message)
  });
}

/**
 * Hook: validate a match (approve / reject / flag)
 */
export function useValidateMatch() {
  const qc = useQueryClient();
  return useMutation(
    async ({ matchId, action, notes, approvedBy }) => {
      const res = await api.post('/api/validate-match', { matchId, action, notes, approvedBy });
      return res.data;
    },
    {
      onSuccess: () => {
        qc.invalidateQueries('matches');
      },
      onError: (err) => {
        toast.error('Validation failed: ' + (err.response?.data?.error || err.message));
      }
    }
  );
}

/**
 * Hook: get stats for the dashboard
 */
export function useStats() {
  return useQuery('stats', async () => {
    const res = await api.get('/api/stats');
    return res.data.stats;
  }, {
    staleTime: 15000,
    onError: () => {} // Silently fail if no data
  });
}

/**
 * Hook: trigger matching engine
 */
export function useRunMatching() {
  const qc = useQueryClient();
  return useMutation(
    async (materials) => {
      const res = await api.post('/api/match-materials', { materials });
      return res.data;
    },
    {
      onSuccess: (data) => {
        toast.success(`Found ${data.matchCount} matches`);
        qc.invalidateQueries('matches');
        qc.invalidateQueries('stats');
      },
      onError: (err) => {
        toast.error('Matching failed: ' + (err.response?.data?.error || err.message));
      }
    }
  );
}
