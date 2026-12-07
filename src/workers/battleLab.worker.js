import { runBattleBatch } from '../systems/battleLab.js';

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ result: runBattleBatch(data.blue, data.red, data.options) });
  } catch (error) {
    self.postMessage({ error: error.message || 'The simulation could not finish.' });
  }
};
