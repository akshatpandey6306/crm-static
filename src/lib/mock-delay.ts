// Mock delay utility to simulate network latency
export function delay(minMs: number = 100, maxMs: number = 300): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  return new Promise(resolve => setTimeout(resolve, ms));
}