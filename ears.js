// Vorm - the mimic's ears: your microphone, when you start and stop talking, how loud,
// and (where the headset can do it) the actual words, then what they mean.
// Words come from the browser's own speech recognition if it has one (desktop Chrome),
// otherwise from a small Whisper model that runs on the headset itself (downloaded once, ~40 MB).
// Only the meaning (greeting, insult, accusation...) is ever sent to other players, never your words.
(function (V) {
  'use strict';

  // ---------- understanding what was said
  const W = (list) => new RegExp('\\b(?:' + list.join('|') + ')\\b', 'i');
  const SEVERE = [
    W(['f+u+c+k+\\w*', 'fk+', 'fck\\w*', 'motherf\\w*', 'sh+i+t+\\w*', 'bullshit', 'b+i+t+c+h+\\w*', 'bastards?', 'ass ?holes?', 'dick ?heads?', 'dicks?', 'cunts?', 'pricks?', 'piss off', 'wankers?', 'twats?', 'sluts?', 'whores?', 'cocks?', 'stfu', 'dumb ?ass\\w*']),
    // slurs: matched by stem so variants are caught too
    /\bn+[i1!]+g{2,}(?:a|ah|uh|er|ers|as|az)?s?\b/i, /\bf+[a@4]+g+(?:ot|it|s)?s?\b/i, /\bretard\w*/i, /\btrann(?:y|ies)\b/i,
    /\bk[i1]kes?\b/i, /\bsp[i1]cs?\b/i, /\bch[i1]nks?\b/i, /\bwetbacks?\b/i, /\bbeaners?\b/i, /\bgooks?\b/i, /\b(?:rag|towel)heads?\b/i, /\bdykes?\b/i,
    // threats and harassment
    W(['kill (?:your ?self|urself)', 'kys', 'go die', 'hope (?:you|u) die', "i(?:'?ll| will|'?m gonna| am going to) kill (?:you|u)", 'neck (?:your ?self|urself)', 'end (?:your ?self|urself)', 'rape\\w*', 'nudes?']),
    /\w\*{2,}\w*/, // bleeped words like f**k
  ];
  const MILD = W(['shut up', 'shut it', 'stupid', 'idiots?', 'dumb', 'morons?', 'losers?', '(?:you|u) suck', 'trash', 'garbage', 'ugly', 'hate (?:you|u)', 'go away', 'get lost', 'freaks?', 'weirdos?', 'crap', 'wtf', 'screw (?:you|u)', 'jerks?', 'nobody likes (?:you|u)', 'annoying', 'pathetic', 'disgusting', 'creep']);
  const INTENTS = {
    accuse: W(['mimics?', 'not (?:a )?human', 'not real', 'not (?:a )?real (?:player|person|vorm)', 'not a (?:real )?(?:player|person)', 'impost[eo]rs?', 'fake', 'sus', 'monster', "that'?s not \\w+", 'not a player', 'is a bot', 'a bot']),
    greet: W(['hi', 'hello', 'hey', 'yo', 'sup', "what'?s up", 'howdy', 'hiya', 'heya', 'greetings']),
    identity: W(['who are (?:you|u)', "what'?s your name", 'what is your name', 'are (?:you|u) real', 'are (?:you|u) human', 'who is that', "who'?s that", 'are (?:you|u) a player', 'who even are']),
    command: W(['come here', 'follow me', 'come on', 'over here', 'this way', "let'?s go", 'go away from', 'move']),
    where: W(['where are (?:you|u)', 'where is every(?:one|body)', "where'?d (?:you|u) go", 'where did (?:you|u) go']),
    wait: W(['wait', 'hold on', 'stop', 'stay']),
    look: W(['look', 'what is that', "what'?s that", '(?:do|can|did) (?:you|u) see', 'see that', 'over there', 'behind (?:you|u)']),
    laugh: W(['ha(?:ha)+', 'lol', 'lmao', 'he(?:he)+', 'funny']),
    ack: W(['yes', 'yeah', 'yep', 'ok', 'okay', 'sure', 'no', 'nope', 'nah', 'fine', 'cool']),
    yes: W(['yes', 'yeah', 'yea', 'yep', 'yup', 'ya', 'ok', 'okay', 'sure', 'alright', 'of course', 'definitely', 'bet', 'why not', 'sounds good', 'i guess', 'totally', 'absolutely']),
    no: W(['no', 'nope', 'nah', 'never', 'no way', 'not really', "i don'?t want to", 'maybe later', 'not now']),
    bye: W(['bye', 'goodbye', 'see (?:you|ya)', 'later', "i'?m leaving", "i'?m gonna go", 'gotta go']),
    heardthat: W(['did (?:you|u) hear (?:that|it|something)', '(?:you|u) hear (?:that|it)', 'did (?:you|u) see (?:that|it)', 'what was that']),
    place_door: W(['door', 'exit', 'way out', 'hatch']),
    place_task: W(['dreidels?', 'valves?', 'fish', 'bucket', 'last one']),
    thanks: W(['thanks?', 'thank (?:you|u)', 'ty', 'thx', 'appreciate it']),
    compliment: W(['(?:i )?like your', 'love your', 'nice (?:color|colour|name|one)', 'cool', 'awesome', "you'?re (?:cool|nice|funny|good)", 'good job', 'well done', 'nice']),
    scared: W(['scared', 'scary', 'creepy', 'afraid', 'spooky', 'terrified', 'freaking me out', 'freaky']),
    joke: W(['jokes?', 'say something funny', 'make (?:me|us) laugh', 'tell (?:me|us) something funny', 'be funny', 'tell (?:me |us )?(?:a |another )(?:jock|choke|joe|joak)']),
    joke_again: W(['another one', 'another joke', 'one more', 'try again', 'not funny', "wasn'?t funny", 'better one', 'that was bad', 'tell me more']),
    help: W(['help me', 'help us', 'need help', 'can you help', 'could you help']),
    location: W(['where are we', 'where am i', 'what level', 'what is this place', "what'?s this place", 'what map']),
    listening: W(['are you listening', 'are you paying attention', 'listen to me', 'can you understand me']),
    status: W(['what is happening', "what'?s going on", 'what happened', 'what is going on']),
    repeat: W(['say that again', 'repeat that', 'what did you say', 'say it again', 'come again']),
    
    quiet: W(['be quiet', 'shush', 'shh+', 'hush', 'stop talking', 'quiet']),
    question: /^(?:what|why(?! not)|how|when|where|who|which|do|does|did|are|is|can|could|will|would|have|has|should|was|were|am)\b/i,
    whq: /^(?:what|why(?! not)|how|when|where|who|which|whose)\b/i,
    ynq: /^(?:do|does|did|are|is|can|could|will|would|have|has|should|was|were|am|wanna|want)\b/i,
    why: /^why(?! not)\b/i,
    prompt: /^(?:what|huh|wha|hm+|what is it|what happened|tell me|go on|what what)$/i,
    howareyou: W(['how are (?:you|u)', "how'?s it going", 'how (?:are )?(?:you|u) doing', 'how have (?:you|u) been', '(?:you|u) good', 'are (?:you|u) (?:ok|okay|alright|good|fine)', "what'?s wrong", "you'?re? okay"]),
    doing: W(['what are (?:you|u) doing', 'what (?:you|u) doing', 'wyd', 'what are (?:you|u) up to']),
    hear: W(['can (?:you|u) hear me', 'are (?:you|u) there', 'any ?(?:one|body) there', 'is (?:any|some) ?(?:one|body) there', 'mic check', 'do (?:you|u) have a mic']),
    leave: W(['go away', 'get lost', 'leave (?:me )?alone', 'leave', 'get away from me', 'back off', 'stop following me', 'stay away']),
    prove: W(['prove it', "prove (?:you|u)'?r?e? not", 'say something', 'what did i (?:just )?say', "what'?s my name", 'what is my name', 'repeat after me']),
    mean: W(['what do (?:you|u) mean', 'what does that mean', 'meaning', 'explain', 'that makes no sense', "doesn'?t make sense"]),
    // things the mimic has its own odd lines for
    pickle: W(['pickles?']), rory: W(['rory']), claude: W(['claude']), gilla: W(['gilla', 'gorillas?', 'monkeys?']),
    code: W(['code', 'coding', 'coder', 'programm\\w*', 'scripts?', 'scripting']),
    games: W(['lethal', 'lethal company', 'lethal ape', 'gorilla tag', 'gtag', 'another game', 'other game', 'after this', 'play something else']),
    sorry: W(['sorry', 'my bad', 'apologi[sz]e']),
    you: W(['you', 'u', 'your', 'ya', 'yours', 'yourself']),
  };

  // names are written in Cyrillic (ВОРМ123) but speech comes back in Latin letters (vorm123)
  const CYR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
  const latin = (n) => String(n || '').toLowerCase().replace(/[а-яё]/g, (c) => CYR[c] || '').replace(/[^a-z0-9]/g, '');
  function understand(text, extraNames) {
    const t = ' ' + String(text || '').normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
      .replace(/[^\w\s'*@!1а-яё]/g, ' ').replace(/\b(?:mimick|mimmic|mimicck)\b/g, 'mimic')
      .replace(/\bwhere(?:re|r)\b/g, 'where are').replace(/(\w)\1{3,}/g, '$1$1')
      .replace(/\s+/g, ' ').trim() + ' ';
    const intents = [];
    let sev = 0;
    for (const re of SEVERE) if (re.test(t)) { sev = 2; break; }
    if (!sev && MILD.test(t)) sev = 1;
    for (const [k, re] of Object.entries(INTENTS)) if (re.test(t.trim())) intents.push(k);
    const add = k => { if (!intents.includes(k)) intents.push(k); };
    const remove = k => { const i = intents.indexOf(k); if (i >= 0) intents.splice(i, 1); };
    if (/\b(?:do not|don't|stop|quit|no more) (?:tell(?:ing)? )?(?:me )?(?:a |any )?jokes?\b/.test(t)) { remove('joke');remove('joke_again');add('quiet'); }
    if (/\b(?:can you|could you|please|just) say something\b/.test(t)) add('hear');
    // Commands and questions must be distinguished from mentions or negated commands.
    if (/\b(?:do not|don't|stop|quit) (?:following|follow|coming|come|chasing|chase)(?: me| us)?\b/.test(t)) { add('leave'); remove('command'); }
    if (/\b(?:wait for me|wait up|hold up|give me a second|stay here|hang on)\b/.test(t)) { add('wait'); remove('command'); }
    if (/\b(?:can you|could you|will you|would you|please) (?:come|follow|walk|run|jump|move)\b/.test(t)) add('command');
    if (/\b(?:come (?:with me|with us|back|closer|to me)|catch up|walk with (?:me|us)|run with (?:me|us)|follow (?:us|me))\b/.test(t) && !intents.includes('leave')) add('command');
    if (/\b(?:jump|hop)(?: up| with me)?\b/.test(t) && !/\b(?:don't|do not|stop) jump\b/.test(t)) add('jump');
    if (/\b(?:turn around|look at me|face me)\b/.test(t)) add('face');
    if (/\b(?:where (?:is|are|was)|where's|where do|find|show me|take me to|how (?:do|can) (?:we|i) (?:get|go))\b/.test(t)) add('locate');
    if (/\b(?:are you (?:the |a )?mimic|you're (?:the |a )?mimic|you are (?:the |a )?mimic|you(?:'re| are) (?:fake|a bot|not real)|i think you're (?:a |the )?mimic)\b/.test(t)) add('direct_accuse');
    else if (intents.includes('accuse')) { remove('accuse'); add('mention_mimic'); }
    if (/\b(?:i am|i'm|im) (?:not|no) (?:a |the )?mimic\b/.test(t)) { remove('direct_accuse'); remove('accuse'); add('mention_mimic'); }
    if (/\b(?:can you speak|can you talk|answer me|are you listening|can you hear (?:me|us)|do you hear (?:me|us)|hello can you hear|can you understand me)\b/.test(t)) add('hear');
    if (/\b(?:where are you|where'd you go|where did you go|are you here)\b/.test(t)) add('where');
    if (/\b(?:what(?:'s| is) (?:your|my) name|who are you)\b/.test(t)) { add('identity'); remove('prove'); }
    if (/\b(?:what did i (?:just )?say|repeat (?:what i said|after me))\b/.test(t)) add('prove');
    if (/\b(?:thank you|thanks|appreciate it)\b/.test(t)) add('thanks');
    if (/\b(?:do you (?:want to|wanna)|wanna|want to) (?:play|join|go|come|hang out)\b/.test(t)) add('invite_game');
    if (/^(?:um |uh |hey |yo |okay |ok |well |so )*(?:what|why|how|where|who|which|do|does|did|are|is|can|could|will|would|have|has|should)\b/.test(t.trim())) add('question');
    // names: the first one is the Mimic's (it wears a player's name), the rest are other players'
    if (extraNames) {
      const words = t.replace(/[а-яё]/g, c => CYR[c] || '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
      const keys = extraNames.map(latin);
      keys.forEach((k, i) => {
        if (!k || k.length < 3) return;
        const letters = k.replace(/[0-9]+$/, ''); // "vorm" for "vorm123", if no one else's name starts the same
        const uniq = letters.length >= 3 && keys.filter((o) => o.replace(/[0-9]+$/, '') === letters).length === 1;
        const hit = words.includes(k) || words.some((word, j) => word + (words[j + 1] || '') === k) || (uniq && words.includes(letters));
        if (!hit) return;
        if (i === 0 && keys.filter(o => o === k).length === 1) add('name');
        else if (k === keys[0]) add('ambiguous_name');
        else add('othername');
      });
    }
    return { sev, intents, text: t.trim() };
  }

  // Whisper on the device, in a worker so the headset never stutters while it listens
  const WORKER = `
let pipe = null;
// a copy next to the game first (see README: works when the CDNs are blocked), then the CDNs
const CDN = ['https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js', 'https://unpkg.com/@xenova/transformers@2.17.2/dist/transformers.min.js'];
async function load(base) {
  const SRC = [base + 'whisper/transformers.min.js'].concat(CDN);
  for (const s of SRC) {
    try {
      const T = await import(s);
      T.env.allowLocalModels = true; T.env.allowRemoteModels = true; T.env.localModelPath = base + 'whisper/models/';
      try { T.env.backends.onnx.wasm.wasmPaths = s.slice(0,s.lastIndexOf('/')+1); } catch (e) {}
      try { T.env.backends.onnx.wasm.numThreads = 1; } catch (e) {}
      pipe = await T.pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { quantized: true,
        progress_callback: (p) => { if (p && p.status === 'progress') postMessage({ type: 'progress', p: p.progress || 0 }); } });
      postMessage({ type: 'ready' });
      return;
    } catch (e) { postMessage({ type: 'warn', msg: String(e && e.message || e) }); }
  }
  postMessage({ type: 'fail' });
}
self.onmessage = async (e) => {
  const d = e.data;
  if (d.type === 'load') load(d.base || '');
  else if (d.type === 'asr') {
    if (!pipe) { postMessage({ type: 'text', id: d.id, text: '' }); return; }
    try { const out = await pipe(d.audio, { return_timestamps: false }); postMessage({ type: 'text', id: d.id, text: (out && out.text) || '' }); }
    catch (err) { postMessage({ type: 'inferenceError', id: d.id, msg:String(err) }); }
  }
};`;

  class Ears {
    constructor() {
      this.mode = 'off';         // off | voice (hears you talk) | words (understands what you say)
      this.status = 'Microphone off';
      this.talking = false; this.level = 0; this.floor = 0.004;
      this.events = [];          // finished things you said: {seq, t, dur, peak, sev, intents, text}
      this.seq = 0; this.muteUntil = 0; this.names = []; this.enabled = true;
      this.srMiss = 0; this.asrJobs = []; this.asrBusy = null; this.context = null; this.lastTick = 0;
    }

    // ask for the microphone early (on the black loading screen)
    async request() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { this.status = 'No microphone on this browser'; return false; }
      try {
        let expired=false,timer;
        const opening=navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
        opening.then(stream=>{ if(expired) stream.getTracks().forEach(t=>t.stop()); },()=>{});
        try { this.stream = await Promise.race([opening,new Promise((_,reject)=>{ timer=setTimeout(()=>{expired=true;reject(new Error('timeout'));},20000); })]); }
        finally { clearTimeout(timer); }
        this.stream.getAudioTracks().forEach(track=>track.enabled=this.enabled);
        this.status = 'Microphone ready';
        return true;
      } catch (e) { this.status = 'Microphone blocked'; return false; }
    }

    async reconnect(ctx) {
      if (!this.enabled || this.opening || !ctx) return false;
      this.opening=true;
      try {
        if (!this.stream?.getAudioTracks().some(t=>t.readyState==='live')) {
          if (!await this.request() || !this.enabled) return false;
        }
        if (!this.ctx) this.attach(ctx);
        else {
          this.src.disconnect(); this.src=ctx.createMediaStreamSource(this.stream);
          this.src.connect(this.hp); this.clearConversation(); this.setEnabled(true);
        }
        return true;
      } finally { this.opening=false; }
    }
    attach(ctx) {
      if (!this.stream || this.ctx) return;
      this.ctx = ctx;
      const src = (this.src = ctx.createMediaStreamSource(this.stream));
      const hp = this.hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120;
      this.an = ctx.createAnalyser(); this.an.fftSize = 1024;
      this.buf = new Float32Array(this.an.fftSize);
      src.connect(hp); hp.connect(this.an);
      // a longer window for the pitch of your voice (rising at the end = a question)
      this.pan = ctx.createAnalyser(); this.pan.fftSize = 2048; this.pbuf = new Float32Array(2048); this.sr0 = ctx.sampleRate;
      hp.connect(this.pan);
      this.mode = 'voice'; this.status = this.enabled ? 'Hears your voice' : 'Microphone muted';
      // Always keep a pre-roll recorder running, even while the model downloads.
      try { this.recordFrom(hp); } catch (e) { this.lastWarn = 'recorder: ' + (e && e.message); }
      this.startPhrases(); this.startSR();
      // Don't waste headset memory on two engines until the browser has proven it is unreliable.
      if (!this.sr) this.startWhisper(src);
      else {
        this.whisperPending = true;
        setTimeout(() => { this.whisperPending = false; if (!this.sr || !this.srHits) this.startWhisper(src); }, 4500);
      }
    }
    startPhrases() {
      if (!this.enabled || this.phrases || !self.Worker) return;
      try {
        const w = this.phrases = new Worker(new URL('phrases.js?v=voice4', document.baseURI));
        w.onmessage = ({data}) => {
          if (w !== this.phrases || !this.enabled) return;
          const e=this.events.find(x=>x.seq===data.id && x.pending && !x.taken);
          if (!e) return;
          e.checking=false; e.phrase=data.phrase;
          if (!e.browser && !e.worker && !e.finals.length) this.fallback(e, performance.now());
        };
        w.onerror = () => { if (w===this.phrases) { w.terminate();this.phrases=null; } };
      } catch (_) { this.phrases=null; }
    }
    startSR() {
      if (!this.enabled || this.sr || this.srDisabled) return;
      const SR = self.SpeechRecognition || self.webkitSpeechRecognition;
      if (!SR) return;
      try {
        const r = this.sr = new SR();
        r.continuous = true; r.interimResults = true; r.maxAlternatives = 3; r.lang = 'en-US';
        r.onresult = e => {
          if (this.sr !== r || !this.enabled) return;
          const finals = [], interim = [];
          let conf = 0;
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const result = e.results[i], best = result[0];
            if (!best) continue;
            if (result.isFinal) { finals.push(best.transcript); conf = Math.max(conf, best.confidence || 0); }
            else interim.push(best.transcript);
          }
          if (finals.length || interim.length) this.gotBrowser(finals.join(' '), interim.join(' '), conf);
        };
        r.onend = () => {
          if (this.enabled && this.sr === r) setTimeout(() => { if (this.sr === r && this.enabled) { try { r.start(); } catch (e) { this.dropSR(); } } }, 350);
        };
        r.onerror = e => {
          if (this.sr !== r || ['no-speech', 'aborted'].includes(e.error)) return;
          this.lastWarn = 'browser recognizer: ' + e.error;
          this.startWhisper(this.src);
          if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) this.dropSR(true);
          // Transient network failures use the onend retry, not permanent disable.
        };
        r.start();
      } catch (e) { this.sr = null; }
    }
    setEnabled(on) {
      this.enabled = !!on;
      if (this.stream) for (const track of this.stream.getAudioTracks()) track.enabled = this.enabled;
      if (!on) {
        if (this.sr) { const r = this.sr; this.sr = null; try { r.onend = null; r.abort(); } catch (e) {} }
        this.events.length = 0; this.asrJobs.length = 0; this.talking = false; this.above = 0; this.u = null; this.lastText = '';
        if (this.rec) { this.rec.on = false; this.rec.chunks = []; this.rec.pre = []; }
        this.status = 'Microphone muted';
      } else {
        this.mode = this.whisperReady ? 'words' : 'voice';
        this.status = this.whisperReady ? 'Understands your words' : 'Hears your voice';
        if (this.ctx) {
          this.srDisabled=false; this.whisperFailed=false; this.retries=0;
          this.startPhrases(); this.startSR(); if (!this.sr) this.startWhisper(this.src);
        }
      }
    }
    clearConversation() {
      this.events.length = 0; this.asrJobs.length = 0; this.talking = false; this.above = 0; this.u = null;
      if (this.rec) { this.rec.on = false; this.rec.chunks = []; this.rec.pre = []; }
    }

    // the browser's recogniser is there but does nothing useful: stop it and load our own
    dropSR(fatal = false) {
      if (!this.sr) return;
      const r = this.sr; this.sr = null; this.srDisabled = fatal; this.stopped = true;
      try { r.onend = null; r.abort(); } catch (e) {}
      this.stopped = false;
      if (this.whisperReady) { this.mode = 'words'; this.status = 'Understands your words'; } else { this.mode = 'voice'; this.status = this.worker ? 'Hears your voice · learning words' : 'Hears your voice'; }
      if (this.enabled) this.startWhisper(this.src);
      if (this.enabled && !fatal && !this.whisperReady) setTimeout(() => this.startSR(), 900);
    }
    // the word download did not finish the last two times (the page crashed or was closed mid-way):
    // skip it once so the game itself always runs, then try again on the next visit
    triesLeft() {
      let n = 0;
      try { n = +localStorage.getItem('vorm.wordsTry') || 0; } catch (e) {}
      if (n >= 2) { try { localStorage.setItem('vorm.wordsTry', '1'); } catch (e) {} return false; }
      try { localStorage.setItem('vorm.wordsTry', String(n + 1)); } catch (e) {}
      return true;
    }
    wordsDone() { try { localStorage.setItem('vorm.wordsTry', '0'); } catch (e) {} }
    whisperFail(why) {
      if (this.whisperFailed) return;
      this.whisperReady = false; this.whisperFailed = true; this.lastWarn = why || this.lastWarn;
      if (this.worker) { try { this.worker.terminate(); } catch (e) {} }
      this.worker = null; clearTimeout(this.inferTimer); clearTimeout(this.loadWatch); this.asrBusy = null; this.asrJobs.length = 0;
      if (this.enabled) {
        this.mode = this.srHits ? 'words' : 'voice';
        this.status = this.phrases ? 'Local phrases ready' : 'Speech unavailable · toggle MIC to retry';
        if (!this.srDisabled) this.startSR();
        if ((this.retries||0)<2 && this.src) {
          this.retries=(this.retries||0)+1;
          clearTimeout(this.retryTimer);
          this.retryTimer=setTimeout(()=>{
            if (this.enabled && this.whisperFailed && !this.worker && !this.srHits) {
              this.whisperFailed=false; this.startWhisper(this.src);
            }
          }, this.retries*15000);
        }
      }
    }
    startWhisper(src) {
      if (!this.enabled || this.worker || this.whisperFailed || this.whisperReady || !self.Worker || !src || !this.ctx) return;
      // Never permanently skip word recognition because a previous visit ended mid-download.
      if (!this.triesLeft()) this.wordsDone();
      try {
        const url=URL.createObjectURL(new Blob([WORKER], {type:'text/javascript'}));
        try { this.worker=new Worker(url, {type:'module'}); } finally { URL.revokeObjectURL(url); }
      } catch (e) { this.worker = null; this.whisperFail(String(e && e.message || e)); this.wordsDone(); return; }
      this.status = 'Hears your voice · learning words 0%';
      // no news for two minutes: give up instead of 'learning words 0%' forever
      const watch = () => { clearTimeout(this.loadWatch); this.loadWatch = setTimeout(() => { if (!this.whisperReady) { this.whisperFail('download stalled'); this.wordsDone(); } }, 120000); };
      watch();
      const activeWorker=this.worker;
      this.worker.onerror = (e) => { if (this.worker===activeWorker) { this.whisperFail('worker: ' + (e.message || 'could not start')); this.wordsDone(); } };
      this.worker.onmessage = (e) => {
        if (this.worker!==activeWorker) return;
        const d = e.data || {};
        if (d.type === 'progress') { watch(); this.loadPct = Math.round(d.p) || 0; if (!this.sr) this.status = `Hears your voice · learning words ${this.loadPct}%`; }
        else if (d.type === 'ready') { clearTimeout(this.loadWatch); this.whisperReady = true; this.mode = 'words'; if (this.enabled) this.status = 'Understands your words'; this.wordsDone(); this.pumpASR(); }
        else if (d.type === 'warn') this.lastWarn = d.msg;
        else if (d.type === 'fail') { this.whisperFail('download blocked'); this.wordsDone(); }
        else if (d.type === 'inferenceError') { this.whisperFail(d.msg); }
        else if (d.type === 'text') {
          if (this.asrBusy === d.id) { this.asrBusy = null; clearTimeout(this.inferTimer); }
          this.gotText(d.text, d.id); this.pumpASR();
        }
      };
      try { this.worker.postMessage({ type: 'load', base: location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '') }); }
      catch (e) { this.whisperFail(String(e && e.message || e)); this.wordsDone(); return; }

    }
    // record what you say so it can be transcribed when you stop
    recordFrom(src) {
      const ctx = this.ctx, sp = ctx.createScriptProcessor(4096, 1, 1), z = ctx.createGain();
      z.gain.value = 0;
      this.rec = { chunks: [], pre: [], on: false };
      sp.onaudioprocess = (e) => {
        const d = new Float32Array(e.inputBuffer.getChannelData(0));
        const R = this.rec;
        if (!this.enabled) return;
        if (R.on) { R.chunks.push(d); if (R.chunks.length * 4096 > ctx.sampleRate * 11) R.on = false; }
        else { R.pre.push(d); if (R.pre.length > Math.ceil(ctx.sampleRate * 0.35 / 4096)) R.pre.shift(); }
      };
      src.connect(sp); sp.connect(z); z.connect(ctx.destination);
    }

    // called every frame
    tick(now) {
      if (!this.an || !this.enabled) return;
      this.an.getFloatTimeDomainData(this.buf);
      let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
      const rms = Math.sqrt(s / this.buf.length);
      this.level = rms;
      const dt = Math.min(100, Math.max(0, now - (this.lastTick || now))); this.lastTick = now;
      const muted = now < this.muteUntil;
      if (!this.talking && !muted) {
        const k = rms < this.floor ? 0.07 : 0.0005;
        this.floor = Math.min(0.035, Math.max(0.0015, this.floor + (rms - this.floor) * k));
      }
      const thr = Math.max(this.floor * 1.9, 0.0045);
      if (!this.talking) {
        this.above = rms > thr * (muted ? 2.2 : 1) ? (this.above || 0) + dt : 0;
        // Echo cancellation remains on; during playback require stronger sustained speech,
        // allowing a real player to interrupt the NPC without recognizing quiet speaker bleed.
        if (this.above >= (muted ? 150 : 45)) this.startUtt(now);
      } else if (this.u) {
        const u = this.u; u.peak = Math.max(u.peak, rms);
        if (rms > thr * 0.65) u.lastLoud = now;
        if (this.context && this.context.to && (!u.context || !u.context.to)) u.context = this.context;
        if (rms > thr && this.pan && now - (this.lastPitch || 0) > 80) { this.lastPitch = now; const f0 = this.pitch(); if (f0) u.f0.push([now, f0]); }
        if (now - u.lastLoud > 700 || now - u.start > 10000) this.endUtt(now);
      }
    }
    startUtt(now) {
      this.talking = true; this.above = 0;
      this.u = { start: now, lastLoud: now, peak: this.level, f0: [], finals: [], interim: '', conf: 0, context: this.context };
      if (this.rec) { this.rec.chunks = this.rec.pre.splice(0); this.rec.on = true; }
    }
    // pitch of the voice right now (normalised autocorrelation on a 2x downsampled window), or 0
    pitch() {
      this.pan.getFloatTimeDomainData(this.pbuf);
      const b = this.pbuf, n = b.length >> 1, x = this.pdown || (this.pdown = new Float32Array(n)), sr = this.sr0 / 2;
      for (let i = 0; i < n; i++) x[i] = (b[2 * i] + b[2 * i + 1]) * 0.5;
      const lo = Math.floor(sr / 380), hi = Math.min(n - 64, Math.ceil(sr / 75));
      const R = this.pr || (this.pr = new Float32Array(n));
      let best = 0;
      for (let l = lo; l <= hi; l++) {
        let c = 0, e1 = 0, e2 = 0;
        for (let i = 0; i + l < n; i += 2) { const a = x[i], d = x[i + l]; c += a * d; e1 += a * a; e2 += d * d; }
        R[l] = c / Math.sqrt(e1 * e2 + 1e-12);
        if (R[l] > best) best = R[l];
      }
      if (best < 0.62) return 0;
      // the first strong peak is the real pitch (later ones are the same note an octave down)
      for (let l = lo + 1; l < hi; l++) if (R[l] >= best * 0.88 && R[l] >= R[l - 1] && R[l] >= R[l + 1]) return sr / l;
      return 0;
    }
    // how it was said: short, long, voice going up at the end
    prosody(u, dur) {
      const out = [];
      if (dur < 0.75) out.push('short'); else if (dur > 2.4) out.push('long');
      const f = u.f0;
      if (f.length >= 6) {
        const cut = u.start + (u.lastLoud - u.start) * 0.7, med = (a) => { const s = a.map((p) => p[1]).sort((p, q) => p - q); return s[s.length >> 1]; };
        const early = f.filter((p) => p[0] < cut), late = f.filter((p) => p[0] >= cut);
        if (early.length >= 3 && late.length >= 2 && med(late) > med(early) * 1.1) out.push('rising');
      }
      return out;
    }
    audio16() {
      if (!this.rec) return null;
      this.rec.on = false; const sr = this.ctx.sampleRate, chunks = this.rec.chunks;
      this.rec.chunks = [];
      const n = chunks.reduce((a,c) => a+c.length, 0), flat = new Float32Array(n);
      let at = 0; for (const chunk of chunks) { flat.set(chunk, at); at += chunk.length; }
      if (n < sr * 0.12) return null;
      const ratio = sr / 16000, out = new Float32Array(Math.floor(n / ratio));
      for (let i = 0; i < out.length; i++) {
        const a = Math.floor(i * ratio), b = Math.min(n, Math.max(a + 1, Math.floor((i + 1) * ratio)));
        let sum = 0; for (let j = a; j < b; j++) sum += flat[j]; out[i] = sum / (b - a);
      }
      // Mild peak normalization, without amplifying near-silence.
      let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x));
      if (peak > 0.025 && peak < 0.8) { const gain = Math.min(3, 0.75 / peak); for (let i = 0; i < out.length; i++) out[i] *= gain; }
      return out;
    }
    endUtt(now) {
      const u = this.u; this.talking = false; this.u = null;
      const audio = this.audio16(); if (!u) return;
      const dur = (u.lastLoud - u.start + 70) / 1000;
      if (dur < 0.10 && !u.finals.length && !u.interim) return;
      const pros = this.prosody(u, dur);
      const ev = { seq: ++this.seq, t: now, dur, peak: u.peak, sev: 0, intents: ['speech', 'nowords'].concat(pros),
        pros, text: '', pending: true, deadline: now + (this.sr ? (u.finals.length ? 180 : 2600) : 100), audio, browser: !!this.sr,
        finals: u.finals, interim: u.interim, conf: u.conf, context: u.context, names: this.names.slice() };
      this.events.push(ev);
      if (this.events.length > 24) this.events.splice(0, this.events.length - 24);
      if (this.phrases && audio && !ev.finals.length && now>this.muteUntil && audio.length<80000) {
        try { this.phrases.postMessage({id:ev.seq,audio}); ev.checking=true; }
        catch (_) { ev.checking=false; }
      }
      if (!this.sr && u.finals.length) this.resolve(ev.seq,u.finals.join(' '));
      else if (!this.sr) this.fallback(ev, now);
    }
    gotBrowser(final, interim, conf) {
      const now = performance.now();
      if (!this.enabled) return;
      final = String(final || '').trim(); interim = String(interim || '').trim();
      // Keep finals even when VAD misses a quiet/short utterance, or a recognizer
      // finishes after its original deadline. Native finals are independent of VAD.
      const waiting = this.events.find(e => !e.taken && e.pending && now - e.t < (this.talking?450:3500) && (!e.finals.length || e.browser) && (e.browser || e.waitingModel || e.worker));
      const u = waiting || (this.talking ? this.u : null);
      if (u) {
        if (final && !u.finals.includes(final)) { u.finals.push(final); u.interim = ''; u.conf = Math.max(u.conf || 0, conf || 0); }
        if (interim && !final) u.interim = interim;
        if (waiting && final) {
          waiting.waitingModel = false; waiting.worker = false; waiting.browser = true;
          // Resolve the final promptly, even if a model was still loading.
          waiting.deadline = now + 180;
        }
        return;
      }
      if (!final) return;
      const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/ +/g,' ').trim();
      const clean = norm(final);
      if (!clean || (now < this.muteUntil + 400 && clean === norm(this.echoText))) return;
      if (this.events.some(e => e.text && Math.abs(now-e.t)<2700 && (norm(e.text) === clean || (e.local && e.intents.includes('joke') && understand(final).intents.includes('joke'))))) return;
      // With no matching audio event, the speech API itself detected the utterance.
      const ev = { seq: ++this.seq, t: now, dur: Math.max(.4, final.split(/\s+/).length*.22), peak: this.level,
        sev:0, intents: [], pros: [], text:'', pending:true, deadline:now, browser:false, audio:null,
        finals:[final], interim:'', conf:conf || 0, context:this.context, names:this.names.slice() };
      this.events.push(ev);
      if (this.events.length > 24) this.events.splice(0,this.events.length-24);
      this.nativeSuccess(); this.resolve(ev.seq, final);
    }
    nativeSuccess() {
      this.srHits = (this.srHits || 0) + 1; this.srMiss = 0; this.mode = 'words';
      this.status = 'Understands your words (browser)';
    }
    fallback(ev, now) {
      ev.browser = false;
      if (ev.interim && !this.whisperReady) return this.resolve(ev.seq,ev.interim);
      if (!this.whisperReady && ev.phrase) return this.resolve(ev.seq,ev.phrase);
      if (!this.whisperReady && ev.checking && now-ev.t<1200) {
        ev.deadline=ev.t+1200; return;
      }
      if (this.whisperReady && this.worker && ev.audio && this.asrJobs.length < 4) {
        ev.waitingModel = false; ev.worker = true; ev.deadline = Math.min(ev.t+14500,now+14000); this.asrJobs.push(ev); this.pumpASR();
      } else {
        if (!this.whisperPending && !this.whisperReady) this.startWhisper(this.src);
        // The model may take time to download. Keep recent recorded speech rather
        // than immediately emitting a meaningless voice-only reply.
        if (ev.audio && (this.worker || this.whisperPending) && !this.whisperFailed && !this.whisperReady && now-ev.t < 11000 && !ev.interim) {
          ev.waitingModel = true; ev.deadline = ev.t+11000; return;
        }
        this.resolve(ev.seq, ev.interim || '');
      }
    }
    pumpASR() {
      if (!this.worker || !this.whisperReady || this.asrBusy || !this.enabled) return;
      while (this.asrJobs.length) {
        const ev = this.asrJobs.shift();
        if (!ev.pending || ev.taken || !ev.audio) continue;
        this.asrBusy = ev.seq;
        clearTimeout(this.inferTimer);
        this.inferTimer=setTimeout(()=>{ if(this.asrBusy===ev.seq) this.whisperFail('speech inference stalled'); },13500);
        const audio = ev.audio; ev.audio = null;
        try { this.worker.postMessage({ type: 'asr', id: ev.seq, audio }, [audio.buffer]); }
        catch (e) { this.asrBusy = null; this.resolve(ev.seq, ev.interim || ''); continue; }
        return;
      }
    }
    gotText(text, id) {
      if (!id || !this.enabled) return;
      const ev = this.events.find(e => e.seq === id);
      if (!ev || ev.taken || !ev.pending || !ev.worker || ev.browser) return;
      this.resolve(id, text || ev.interim || '');
    }
    resolve(id, text) {
      const ev = this.events.find(e => e.seq === id);
      if (!ev || ev.taken || !ev.pending) return;
      const raw = String(text || '').trim().slice(0,400);
      const useLocal = ev.phrase && (!raw || /^(?:you|what|wait what|huh|\[.*\])[.!?]*$/i.test(raw)) && !ev.finals.length;
      const clean = useLocal ? ev.phrase : raw;
      ev.local = !!(ev.phrase && clean===ev.phrase && !ev.finals.length && !ev.interim);
      if(ev.local) { this.status='Local phrase matched'; this.lastLocal=true; } else this.lastLocal=false;
      const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/ +/g,' ').trim();
      const echo = norm(this.echoText), heard = norm(clean);
      if (echo && heard.length >= 3 && heard === echo && ev.t <= this.muteUntil + 400 && ev.t >= (this.echoStart || -1e9)) {
        ev.pending=false; ev.audio=null; ev.discard=true; return;
      }
      const bad = /^(?:\[.*\]|\(.*\)|you\.?|\.+)?$/i.test(clean) || (ev.dur < 0.3 && /^thank you\.?$/i.test(clean));
      ev.pending = false; ev.audio = null; ev.text = bad ? '' : clean;
      if (ev.text) {
        this.lastRecognitionAt = performance.now();
        const u = understand(ev.text, ev.names || this.names);
        const reliable = (ev.finals.length && (ev.conf >= .32 || !ev.conf) && clean === ev.finals.join(' ').trim()) || (ev.worker && clean !== ev.interim);
        ev.sev = reliable ? u.sev : 0;
        const understood = reliable ? u.intents : u.intents.filter(k=>!['direct_accuse','accuse'].includes(k));
        ev.intents = (understood.length ? understood : ['speech']).concat(ev.pros || []);
        this.lastText = ev.text; this.lastTextT = performance.now();
      } else { ev.intents = ['speech', 'nowords'].concat(ev.pros || []); this.lastMissAt = performance.now(); if (!this.whisperReady && !this.srHits && !this.worker) this.status = this.phrases ? 'Local phrases ready' : 'Voice only: words not recognized'; }
    }
    // Emit once, regardless of which recognizer completes first. Keep the next utterance independent.
    take(now) {
      if (!this.enabled) return [];
      const out = [];
      for (const e of this.events) {
        if (e.taken) continue;
        if (e.pending && e.browser && now >= e.deadline) {
          const final = e.finals.join(' ').trim();
          if (final && (e.conf >= .32 || !e.conf || !this.whisperReady)) { this.nativeSuccess(); this.resolve(e.seq, final); }
          else {
            if (final && !e.interim) e.interim=final;
            if (++this.srMiss >= 2 && !this.whisperReady) { this.startWhisper(this.src); if (!this.srHits) this.status = 'Waiting for speech recognition'; }
            this.fallback(e, now);
          }
        }
        if (e.pending && e.worker && this.whisperFailed) this.resolve(e.seq,e.interim);
        if (e.pending && e.worker && e.phrase && now-e.t>3500) this.resolve(e.seq,e.phrase);
        if (e.pending && e.browser && e.phrase && !e.interim && !e.finals.length && !this.whisperReady && now-e.t>650) this.resolve(e.seq,e.phrase);
        if (e.pending && !e.browser && !e.worker && e.checking && now>=e.deadline) { e.checking=false; this.fallback(e,now); }
        if (e.pending && e.waitingModel && (this.whisperReady || this.whisperFailed)) this.fallback(e, now);
        if (e.pending && now >= e.deadline) {
          this.resolve(e.seq, e.interim || '');
          // A stuck inference must not permanently block subsequent utterances.
          // The independent watchdog owns worker recovery even after this turn expires.
        }
        if (!e.pending) { e.taken = true; if (!e.discard) out.push(e); }
      }
      return out;
    }

  }

  V.Ears = Ears;
  V.understand = understand;
})(globalThis.V || (globalThis.V = {}));
