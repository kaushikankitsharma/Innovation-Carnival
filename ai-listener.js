/* ai-listener.js – Two local AI pieces, both running in the browser.
   No API key, no account, nothing is uploaded.
   1. LISTENER (Whisper tiny, fallback): used only when Chrome's own Hindi
      speech recognition is missing or fails with a network error.
   2. VOICE (Kokoro-82M, voice hf_beta – Hindi, female, soft and calm):
      the natural human-like voice. Loads in the background after Start
      (first load ~90 MB, then browser-cached). Until it is ready the
      browser voice speaks, so the app is never silent.
   The old MMS Hindi voice (Xenova/mms-tts-hin) is GONE on purpose –
   it is flat and robotic, and it was the main reason the voice sounded
   like a robot. If Kokoro cannot load, the browser's Google Hindi voice
   speaks instead – still far more natural than MMS. */
(function () {
  let transcriberPromise = null;
  let kokoroPromise = null;
  let kokoro = null;
  let kokoroStatus = 'off'; // off | loading | ready | failed
  let modulePromise = null;
  let audioCtx = null;
  let currentSource = null;
  let generation = 0;

  function transformers() {
    modulePromise ||= import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2');
    return modulePromise;
  }

  async function load(onStatus) {
    if (transcriberPromise) return transcriberPromise;
    transcriberPromise = (async () => {
      onStatus?.('AI voice listener is loading for the first time…');
      const { pipeline, env } = await transformers();
      env.allowLocalModels = false;
      const pipe = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny', {
        dtype: 'q8',
        progress_callback: progress => {
          if (progress?.status === 'progress') {
            const value = progress.progress || 0;
            onStatus?.(`AI voice listener downloading… ${Math.min(100, Math.round(value > 1 ? value : value * 100))}%`);
          }
        }
      });
      onStatus?.('AI voice listener is ready. Speak after the beep.');
      return pipe;
    })();
    try { return await transcriberPromise; }
    catch (error) { transcriberPromise = null; throw error; }
  }

  // Kokoro via its own library (kokoro-js 1.2.1, same version the fresh
  // build used with Vite). jsDelivr's +esm endpoint serves the npm package
  // as a browser ES module – no bundler, no install step.
  async function loadVoice(onStatus) {
    if (kokoro) return kokoro;
    if (!kokoroPromise) {
      kokoroPromise = (async () => {
        kokoroStatus = 'loading';
        onStatus?.('Natural AI Hindi voice is preparing in the background…');
        const { KokoroTTS } = await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm');
        const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
          dtype: 'q8',
          device: 'wasm',
        });
        const voices = typeof tts.list_voices === 'function' ? tts.list_voices() : [];
        if (voices.length > 0 && !voices.includes('hf_beta')) {
          throw new Error('Hindi voice hf_beta not in model');
        }
        kokoro = tts;
        kokoroStatus = 'ready';
        onStatus?.('Natural AI Hindi voice is ready.');
        return tts;
      })();
    }
    try { return await kokoroPromise; }
    catch (error) {
      kokoroPromise = null;
      kokoroStatus = 'failed';
      console.warn('Natural AI voice unavailable, using device voice:', error?.message || error);
      throw error;
    }
  }

  function getAudioContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function playPcm(samples, samplingRate) {
    return new Promise((resolve) => {
      const ctx = getAudioContext();
      if (!ctx) return resolve(false);
      const myGen = generation;
      try {
        const buffer = ctx.createBuffer(1, samples.length, samplingRate || 24000);
        buffer.getChannelData(0).set(samples);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        currentSource = source;
        source.onended = () => {
          if (currentSource === source) currentSource = null;
          resolve(myGen === generation);
        };
        source.start();
      } catch (e) {
        resolve(false);
      }
    });
  }

  async function playGenerated(result) {
    if (!result) return false;
    if (result.audio instanceof Float32Array) return playPcm(result.audio, result.sampling_rate || 24000);
    if (result instanceof Float32Array) return playPcm(result, 24000);
    if (typeof result.toBlob === 'function') {
      const blob = await result.toBlob();
      return new Promise((resolve) => {
        const url = URL.createObjectURL(blob);
        const el = new Audio(url);
        el.onended = () => { URL.revokeObjectURL(url); resolve(true); };
        el.onerror = () => { URL.revokeObjectURL(url); resolve(false); };
        el.play().catch(() => { URL.revokeObjectURL(url); resolve(false); });
      });
    }
    return false;
  }

  function record(stream, onStatus) {
    return new Promise((resolve, reject) => {
      if (!window.MediaRecorder) return reject(new Error('recording-not-supported'));
      const chunks = [];
      const recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : undefined });
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => reject(new Error('recording-failed'));
      recorder.onstop = async () => {
        try { resolve(new Blob(chunks, { type: recorder.mimeType })); }
        catch (error) { reject(error); }
      };
      recorder.start();
      onStatus?.('Listening with AI… please speak now.');
      setTimeout(() => recorder.state !== 'inactive' && recorder.stop(), 6500);
    });
  }

  async function to16kMono(blob) {
    const context = new AudioContext();
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    const source = audio.getChannelData(0), ratio = audio.sampleRate / 16000;
    const output = new Float32Array(Math.ceil(source.length / ratio));
    for (let i = 0; i < output.length; i++) {
      const start = Math.floor(i * ratio), end = Math.min(source.length, Math.floor((i + 1) * ratio));
      let total = 0;
      for (let j = start; j < end; j++) total += source[j];
      output[i] = total / Math.max(1, end - start);
    }
    await context.close();
    return output;
  }

  window.AITranscriber = {
    warmup: load,
    warmupVoice: loadVoice,
    neuralVoiceReady: () => kokoroStatus === 'ready',
    neuralStatus: () => kokoroStatus,
    stopNeural: () => {
      generation += 1;
      try { currentSource?.stop(); } catch (e) { /* ignore */ }
      currentSource = null;
    },
    async neuralSpeak(text) {
      if (!kokoro || kokoroStatus !== 'ready' || !text || !text.trim()) return false;
      const myGen = ++generation;
      try {
        // Kokoro's phonemizer handles '?' poorly – strip it only for Kokoro.
        // The browser voice keeps it (question intonation sounds human).
        const clean = text.replace(/\?/g, '').trim();
        // Speak sentence by sentence, with a short pause between them.
        // Kokoro sounds most human in short chunks (~100-200 phonemes);
        // one long sentence rushes and slurs, separate sentences breathe.
        const chunks = clean.split(/(?<=[.!])\s+/).map(s => s.trim()).filter(Boolean);
        for (let i = 0; i < chunks.length; i++) {
          if (myGen !== generation) return true; // a newer speak() took over
          const audio = await kokoro.generate(chunks[i], { voice: 'hf_beta' });
          if (myGen !== generation) return true;
          const played = await playGenerated(audio);
          if (!played) return false;
          if (i < chunks.length - 1) await new Promise(r => setTimeout(r, 350));
        }
        return true;
      } catch (e) {
        console.warn('Natural voice failed for this sentence:', e?.message || e);
        return false;
      }
    },
    async listen(stream, onStatus) {
      const [pipe, blob] = await Promise.all([load(onStatus), record(stream, onStatus)]);
      onStatus?.('Understanding your answer…');
      const result = await pipe(await to16kMono(blob), { language: 'hi', task: 'transcribe' });
      return result.text || '';
    }
  };
})();
