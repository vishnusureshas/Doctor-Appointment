// Minimal, dependency-free Prometheus text exposition (guide §51.3).
// /metrics must sit behind network restriction or a local sidecar in
// production (§51.3) — it is deliberately unauthenticated here like /health.
const requestCounts = new Map<string, number>();
let durationSum = 0;
let durationCount = 0;
const startedAt = Date.now();

export function recordRequest(method: string, status: number): void {
  const key = `${method}\u0000${status}`;
  requestCounts.set(key, (requestCounts.get(key) ?? 0) + 1);
}

export function recordDuration(seconds: number): void {
  durationSum += seconds;
  durationCount += 1;
}

export function metricsText(): string {
  const lines: string[] = [];

  lines.push('# HELP http_requests_total Total HTTP requests processed.');
  lines.push('# TYPE http_requests_total counter');
  for (const [key, value] of requestCounts) {
    const [method, status] = key.split('\u0000');
    lines.push(`http_requests_total{method="${method}",status="${status}"} ${value}`);
  }

  lines.push('# HELP http_request_duration_seconds_total Total time spent serving requests.');
  lines.push('# TYPE http_request_duration_seconds_total counter');
  lines.push(`http_request_duration_seconds_total ${durationSum.toFixed(6)}`);

  lines.push('# HELP http_request_duration_seconds_count Number of requests timed.');
  lines.push('# TYPE http_request_duration_seconds_count counter');
  lines.push(`http_request_duration_seconds_count ${durationCount}`);

  lines.push('# HELP process_uptime_seconds Process uptime in seconds.');
  lines.push('# TYPE process_uptime_seconds gauge');
  lines.push(`process_uptime_seconds ${Math.floor((Date.now() - startedAt) / 1000)}`);

  lines.push('# HELP process_resident_memory_bytes Resident memory size in bytes.');
  lines.push('# TYPE process_resident_memory_bytes gauge');
  lines.push(`process_resident_memory_bytes ${process.memoryUsage().rss}`);

  return `${lines.join('\n')}\n`;
}