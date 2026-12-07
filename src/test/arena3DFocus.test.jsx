import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

// This test exercises the real canvas boundary rather than the global jsdom
// renderer stand-in. Unsupported WebGL takes its ordinary fallback path.
const { default: Arena3D } = await vi.importActual('../components/Arena3D.jsx');
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('focuses without scrolling before Babylon-style native pointerdown handlers run', () => {
  vi.stubGlobal('WebGLRenderingContext', undefined);
  vi.stubGlobal('WebGL2RenderingContext', undefined);
  render(<Arena3D />);
  const canvas = screen.getByLabelText(/Animated 3D Wasteland battlefield/);
  const focus = vi.spyOn(canvas, 'focus');
  let focusedBeforeNativeHandler = false;
  const nativePointerDown = () => {
    focusedBeforeNativeHandler = document.activeElement === canvas;
    canvas.focus(); // Babylon InputManager and camera pointer inputs do this.
  };
  canvas.addEventListener('pointerdown', nativePointerDown);
  try {
    fireEvent.pointerDown(canvas, { pointerId: 1, button: 0, clientX: 100, clientY: 100 });
    expect(focus).toHaveBeenNthCalledWith(1, { preventScroll: true });
    expect(focusedBeforeNativeHandler).toBe(true);
    expect(document.activeElement).toBe(canvas);
    expect(canvas.tabIndex).toBe(0);
  } finally {
    canvas.removeEventListener('pointerdown', nativePointerDown);
    focus.mockRestore();
  }
});
