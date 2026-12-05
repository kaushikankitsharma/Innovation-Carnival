/* app.js – Dawai Bolti Hai v1.9
   Voice-first medicine companion. The golden rule, never broken:
   FIRST speak, THEN listen. If the voice did not play, the app does
   NOT start listening.
   v1.9: Medisafe-style declutter – grey canvas, white cards, one blue.
   Only what the eye needs: the medicine, the answer buttons, one round
   3D SOS button (no caption), the family updates. No version badge,
   no extra labels anywhere.
   Understanding lives in nlu.js (loaded before this file). Voice lives
   in ai-listener.js (Kokoro neural voice) + the browser Hindi voice. */
const NLU = window.DawaiNLU;
const MEDICINES = [
  { id: 'bp', name: 'BP Medicine', hi: 'BP', time: '8:00 AM', purpose: 'This medicine keeps your blood pressure under control.', purposeHi: 'Ye dawa aapke blood pressure ko control mein rakhti hai.' },
  { id: 'sugar', name: 'Sugar Medicine', hi: 'sugar', time: '8:00 PM', purpose: 'This medicine keeps your sugar under control.', purposeHi: 'Ye dawa aapke sugar ko control mein rakhti hai.' },
  { id: 'thyroid', name: 'Thyroid Medicine', hi: 'thyroid', time: '7:00 AM', purpose: 'This medicine keeps your thyroid under control.', purposeHi: 'Ye dawa aapke thyroid ko control mein rakhti hai.' },
];
const $ = s => document.querySelector(s);
let state = fresh();
let timer = null;
let recognition = null;
let busy = false;
let lastQuestion = '';
let micStream = null;
let activeUtterance = null;

function fresh() {
  return {
    started: false, currentId: null, phase: 'idle',
    waitingUntil: null, waitingMinutes: null,
    statuses: Object.fromEntries(MEDICINES.map(m => [m.id, { status: 'pending', at: null }])),
    feed: [], voice: 'Ready', voiceError: '', emergency: false, retries: 0,
    heard: '', understood: '', voiceUsed: '', neuralStatus: 'off',
    sos: null, // { at, source: 'button' | 'voice', heard } – null when no SOS is active
  };
}
const clock = t => new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).format(t || Date.now());
const med = () => MEDICINES.find(m => m.id === state.currentId);
const pending = () => MEDICINES.find(m => state.statuses[m.id].status === 'pending');
const escapeHtml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function summary() {
  if (state.sos) return 'SOS alert — patient needs help.';
  const total = MEDICINES.length;
  const n = Object.values(state.statuses).filter(s => s.status === 'taken').length;
  if (n === total) return 'All medicines taken today.';
  if (state.phase === 'waiting') return `${n} of ${total} taken · Waiting to ask about ${med().name} again.`;
  const p = pending();
  return p ? `${n} of ${total} taken · Next: ${p.name} at ${p.time}.` : `${n} of ${total} taken.`;
}

function render() {
  renderPatient();
  renderFamily();
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.view === ($('#familyView').hidden ? 'patient' : 'family')));
}

const UNDERSTOOD_LABEL = {
  taken: 'Samajh gaya: le li ✓', no: 'Samajh gaya: abhi nahi',
  later: 'Samajh gaya: baad mein', purpose: 'Sawaal: ye goli kis liye hai',
  status: 'Sawaal: kya maine le li?', emergency: 'Emergency — SOS alert sent to family',
  unclear: 'Samajh nahi aaya',
};

// One round SOS button, centred. No caption underneath – everybody
// knows what SOS means. Pressing it alerts the family portal at once.
// Saying "chakkar aa raha hai" or "tabiyat kharab hai" does the same
// through the voice path.
function sosButtonHTML() {
  return `<div class="sos-wrap"><button class="sos-circle" id="sosBtn" aria-label="SOS, help">SOS</button></div>`;
}
function sosActiveHTML() {
  let s = state.sos;
  let how = s.source === 'voice'
    ? (s.heard ? `Patient ne bola: “${escapeHtml(s.heard)}”` : 'Patient ne voice se SOS bheja.')
    : 'SOS button dabaya gaya.';
  return `<div class="emergency sos-active"><strong>SOS alert — family ko bata diya gaya hai.</strong><p>${how} · ${clock(s.at)}</p><div class="sos-actions"><button class="outline" onclick="window.location.href='tel:112'">Call 112</button><button class="outline" id="cancelSos">Cancel SOS</button></div></div>`;
}
function bindSos() {
  if ($('#sosBtn')) $('#sosBtn').onclick = () => triggerSOS('button');
  if ($('#cancelSos')) $('#cancelSos').onclick = () => resolveSOS();
}

function renderPatient() {
  let el = $('#patientView');
  if (!state.started) {
    el.innerHTML = `<h1>Namaste</h1><button class="start" id="start">Start test</button>${state.sos ? sosActiveHTML() : sosButtonHTML()}${demo()}`;
    $('#start').onclick = start;
    bindSos();
    bindDemo();
    return;
  }
  let m = med(), main = '';
  if (state.sos) main = sosActiveHTML();
  else if (state.phase === 'finished') main = `<div class="done"><h2>All medicines taken</h2><button class="text-btn" id="seeFamily">See family updates →</button></div>`;
  else if (m) main = `<h1>${m.name}</h1><p class="med-meta"><i class="medicine-dot ${m.id}"></i>${m.time} · 1 tablet</p>${state.phase === 'waiting' ? waitCard() : ''}<div class="action-row"><button class="text-btn" id="hear" ${busy ? 'disabled' : ''}>Hear again</button><span class="row-sep">·</span><button class="text-btn" id="answer" ${busy ? 'disabled' : ''}>Tap to answer</button></div><div class="answer-grid"><button class="taken" data-answer="taken">Taken ✓</button><button data-answer="no">Not yet</button><button data-answer="later">Later · 10 min</button></div>`;
  else main = `<div class="card"><p>Waiting for the next medicine reminder.</p></div>`;
  el.innerHTML = `<div class="voice-pill ${state.voice === 'Speaking...' ? 'speaking' : state.voice === 'Listening...' ? 'listening' : ''}"><span><i class="dot"></i>${state.voice}</span></div>${state.heard ? `<p class="heard">Heard: “${escapeHtml(state.heard)}” · ${UNDERSTOOD_LABEL[state.understood] || ''}</p>` : ''}${state.voiceError ? `<div class="banner">${state.voiceError}</div>` : ''}${main}${state.sos ? '' : sosButtonHTML()}${demo()}`;
  if ($('#hear')) $('#hear').onclick = () => ask(m, true);
  if ($('#answer')) $('#answer').onclick = () => { if (m && state.phase === 'asking' && !busy) listen(); };
  document.querySelectorAll('[data-answer]').forEach(b => b.onclick = () => reply(b.dataset.answer));
  if ($('#seeFamily')) $('#seeFamily').onclick = () => show('family');
  bindSos();
  bindDemo();
}

function waitCard() {
  let left = Math.max(0, state.waitingUntil - Date.now());
  return `<div class="wait-card"><div class="wait-label">Next reminder in</div><div class="wait-time">${NLU.formatCountdown(left)}</div><div class="wait-sub">I'll ask about ${med().name} again.</div></div>`;
}

function demo() {
  let p = pending();
  const skipMins = state.waitingMinutes || 10;
  return `<div class="demo"><button class="text-btn" id="askSugar" ${!p || busy ? 'disabled' : ''}>Check ${p?.name || 'medicine'} now</button><span class="row-sep">·</span><button class="text-btn" id="skip" ${state.phase !== 'waiting' ? 'disabled' : ''}>Skip ${skipMins}-min wait</button><span class="row-sep">·</span><button class="text-btn" id="reset">Reset</button></div>`;
}
function bindDemo() {
  $('#askSugar')?.addEventListener('click', () => ask(pending()));
  $('#skip')?.addEventListener('click', () => { state.waitingUntil = Date.now(); tick(); });
  $('#reset')?.addEventListener('click', reset);
}

function renderFamily() {
  let el = $('#familyView'), n = Object.values(state.statuses).filter(s => s.status === 'taken').length;
  const total = MEDICINES.length, pct = Math.round((n / total) * 100);
  let sosAlert = '';
  if (state.sos) {
    let s = state.sos;
    let how = s.source === 'voice'
      ? (s.heard ? `Patient ne bola: “${escapeHtml(s.heard)}”` : 'Patient ne voice se SOS bheja.')
      : 'SOS button dabaya gaya.';
    sosAlert = `<div class="emergency sos-alert"><strong>SOS alert — patient ko dikkat hai, turant call karein.</strong><p>${how} · ${clock(s.at)}</p><div class="sos-actions"><button class="outline" onclick="window.location.href='tel:112'">Call 112</button><button class="outline" id="resolveSos">Mark resolved</button></div></div>`;
  }
  el.innerHTML = `<h1>Today's updates</h1>${sosAlert}<div class="card"><div class="summary">${summary()}</div><div class="progress"><i style="width:${pct}%"></i></div><div class="counts"><span>Taken ${n}</span><span>Pending ${total - n}</span></div></div>${MEDICINES.map(m => { let s = state.statuses[m.id], wait = state.phase === 'waiting' && state.currentId === m.id; let label = s.status === 'taken' ? `Taken ✓ ${clock(s.at)}` : wait ? 'Waiting — will ask again' : 'Pending'; return `<div class="medicine-row"><div class="medicine-title"><span><i class="medicine-dot ${m.id}"></i>${m.name}</span><span class="status ${s.status === 'taken' ? 'taken-text' : wait ? 'waiting-text' : 'pending'}">${label}</span></div><p class="med-details">${m.time} · 1 tablet</p></div>`; }).join('')}${state.feed.length ? `${state.feed.map(x => `<div class="feed-row"><span class="medicine-dot" style="background:${x.kind === 'sos' ? 'var(--red)' : 'var(--accent)'}"></span>${x.text}<div class="feed-time">${clock(x.at)}</div></div>`).join('')}` : ''}`;
  if ($('#resolveSos')) $('#resolveSos').onclick = () => resolveSOS();
}

function show(view) { $('#patientView').hidden = view !== 'patient'; $('#familyView').hidden = view !== 'family'; render(); }
document.querySelectorAll('.tab').forEach(b => b.onclick = () => show(b.dataset.view));

// SOS: one button press, or one emergency voice line, alerts the family
// portal at once. It stops any question/wait in progress so the alert
// screen is what the patient sees. A second trigger while one is active
// does nothing – no duplicate alerts.
function triggerSOS(source, heardText) {
  if (state.sos) return;
  if (recognition) { recognition.abort(); recognition = null; }
  stopMicrophone();
  clearInterval(timer);
  try { window.AITranscriber?.stopNeural?.(); } catch (e) { /* ignore */ }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  let now = Date.now();
  state.sos = { at: now, source, heard: heardText || '' };
  state.emergency = true;
  state.phase = 'idle';
  state.voice = 'Ready';
  state.feed.unshift({ text: 'SOS alert — patient needs help. Family alerted.', at: now, kind: 'sos' });
  render();
  speak('Kripya abhi apne doctor ko phone kijiye. Maine aapke parivaar ko bhi bata diya hai.');
}
function resolveSOS() {
  if (!state.sos) return;
  let now = Date.now();
  state.sos = null;
  state.emergency = false;
  state.phase = pending() ? 'idle' : 'finished';
  state.voice = 'Ready';
  state.feed.unshift({ text: 'SOS alert resolved.', at: now, kind: 'info' });
  render();
}

async function ensureMicrophone() {
  if (micStream?.active) return micStream;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('mic-not-supported');
  micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  return micStream;
}

// Stopping the tracks is what actually turns the mic OFF in Chrome
// (the mic dot disappears). Aborting recognition alone does not.
function stopMicrophone() {
  try { micStream?.getTracks?.().forEach(t => t.stop()); } catch (e) { /* ignore */ }
  micStream = null;
}

async function start() {
  state.started = true;
  state.voice = 'Preparing microphone…';
  render();
  try { await ensureMicrophone(); }
  catch {
    state.voice = 'Ready';
    state.voiceError = "Microphone access nahi mili. Chrome ke lock icon se Microphone Allow kijiye, phir page reload kijiye.";
    render();
    return;
  }
  // Warm up in the background. Their long status lines ("AI voice listener
  // is downloading…") must NOT become the main status on screen – the pill
  // shows only Ready / Speaking / Listening, plus a tiny voice label.
  window.AITranscriber?.warmup(() => {}).catch(() => {});
  window.AITranscriber?.warmupVoice(() => {
    state.neuralStatus = window.AITranscriber.neuralStatus();
    render();
  }).catch(() => { state.neuralStatus = window.AITranscriber?.neuralStatus?.() || 'failed'; });
  state.voice = 'Ready';
  render();
  await ask(pending());
}

// FIRST speak, THEN listen. If speak() returns false the app stops here
// and never starts listening – that is the rule, not a bug.
async function ask(m, reask = false, waitMinutes) {
  if (!m || busy) return;
  state.currentId = m.id;
  state.phase = 'asking';
  state.voiceError = '';
  state.heard = '';
  state.understood = '';
  // Direct question, no name, no double greeting – the app asks about
  // the medicine straight away: "Namaste. Kya aapne BP ki dawa le li hai?"
  lastQuestion = reask
    ? `${waitMinutes || 10} minute ho gaye hain. Kya aapne ${m.hi} ki dawa ab le li hai?`
    : `Namaste. Kya aapne ${m.hi} ki dawa le li hai?`;
  render();
  busy = true;
  state.voice = 'Speaking...';
  render();
  let ok = await speak(lastQuestion);
  busy = false;
  if (state.sos) { state.voice = 'Ready'; render(); return; } // SOS pressed while speaking – stay on the alert screen
  if (!ok) {
    state.voice = 'Ready';
    state.voiceError = "Awaaz chal nahi paayi, isliye main abhi sun nahi rahi hoon. Volume check karke 'Hear again' dabaiye.";
    render();
    return;
  }
  await pause(500);
  listen();
}
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

function readyVoices() {
  return new Promise(resolve => {
    if (!('speechSynthesis' in window)) { resolve([]); return; }
    let voices = speechSynthesis.getVoices();
    if (voices.length) { resolve(voices); return; }
    let finish = () => resolve(speechSynthesis.getVoices());
    speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
    setTimeout(finish, 1200);
  });
}

// v1.3 picked the LOCAL macOS voice first (Lekha – flat, robotic) and the
// natural Google Hindi voice last. That is why the voice sounded like a
// robot. Now: Google Hindi first, then any natural/premium/neural Hindi
// voice, then any Hindi voice at all.
function voiceScore(v) {
  const name = (v.name || '').toLowerCase();
  if (!/^hi([-_]|$)/i.test(v.lang || '')) return -1;
  let s = 0;
  if (/google/i.test(name)) s += 100;
  if (/natural|premium|neural/i.test(name)) s += 80;
  if (/heera|hemant|lekha|swara|kavya/i.test(name)) s += 40;
  s += v.localService ? 5 : 10; // a remote natural voice beats a local robot one
  return s;
}
function preferredVoice(voices) {
  return voices.filter(v => /^hi([-_]|$)/i.test(v.lang || '')).sort((a, b) => voiceScore(b) - voiceScore(a))[0] || null;
}

function waitForIdle(timeoutMs = 400) {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  return new Promise(resolve => {
    const start = Date.now();
    const check = () => {
      const synth = window.speechSynthesis;
      if (!synth || (!synth.speaking && !synth.pending) || Date.now() - start > timeoutMs) resolve();
      else setTimeout(check, 25);
    };
    check();
  });
}

function speakBrowserPlan(text, voice) {
  return new Promise(resolve => {
    // Keep the '?' – the rising intonation at the end of a question is
    // what makes it sound human. (Kokoro strips it internally instead.)
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang || 'hi-IN';
    u.voice = voice;
    u.rate = 0.88; // a little slower than normal speech = calmer, clearer
    u.pitch = 1.0;
    u.volume = 1;
    activeUtterance = u; // keep a reference: Chrome drops unreferenced utterances
    let settled = false, started = false;
    const done = ok => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      clearTimeout(startGuard);
      if (activeUtterance === u) activeUtterance = null;
      resolve(ok);
    };
    const startGuard = setTimeout(() => {
      if (!started && !window.speechSynthesis.speaking) {
        try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
        done(false);
      }
    }, 4500);
    const guard = setTimeout(() => {
      try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
      done(started);
    }, 4000 + text.length * 150);
    u.onstart = () => { started = true; };
    u.onend = () => done(true);
    u.onerror = () => done(false);
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    window.speechSynthesis.speak(u);
  });
}

async function speak(text) {
  // 1. Natural AI voice (Kokoro hf_beta) when it is ready.
  if (window.AITranscriber?.neuralVoiceReady()) {
    try {
      const ok = await window.AITranscriber.neuralSpeak(text);
      if (ok) { state.voiceUsed = 'Natural AI voice (Kokoro)'; state.neuralStatus = 'ready'; return true; }
    } catch (e) { /* fall through to the browser voice */ }
  }
  // 2. Browser Hindi voice – Google Hindi first (see preferredVoice).
  if (!('speechSynthesis' in window)) return false;
  const voices = await readyVoices();
  const voice = preferredVoice(voices);
  state.voiceUsed = voice ? voice.name : 'Device Hindi voice';
  state.neuralStatus = window.AITranscriber?.neuralStatus?.() || state.neuralStatus;
  if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
    window.speechSynthesis.cancel();
    await waitForIdle(400); // never start right after cancel() – Chrome swallows it
  }
  if (await speakBrowserPlan(text, voice)) return true;
  // 3. One retry on the same voice – silence is never acceptable.
  await pause(600);
  return speakBrowserPlan(text, voice);
}

async function listenWithAI() {
  try {
    await ensureMicrophone();
    state.voice = 'Switching to AI voice listener…';
    state.voiceError = '';
    render();
    let text = await window.AITranscriber.listen(micStream, status => { state.voice = status; render(); });
    state.voice = 'Thinking…';
    render();
    if (text.trim()) handleHeard(text);
    else retry();
  } catch (error) {
    state.voice = 'Ready';
    state.voiceError = "Voice service connect nahi hua. AI voice listener load nahi ho saka - app ko Google Chrome mein khol kar phir try kijiye.";
    render();
  }
}

function listen() {
  let R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) { listenWithAI(); return; }
  if (recognition) { recognition.abort(); recognition = null; }
  let heard = false, settled = false, r = new R();
  recognition = r;
  r.lang = 'hi-IN';
  r.continuous = false;
  r.interimResults = false;
  r.maxAlternatives = 3;
  state.voice = 'Listening...';
  state.voiceError = '';
  render();
  let fail = error => {
    if (settled) return;
    settled = true;
    recognition = null;
    state.voice = 'Ready';
    if (error === 'not-allowed' || error === 'service-not-allowed') {
      state.voiceError = "Microphone permission nahi mili. Chrome ke address bar ke lock icon se Microphone 'Allow' karke page reload kijiye.";
      render();
      return;
    }
    if (error === 'network') { listenWithAI(); return; }
    retry();
  };
  // Try ALL 3 alternatives Chrome heard, in confidence order – the first
  // one is often a mis-hearing ("haan" as "ha"), the second is right.
  r.onresult = e => {
    if (settled) return;
    heard = true;
    settled = true;
    recognition = null;
    handleHeard(Array.from(e.results[0]).map(a => a.transcript));
  };
  r.onerror = e => fail(e.error);
  r.onend = () => { if (!heard && !settled) fail('no-speech'); };
  try { r.start(); } catch { fail('start-failed'); }
  setTimeout(() => { if (recognition === r && !settled) r.stop(); }, 12000);
}

// `raw` is one transcript, or Chrome's list of up to 3 alternatives.
function handleHeard(raw) {
  state.voice = 'Thinking...';
  render();
  const list = (Array.isArray(raw) ? raw : [raw]).filter(Boolean);
  for (const text of list) {
    const label = NLU.classify(text);
    if (label !== 'unclear') {
      state.heard = text;
      state.understood = label;
      state.retries = 0; // a success resets the retry count for the next question
      applyHeard(label, text);
      return;
    }
  }
  state.heard = list[0] || '';
  state.understood = 'unclear';
  retry();
}

function applyHeard(label, raw) {
  // Emergency first, before anything else: a voice SOS must work even
  // if no medicine is currently being asked about.
  if (label === 'emergency') {
    // Voice SOS: "chakkar aa raha hai" / "tabiyat kharab hai" alerts the
    // family portal exactly like the SOS button does.
    triggerSOS('voice', raw);
    return;
  }
  const m = med();
  if (!m) return;
  if (label === 'purpose') {
    speak(`${m.purposeHi}`).then(() => ask(m));
    return;
  }
  if (label === 'status') {
    const s = state.statuses[m.id];
    speak(s.status === 'taken'
      ? `Haan, aapne ${m.hi} ki dawa ${clock(s.at)} par kha li thi.`
      : `Abhi nahi, aapne ${m.hi} ki dawa abhi tak nahi khaayi hai.`).then(() => ask(m));
    return;
  }
  if (label === 'taken') { reply('taken'); return; }
  // 'no' and 'later' both wait – 'later' may carry its own minutes
  // ("aadhe ghante baad" = 30). Neither updates the family portal.
  reply(label, NLU.minutesOrDefault(raw));
}

function reply(answer, minutes) {
  if (recognition) recognition.abort();
  stopMicrophone(); // the mic closes the moment an answer is understood –
  // it stays closed for the whole wait, and opens again only when the
  // app asks the next question.
  let m = med();
  if (!m) return;
  if (answer === 'taken') {
    let now = Date.now();
    state.statuses[m.id] = { status: 'taken', at: now };
    state.feed.unshift({ text: `${m.name} taken at ${clock(now)}.`, at: now });
    state.currentId = null;
    state.phase = pending() ? 'idle' : 'finished';
    state.waitingUntil = null;
    state.waitingMinutes = null;
    state.retries = 0;
    state.voice = 'Speaking...';
    render();
    speak('Bahut achha. Maine note kar liya hai.').finally(() => { state.voice = 'Ready'; render(); });
    return;
  }
  let mins = minutes || 10;
  state.phase = 'waiting';
  state.waitingMinutes = mins;
  state.waitingUntil = Date.now() + mins * 60000;
  state.voice = 'Speaking...';
  render();
  speak(`Theek hai. Main aapko ${mins} minute mein phir se yaad dilaungi.`).finally(() => { state.voice = 'Ready'; render(); startTimer(); });
}

function retry() {
  if (state.sos) { state.voice = 'Ready'; render(); return; } // SOS is active – stay on the alert screen, do not re-ask
  state.retries++;
  state.voice = 'Ready';
  if (state.retries >= 2) {
    stopMicrophone();
    state.voiceError = state.heard
      ? `Mujhe aapki awaaz saaf sunai nahi di. Maine suna: “${escapeHtml(state.heard)}”. Aap neeche bade buttons se jawab de sakte hain, ya 'Tap to answer' dabakar phir se bol sakte hain.`
      : 'Mujhe aapki awaaz saaf sunai nahi di. Aap neeche bade buttons se jawab de sakte hain.';
    render();
    return;
  }
  speak('Maaf kijiye, mujhe samajh nahi aaya. Kya aapne dawa le li hai? Haan, ya nahi?').then(ok => { if (ok) pause(450).then(listen); });
}

function startTimer() { clearInterval(timer); timer = setInterval(tick, 1000); }
async function tick() {
  if (state.phase === 'waiting' && Date.now() >= state.waitingUntil) {
    clearInterval(timer);
    let m = med();
    state.phase = 'asking';
    state.waitingUntil = null;
    // Mic was closed for the whole wait – open it again BEFORE asking,
    // so the app can hear the answer when it speaks.
    try { await ensureMicrophone(); }
    catch {
      state.voice = 'Ready';
      state.voiceError = "Microphone access nahi mili. Chrome ke lock icon se Microphone Allow kijiye, phir 'Hear again' dabaiye.";
      render();
      return;
    }
    ask(m, true, state.waitingMinutes);
  } else render();
}
function reset() {
  clearInterval(timer);
  stopMicrophone();
  try { window.AITranscriber?.stopNeural?.(); } catch (e) { /* ignore */ }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  state = fresh();
  busy = false;
  render();
}

function voiceReport() { return ''; } // no big status text anywhere on screen
render();
