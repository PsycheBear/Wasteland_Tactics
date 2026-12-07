import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import UnitBenchmark from '../components/UnitBenchmark.jsx';

class BenchmarkWorker {
  static instances = [];
  constructor() { this.terminated = false; BenchmarkWorker.instances.push(this); }
  postMessage(message) { this.message = message; }
  terminate() { this.terminated = true; }
}

beforeEach(() => {
  localStorage.clear();
  BenchmarkWorker.instances = [];
  vi.stubGlobal('Worker', BenchmarkWorker);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('benchmark worker and transferred-unit lifecycle', () => {
  it('ignores completed responses from a cancelled worker', () => {
    render(<UnitBenchmark onNavigate={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
    const worker = BenchmarkWorker.instances[0];
    expect(worker.message.config.unit.unitId).toBe('maxson');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel benchmark' }));
    expect(worker.terminated).toBe(true);
    worker.onmessage({ data: { requestId: worker.message.requestId, result: { invalidStaleResult: true } } });
    expect(screen.getByRole('button', { name: 'Run benchmark' })).toBeTruthy();
    expect(screen.getByText('Find the loadout that earns its slot.')).toBeTruthy();
  });
  it('consumes a transferred unit while retaining later edits when the transfer clears', () => {
    const consumed = vi.fn();
    const unit = { id: 'lab-test', unitId: 'preston', stars: 3, row: 0, col: 0, items: ['gauss_rifle'] };
    const { rerender } = render(<UnitBenchmark initialUnit={unit} onInitialUnitConsumed={consumed} />);
    expect(consumed).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Benchmark unit').value).toBe('preston');
    fireEvent.change(screen.getByLabelText('Benchmark unit'), { target: { value: 'danse' } });
    rerender(<UnitBenchmark onInitialUnitConsumed={consumed} />);
    expect(screen.getByLabelText('Benchmark unit').value).toBe('danse');
    expect(JSON.parse(localStorage.getItem('wt_benchmark_v1')).unit.unitId).toBe('danse');
  });
  it('shows cast markers and the highlighted curve for the selected A/B loadout', () => {
    render(<UnitBenchmark />);
    fireEvent.click(screen.getByRole('button', { name: 'Run benchmark' }));
    const worker = BenchmarkWorker.instances[0];
    const series = ['empty', 'current', 'alternate'].map((key, index) => ({
      key, label: ['No equipment', 'Loadout A', 'Loadout B'][index], unit: { unitId: 'maxson', stars: 2, items: [] },
      metrics: { damage: 100, dps: 100 / 30, attacks: 2, casts: 1, firstAttack: 0.5, firstCast: index + 1 },
      timeline: [{ time: 0, cumulativeDamage: 0, dps: 0, ap: 0, apMax: 100, attackSpeed: 1, manaLocked: false }, { time: 30, cumulativeDamage: 100, dps: 100 / 30, ap: 10, apMax: 100, attackSpeed: 1, manaLocked: key === 'alternate' }],
      events: [{ type: 'ability', time: index + 1, label: `Cast ${key}` }], vsCurrent: { absolute: 0, percent: 0 },
    }));
    act(() => worker.onmessage({ data: { requestId: worker.message.requestId, result: { config: worker.message.config, series, ranking: [], sampleTimes: [5, 10, 15, 20, 25, 30], warnings: [] } } }));
    const castMarkers = () => Array.from(document.querySelectorAll('.bench-cast-mark title')).map(title => title.textContent);
    expect(castMarkers()).toEqual(['2s: ability cast in first trial']);
    const selectedStroke = () => document.querySelector('.bench-chart svg path[stroke-width="3"]')?.getAttribute('stroke');
    expect(selectedStroke()).toBe('#d4ad67');
    fireEvent.change(screen.getByLabelText('Inspect benchmark loadout'), { target: { value: 'alternate' } });
    expect(castMarkers()).toEqual(['3s: ability cast in first trial']);
    expect(selectedStroke()).toBe('#62c8df');
  });
});
