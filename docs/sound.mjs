let audio;

export function enableSound() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

export function chime() {
  if (!audio || audio.state !== 'running') return;
  for (const [offset, pitch] of [[0, 659], [.18, 880]]) {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    const start = audio.currentTime + offset;
    note.frequency.value = pitch;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(.1, start + .02);
    volume.gain.exponentialRampToValueAtTime(.0001, start + .55);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + .6);
  }
}

export function playSamples(samples, sampleRate) {
  enableSound();
  if (!audio) throw Error('Web Audio unavailable');
  const buffer = audio.createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(audio.destination);
  source.start();
  return source;
}
