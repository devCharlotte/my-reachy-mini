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

export function speechCommand(text) {
  if (/스트레칭|기지개/.test(text)) return 'stretch';
  if (/물|수분/.test(text)) return 'water';
  if (/자세|어깨/.test(text)) return 'posture';
  if (/멈춰|정지|중지/.test(text)) return 'pause';
  if (/시작|집중/.test(text)) return 'start';
  if (/안녕/.test(text)) return 'voice';
  return null;
}
