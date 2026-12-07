import { vi } from 'vitest';

// jsdom has no GPU. UI tests retain the real accessible board controls; scene
// geometry and character rigs are exercised separately with Babylon NullEngine.
vi.mock('../components/Arena3D.jsx', () => ({ default: () => null }));

// Vitest setup — runs once before the test suite.
// jsdom does not implement HTMLMediaElement.play(); the audio layer calls it
// inside the FO4 fallback path. Stub it so test output stays quiet.
if (typeof window !== 'undefined' && window.HTMLMediaElement) {
  window.HTMLMediaElement.prototype.play = function () {
    return Promise.resolve();
  };
  window.HTMLMediaElement.prototype.pause = function () {};
}
