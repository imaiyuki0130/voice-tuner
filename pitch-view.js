// Move the viewport independently of the live pitch trace.
export function followPitch(center, midi, elapsed, span = 24, mode = 'edge') {
  if (!Number.isFinite(midi) || !Number.isFinite(elapsed)) return center;
  const distance = midi - center;
  // 'center' keeps the voice close to the middle of the graph; 'edge' only moves when it nears the top or bottom
  const deadBand = mode === 'center' ? .5 : Math.max(2, span * .25);
  if (Math.abs(distance) <= deadBand) return center;
  const target = midi - Math.sign(distance) * deadBand;
  const blend = 1 - Math.exp(-Math.max(0, Math.min(elapsed, .05)) / (mode === 'center' ? .25 : .4));
  return center + (target - center) * blend;
}

// A short time-weighted median rejects momentary octave errors. Only the
// viewport uses this filter; pitch detection, scoring and the trace stay live.
export function createPitchFollower() {
  let samples = [];
  return {
    reset() { samples = []; },
    update(center, midi, elapsed, span = 24, mode = 'edge') {
      if (!Number.isFinite(midi)) { samples = []; return center; }
      const dt = Math.max(0, Math.min(Number.isFinite(elapsed) ? elapsed : 0, .05));
      if (!dt) return center;
      samples.push({midi, duration: dt});
      let total = samples.reduce((sum, s) => sum + s.duration, 0);
      while (total > .18 && samples.length > 1) {
        const removed = Math.min(total - .18, samples[0].duration);
        samples[0].duration -= removed; total -= removed;
        if (samples[0].duration < 1e-8) samples.shift();
      }
      if (total < .12 - 1e-8) return center;
      const sorted = [...samples].sort((a,b) => a.midi - b.midi);
      let weight = 0, median = midi;
      for (const sample of sorted) { weight += sample.duration; if (weight >= total / 2) { median = sample.midi; break; } }
      return followPitch(center, median, dt, span, mode);
    }
  };
}
