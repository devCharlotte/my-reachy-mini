import { enableSound, playSamples } from './sound.mjs';

export function speakable(text) {
  return text
    .replace(/(?:(오전|오후)\s*)?(\d{1,2}):(\d{2})/g, (_, half, h, m) => (half ? half + ' ' : '') + Number(h) + '시' + (Number(m) ? ' ' + Number(m) + '분' : ''))
    .replace(/\s*·\s*/g, ', ')
    .replace(/분예요/g, '분이에요')
    .replace(/!/g, '.');
}

export function koreanVoices(list) {
  const quality = v => {
    if (/natural|neural|premium|자연스러운|고급/i.test(v.name)) return 4;
    if (/enhanced|google|개선/i.test(v.name)) return 3;
    return v.default ? 2 : 1;
  };
  return list.filter(v => /^ko(?:[-_]|$)/i.test(v.lang)).sort((a,b) => quality(b) - quality(a));
}

function synthesisWorker() {
  const base = 'https://huggingface.co/supertone-oss-archive/supertonic-3/resolve/aafc6e32416a594460b32413efc49d7fe4ce6d46/';
  const cdn = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
  let ort, indexer, config;
  const models = {};
  const styles = new Map();

  async function asset(file) {
    const res = await fetch(base + file);
    if (!res.ok) throw Error(file);
    if (file.endsWith('.json')) return res.json();
    const bytes = new Uint8Array(await res.arrayBuffer());
    return ort.InferenceSession.create(bytes, {executionProviders:['wasm']});
  }

  async function load() {
    ort = await import(cdn + 'ort.wasm.min.mjs');
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = cdn;
    config = await asset('onnx/tts.json');
    indexer = await asset('onnx/unicode_indexer.json');
    for (const key of ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder']) {
      models[key] = await asset('onnx/' + key + '.onnx');
    }
  }

  const floats = (values, shape) => new ort.Tensor('float32', Float32Array.from(values), shape);
  const mask = n => floats(new Float32Array(n).fill(1), [1, 1, n]);
  const scalar = value => floats([value], [1]);

  async function synthesize(text, speaker, speed) {
    if (!styles.has(speaker)) {
      const preset = await asset('voice_styles/' + speaker + '.json');
      const tensor = field => floats(field.data.flat(Infinity), field.dims);
      styles.set(speaker, {style_dp: tensor(preset.style_dp), style_ttl: tensor(preset.style_ttl)});
    }
    const {style_dp, style_ttl} = styles.get(speaker);
    const chars = Array.from('<ko>' + text.trim().normalize('NFKD') + '</ko>');
    const ids = BigInt64Array.from(chars, c => BigInt(indexer[c.codePointAt(0)] ?? -1));
    const text_ids = new ort.Tensor('int64', ids, [1, ids.length]);
    const text_mask = mask(ids.length);
    const {duration} = await models.duration_predictor.run({text_ids, text_mask, style_dp});
    const {text_emb} = await models.text_encoder.run({text_ids, text_mask, style_ttl});
    const {sample_rate, base_chunk_size} = config.ae;
    const {chunk_compress_factor, latent_dim} = config.ttl;
    const length = Math.floor(sample_rate * duration.data[0] / speed);
    if (!(length > 0 && length < 35 * sample_rate)) throw Error('Invalid duration');
    const frames = Math.ceil(length / (base_chunk_size * chunk_compress_factor));
    const channels = latent_dim * chunk_compress_factor;
    const noise = new Float32Array(channels * frames);
    for (let i = 0; i < noise.length; i++) {
      noise[i] = Math.cos(Math.random() * Math.PI * 2) * Math.sqrt(-2 * Math.log(1 - Math.random()));
    }
    let latent = floats(noise, [1, channels, frames]);
    const common = {text_emb, style_ttl, text_mask, latent_mask:mask(frames), total_step:scalar(5)};
    for (let i = 0; i < 5; i++) {
      const output = await models.vector_estimator.run({...common, noisy_latent:latent, current_step:scalar(i)});
      latent = output.denoised_latent;
    }
    const {wav_tts} = await models.vocoder.run({latent});
    return wav_tts.data.slice(0, length);
  }

  let ready;
  let latest;
  let running = false;
  self.onmessage = async ({data}) => {
    latest = data;
    if (running) return;
    running = true;
    try {
      ready ??= load();
      await ready;
      while (latest) {
        const job = latest;
        latest = null;
        if (!job.text) continue;
        const samples = await synthesize(job.text, job.speaker, job.speed);
        self.postMessage({id:job.id, samples, rate:config.ae.sample_rate}, [samples.buffer]);
      }
    } catch {
      self.postMessage({failed:true});
    } finally {
      running = false;
    }
  };
}

export function createSpeaker(select, speed, status, onVoice = () => {}) {
  const engine = window.speechSynthesis;
  let available = [];
  let output;
  let worker;
  let serial = 0;
  let timeout;
  let lastText = '';

  function refreshVoices() {
    available = koreanVoices(engine?.getVoices?.() || []);
    if (!select.replaceChildren || typeof Option === 'undefined') return;
    const previous = select.value;
    const named = v => v.name.replace(/한국의/g, '한국어');
    const label = available[0] ? '자동 · ' + named(available[0]) : '브라우저 기본 음성';
    select.replaceChildren(new Option(label, 'auto'));
    for (const v of available) select.add(new Option(named(v), 'voice:' + v.voiceURI));
    for (const id of ['F1', 'F2', 'M1', 'M2']) select.add(new Option('Supertonic 3 · ' + id, id));
    if ([...select.options].some(o => o.value === previous)) select.value = previous;
  }

  function stop() {
    serial++;
    lastText = "";
    clearTimeout(timeout);
    engine?.cancel();
    output?.stop();
    output = null;
    worker?.postMessage({id:serial});
    onVoice(false);
  }

  function systemVoice(text) {
    if (!engine) {
      status.textContent = '이 기기에서 사용할 수 있는 기본 음성이 없어요.';
      return;
    }
    const line = new SpeechSynthesisUtterance(text);
    const id = serial;
    line.lang = 'ko-KR';
    line.rate = Number(speed.value) || .96;
    line.pitch = 1.04;
    line.onstart = () => id === serial && onVoice(true);
    line.onend = line.onerror = () => id === serial && onVoice(false);
    const chosen = available.find(v => select.value === 'voice:' + v.voiceURI) || available[0];
    if (chosen) line.voice = chosen;
    engine.speak(line);
  }

  function unload() {
    worker?.terminate();
    worker = null;
    clearTimeout(timeout);
  }

  function fallback() {
    unload();
    select.value = 'auto';
    status.textContent = '모델을 불러오지 못해 기기 음성으로 전환했어요.';
    if (lastText) systemVoice(lastText);
  }

  function speak(text) {
    stop();
    text = speakable(text);
    lastText = text;
    if (!/^[FM][12]$/.test(select.value)) return systemVoice(text);
    try {
      enableSound();
      if (!worker) {
        const blob = new Blob(['(' + synthesisWorker.toString() + ')()'], {type:'text/javascript'});
        const url = URL.createObjectURL(blob);
        worker = new Worker(url, {type:'module'});
        URL.revokeObjectURL(url);
        worker.onerror = fallback;
        worker.onmessage = ({data}) => {
          if (data.failed) return fallback();
          if (data.id !== serial) return;
          clearTimeout(timeout);
          try {
            output = playSamples(data.samples, data.rate);
            output.onended = () => data.id === serial && onVoice(false);
            onVoice(true);
            status.textContent = 'Supertonic 3 사용 중';
          } catch { fallback(); }
        };
        status.textContent = '음성 모델을 불러오고 있어요. 처음에는 시간이 걸려요.';
      }
      worker.postMessage({id:serial, text, speaker:select.value, speed:Number(speed.value) || .96});
      timeout = setTimeout(fallback, 180000);
    } catch { fallback(); }
  }

  refreshVoices();
  engine?.addEventListener?.('voiceschanged', refreshVoices);
  return {speak, stop, unload};
}
