async function request(path, options) {
  const res = await fetch(`/api${path}`, options)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export const api = {
  health: () => request('/health'),
  samples: () => request('/samples'),
  stats: () => request('/stats'),
  latestEval: () => request('/eval/latest'),
  recentRuns: () => request('/agent/runs'),
  reviewItems: () => request('/eval/review'),
  saveReview: (body) =>
    request('/eval/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  runAgent: (message) =>
    request('/agent/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    }),
}
