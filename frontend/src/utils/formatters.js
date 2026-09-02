/**
 * Format a confidence score (0–1) as a percentage string.
 */
export function formatScore(score) {
  return `${Math.round((score ?? 0) * 100)}%`;
}

/**
 * Format a number as Indian currency (₹ with L/Cr suffix).
 */
export function formatINR(amount) {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
  if (amount >= 100000)   return `₹${(amount / 100000).toFixed(1)} L`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

/**
 * Truncate text to maxLength with ellipsis.
 */
export function truncate(text, maxLength = 60) {
  if (!text) return '—';
  return text.length > maxLength ? text.slice(0, maxLength) + '…' : text;
}

/**
 * Get action label from action key.
 */
export function getActionLabel(action) {
  const map = {
    auto_merge:    'Auto Merge',
    human_review:  'Human Review',
    keep_separate: 'Keep Separate',
  };
  return map[action] || action;
}

/**
 * Get match layer display name.
 */
export function getLayerLabel(layer) {
  const map = {
    exact:     'Exact',
    fuzzy:     'Fuzzy',
    attribute: 'Attribute',
    semantic:  'Semantic (LLM)',
  };
  return map[layer] || layer || 'Unknown';
}

/**
 * Format ISO date string to readable format.
 */
export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}
