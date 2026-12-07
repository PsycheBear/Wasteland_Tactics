import { runUnitBenchmark } from '../systems/unitBenchmark.js';

self.onmessage = ({ data }) => {
  const { requestId, config } = data;
  try {
    const result = runUnitBenchmark(config, { onProgress: progress => self.postMessage({ requestId, progress }) });
    self.postMessage({ requestId, result });
  } catch (error) {
    self.postMessage({ requestId, error: error?.message || 'The equipment benchmark failed.' });
  }
};
