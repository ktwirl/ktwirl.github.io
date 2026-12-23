(() => {
  "use strict";

  // =========================================================================
  // 楽園 喫茶卓 — Original Interactive 3D Snowy Study & Tea-Table Diorama
  // Real-time Three.js WebGL rendered through a refined 4x4 Bayer-dithered
  // optical bloom shader, paired with bespoke procedural foley & cozy felt-
  // piano / music-box winter ambience.
  //   • Snow-laden Twin Peaks spruce forest, crescent moon & drifting snow
  //   • Warm honey-oak study desk with delicate woven lace tea mat
  //   • Pleated frosted honey-milk-glass & antique-brass study lamp
  //   • Refined fluted crystal-clear glass teacup w/ glowing amber tea & sachet
  //   • Pumpkin rum cream strawberry pudding in a fluted glass coupe
  //   • Authentic dense baked cheesecake (本格ベイクドチーズケーキ) + cream
  //   • Glossy mahogany roasted chestnuts (one cracked open) on celadon dish
  //   • Adorable mochi-round glossy porcelain rabbit (玉兔) w/ sparkling eyes
  //   • Snow-white Avalanche rose (白雪山) in slender crystal bud vase
  //   • Turned brass candlestick + flickering flame + orbiting pale moth
  //   • Open cream linen study notebook & brass fountain pen
  // =========================================================================

  const canvas = document.getElementById("kissaten-canvas");
  const inlineMount = document.getElementById("kissaten-mount");
  const dialogMount = document.getElementById("kissaten-dialog-mount");
  const kDialog = document.getElementById("kissaten-dialog");
  const kExpand = document.getElementById("k-expand");
  const kClose = document.getElementById("k-dialog-close");
  const whisperEls = [
    document.getElementById("k-whisper"),
    document.getElementById("k-whisper-big")
  ].filter(Boolean);
  const soundBtns = [...document.querySelectorAll("[data-k-sound]")];

  if (!canvas || typeof THREE === "undefined") return;

  const RT_W = 520;
  const RT_H = 336;

  // =========================================================================
  // Interactive State
  // =========================================================================
  const state = {
    lampOn: true,         // true = warm snow-night lamplight, false = crisp snowy morning daylight
    lampMix: 1.0,
    candleOn: true,
    cupMode: 0,           // 0: glowing golden tea + sachet, 1: half-sipped, 2: dark coffee, 3: empty glass
    puddingStage: 0,      // 0: whole w/ strawberry & rum cream, 1: half, 2: last caramel bite, 3: clean coupe
    cakeStage: 0,         // 0: whole baked cheesecake, 1: first bite, 2: last bite, 3: crumbs
    chestnutOpen: true,
    chestnutBounce: 0,
    rabbitHappy: 0,
    cupBounce: 0,
    puddingBounce: 0,
    cakeBounce: 0,
    roseSway: 0,
    lampPull: 0,
    pageFlip: 0,
    soundOn: false,
    hoverId: null,
    pointerNdc: new THREE.Vector2(9, 9),
    parallaxTarget: { x: 0, y: 0 },
    parallax: { x: 0, y: 0 },
    time: 0
  };

  if (window.location.search.includes("day=1")) {
    state.lampOn = false;
    state.lampMix = 0.0;
  }

  const STUDY_NOTES = [
    "湯気が消える前に。",
    "雪が静かに降っている。",
    "栗とラム酒の香り。",
    "静かな冬の夜。",
    "云杉に雪がつもる。",
    "Still warm.",
    "もう一杯だけ。",
    "窓辺がほのかに白い。"
  ];
  let noteIdx = 0;

  // =========================================================================
  // Bespoke Tactile Web Audio Foley & Twin-Peaks-Inspired Nocturnal Rhodes
  // Synth Ambience (with automatic optional local assets/bgm.mp3 hook!)
  //   • Dark velvety analog string-pad bass swells rising into luminous
  //     bittersweet Fender-Rhodes / glacial bell-piano resolutions
  //   • If user drops a personal audio file at assets/bgm.mp3, plays it with
  //     gentle fade-in; otherwise plays our copyright-safe nocturnal tribute!
  //   • Realistic tea sipping & pouring foley, fork-on-plate, chestnut pop,
  //     cute bunny celesta chime, wind-chime petals, paper turn & lamp pull.
  // =========================================================================
  let audioCtx = null;
  let noiseBuf = null;
  let windNode = null;
  let windGain = null;
  let musicTimer = null;
  let customBgm = null;
  let customBgmChecked = false;
  let customBgmAvailable = false;
  let phraseStep = 0;

  // Haunting nocturnal Pacific-Northwest harmonic arc:
  // Brooding deep F-minor/Ab dark swells blossoming into aching C-major/A-minor luminous chords
  const NOCTURNAL_PROGRESSION = [
    { bass: 87.31,  pad: [174.61, 207.65, 261.63], rhodes: [311.13, 261.63, 207.65, 261.63] }, // Fm7 brooding
    { bass: 103.83, pad: [207.65, 261.63, 311.13], rhodes: [349.23, 311.13, 261.63, 311.13] }, // Abmaj7 mist
    { bass: 65.41,  pad: [196.00, 261.63, 329.63], rhodes: [523.25, 493.88, 392.00, 329.63] }, // Cmaj7 luminous rise!
    { bass: 110.00, pad: [220.00, 261.63, 329.63], rhodes: [440.00, 392.00, 329.63, 293.66] }  // Am9 tender fade
  ];

  function ensureAudio() {
    if (!state.soundOn) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    if (audioCtx && !noiseBuf) {
      const len = audioCtx.sampleRate * 2;
      noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.996 * b0 + w * 0.032;
        b1 = 0.982 * b1 + w * 0.036;
        b2 = 0.945 * b2 + w * 0.052;
        data[i] = (b0 + b1 + b2 + w * 0.02) * 0.48;
      }
    }
    return audioCtx;
  }

  // Lush warm Twin-Peaks-style analog string pad swell (detuned warm saw/triangle through lowpass)
  function playVelvetPad(freqs, amp, dur) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.linearRampToValueAtTime(760, now + dur * 0.45);
    lp.frequency.exponentialRampToValueAtTime(280, now + dur);

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(amp, now + 1.15);
    master.gain.setValueAtTime(amp * 0.88, now + dur * 0.65);
    master.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    lp.connect(master).connect(ctx.destination);

    freqs.forEach((f, idx) => {
      [-0.0035, 0.0035].forEach((detune) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? "triangle" : "sawtooth";
        osc.frequency.setValueAtTime(f * (1 + detune), now);
        const og = ctx.createGain();
        og.gain.value = idx === 0 ? 0.55 : 0.16;
        osc.connect(og).connect(lp);
        osc.start(now);
        osc.stop(now + dur + 0.08);
      });
    });
  }

  // Dreamy Rhodes electric piano / glacial celesta tine note
  function playFeltNote(freq, amp, dur, delay = 0) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc1.type = "sine";
    osc2.type = "triangle";
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2.0, t0);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(freq * 3.0, t0);
    lp.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.1), t0 + dur);

    const g2 = ctx.createGain();
    g2.gain.value = 0.16;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(amp, t0 + 0.022);
    g.gain.exponentialRampToValueAtTime(amp * 0.38, t0 + dur * 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc1.connect(lp);
    osc2.connect(g2).connect(lp);
    lp.connect(g).connect(ctx.destination);
    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + dur + 0.06);
    osc2.stop(t0 + dur + 0.06);
  }

  function scheduleNocturnalPhrase() {
    if (!state.soundOn || customBgmAvailable) return;
    const ctx = ensureAudio();
    if (!ctx) return;

    const bar = NOCTURNAL_PROGRESSION[phraseStep % NOCTURNAL_PROGRESSION.length];
    // Slow brooding velvet pad + deep bass pulse
    playVelvetPad([bar.bass, ...bar.pad], 0.028, 4.9);
    // Floating dreamy Rhodes droplets unfolding slowly across the bar
    bar.rhodes.forEach((f, idx) => {
      playFeltNote(f, 0.020, 2.4, 0.35 + idx * 1.05);
    });
    // Occasional high ethereal bell chime on the luminous Cmaj7 turn
    if (phraseStep % 4 === 2) {
      playFeltNote(1046.50, 0.014, 3.0, 0.75);
      playFeltNote(987.77, 0.012, 2.8, 2.05);
    }
    phraseStep++;
    musicTimer = window.setTimeout(scheduleNocturnalPhrase, 4600);
  }

  async function tryStartCustomBgm() {
    if (customBgmChecked) return customBgmAvailable;
    customBgmChecked = true;
    try {
      const res = await fetch("assets/bgm.mp3", { method: "HEAD" });
      if (res.ok) {
        customBgmAvailable = true;
        customBgm = new Audio("assets/bgm.mp3");
        customBgm.loop = true;
        customBgm.volume = 0.28;
      }
    } catch (_) {
      customBgmAvailable = false;
    }
    return customBgmAvailable;
  }

  async function updateAmbience() {
    if (!state.soundOn) {
      if (windGain && audioCtx) {
        windGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25);
      }
      if (customBgm) customBgm.pause();
      window.clearTimeout(musicTimer);
      musicTimer = null;
      return;
    }
    const ctx = ensureAudio();
    if (!ctx) return;
    if (!windNode && noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 500;
      windGain = ctx.createGain();
      windGain.gain.value = 0.0001;
      src.connect(filter).connect(windGain).connect(ctx.destination);
      src.start();
      windNode = src;
    }
    if (windGain) windGain.gain.setTargetAtTime(0.014, ctx.currentTime, 0.45);

    const hasCustom = await tryStartCustomBgm();
    if (!state.soundOn) return;
    if (hasCustom && customBgm) {
      customBgm.play().catch(() => {});
    } else if (!musicTimer) {
      scheduleNocturnalPhrase();
    }
  }

  function playFoley(type) {
    const ctx = ensureAudio();
    if (!ctx || !noiseBuf) return;
    const now = ctx.currentTime;

    if (type === "tea_sip") {
      // Authentic cozy tea sipping sound: soft warm liquid draw-in ("sssh-slp") + gentle swallow + soft glass set-down!
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(780, now);
      bp.frequency.exponentialRampToValueAtTime(2150, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(1180, now + 0.34);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.11, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.075, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now, Math.random() * 0.8, 0.4);

      // Two tiny liquid sip bubbles during draw
      [0.09, 0.20].forEach((off, i) => {
        const bOsc = ctx.createOscillator();
        const bG = ctx.createGain();
        bOsc.type = "sine";
        bOsc.frequency.setValueAtTime(520 + i * 160, now + off);
        bOsc.frequency.exponentialRampToValueAtTime(880 + i * 180, now + off + 0.055);
        bG.gain.setValueAtTime(0.0001, now + off);
        bG.gain.exponentialRampToValueAtTime(0.022, now + off + 0.014);
        bG.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.06);
        bOsc.connect(bG).connect(ctx.destination);
        bOsc.start(now + off);
        bOsc.stop(now + off + 0.07);
      });

      // Soft warm glass set-down clink after sipping
      const clink = ctx.createOscillator();
      const cG = ctx.createGain();
      clink.type = "sine";
      clink.frequency.setValueAtTime(1980, now + 0.42);
      cG.gain.setValueAtTime(0.0001, now + 0.42);
      cG.gain.exponentialRampToValueAtTime(0.024, now + 0.426);
      cG.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
      clink.connect(cG).connect(ctx.destination);
      clink.start(now + 0.42);
      clink.stop(now + 0.58);
    } else if (type === "tea_pour") {
      // Warm freshly poured tea into crystal glass: rising-pitch water stream + bubbly glugs!
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 4.2;
      // Pitch rises naturally as the glass fills up!
      bp.frequency.setValueAtTime(620, now);
      bp.frequency.exponentialRampToValueAtTime(1760, now + 0.58);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.095, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.07, now + 0.48);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.64);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now, Math.random() * 0.7, 0.68);

      // Bubbly pouring droplets
      for (let i = 0; i < 6; i++) {
        const off = 0.06 + i * 0.085;
        const f0 = 420 + i * 95 + Math.random() * 60;
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f0, now + off);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.55, now + off + 0.05);
        og.gain.setValueAtTime(0.0001, now + off);
        og.gain.exponentialRampToValueAtTime(0.022, now + off + 0.012);
        og.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.06);
        osc.connect(og).connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + 0.07);
      }
    } else if (type === "glass_set") {
      // Delicate crystal glass clink on coaster
      [[2217.46, 0.036, 0.32], [3322.44, 0.015, 0.22]].forEach(([f, amp, dur]) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(amp, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.03);
      });
    } else if (type === "cake_fork") {
      // Delicate antique fork tap on porcelain plate + soft velvety cheesecake slice
      [[2489.02, 0.028, 0.24], [3729.31, 0.011, 0.16]].forEach(([f, amp, dur]) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(amp, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.03);
      });
      playFeltNote(783.99, 0.016, 0.22, 0.07);
    } else if (type === "pudding_spoon") {
      // Cute silver spoon clink on crystal dessert coupe + velvety scoop!
      [[2637.02, 0.032, 0.28], [3951.07, 0.012, 0.18]].forEach(([f, amp, dur]) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(amp, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.03);
      });
      // Soft creamy scoop shimmer
      playFeltNote(880, 0.018, 0.24, 0.08);
    } else if (type === "chestnut_pop") {
      // Tactile crisp roasted chestnut shell crack + warm golden chime!
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1350;
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.10, now + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now, Math.random() * 0.8, 0.06);
      playFeltNote(659.25, 0.022, 0.42, 0.03);
      playFeltNote(880.00, 0.018, 0.48, 0.09);
    } else if (type === "bunny_cute") {
      // Adorable tiny music-box / porcelain-bell happy hop chirp ("pi-po-pa~♪")!
      playFeltNote(783.99, 0.030, 0.36, 0.0);   // G5
      playFeltNote(987.77, 0.028, 0.38, 0.075); // B5
      playFeltNote(1174.66, 0.026, 0.55, 0.15); // D6
    } else if (type === "rose_petal") {
      // Ethereal crystalline wind-chime triad for drifting snow-white rose petal
      playFeltNote(1046.50, 0.020, 0.72, 0.0);
      playFeltNote(1318.51, 0.016, 0.80, 0.09);
      playFeltNote(1567.98, 0.014, 0.90, 0.18);
    } else if (type === "lamp_pull") {
      // Mechanical brass pull-chain double click ("clik-clak")
      [0, 0.048].forEach((off, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(idx === 0 ? 520 : 340, now + off);
        osc.frequency.exponentialRampToValueAtTime(140, now + off + 0.022);
        g.gain.setValueAtTime(0.022, now + off);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.028);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + 0.035);
      });
    } else if (type === "candle_puff") {
      // Soft gentle breath whoosh blowing out / lighting candle
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(920, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + 0.24);
      bp.Q.value = 1.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.07, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now, Math.random() * 0.8, 0.30);
    } else if (type === "page_turn") {
      // Crisp gentle paper page-turn rustle
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1100, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + 0.16);
      bp.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.055, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now, Math.random() * 0.8, 0.26);
    }
  }

  let whisperTimer = 0;
  function showWhisper(msg) {
    whisperEls.forEach((el) => {
      el.textContent = msg;
      el.classList.add("is-shown");
    });
    window.clearTimeout(whisperTimer);
    whisperTimer = window.setTimeout(() => {
      whisperEls.forEach((el) => el.classList.remove("is-shown"));
    }, 3000);
  }

  soundBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.soundOn = !state.soundOn;
      soundBtns.forEach((b) => {
        b.setAttribute("aria-pressed", String(state.soundOn));
        b.textContent = state.soundOn ? "♪ on" : "♪ off";
      });
      if (state.soundOn) {
        playFoley("glass_set");
      }
      updateAmbience();
    });
  });

  // =========================================================================
  // High-Craft Procedural Textures
  // =========================================================================
  function makeHoneyOakTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#7a5232";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y++) {
      const plank = Math.floor(y / 128);
      const wave = Math.sin(y * 0.065 + plank * 2.1) * 9 + Math.sin(y * 0.34 + Math.sin(y * 0.03) * 4) * 6;
      const r = Math.max(54, Math.min(156, 114 + wave + (plank % 2 ? 4 : -4)));
      const g = Math.max(36, Math.min(114, 78 + wave * 0.76));
      const b = Math.max(20, Math.min(78, 48 + wave * 0.54));
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      ctx.fillRect(0, y, 512, 1);
    }
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const w = 18 + Math.random() * 90;
      ctx.fillStyle = i % 3 === 0 ? "rgba(44, 24, 10, 0.18)" : "rgba(218, 174, 122, 0.10)";
      ctx.fillRect(x, y, w, 1.2);
    }
    [128, 256, 384].forEach((py) => {
      ctx.fillStyle = "rgba(38, 20, 8, 0.30)";
      ctx.fillRect(0, py, 512, 1.5);
      ctx.fillStyle = "rgba(232, 192, 144, 0.11)";
      ctx.fillRect(0, py + 1.5, 512, 1);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.0, 1.45);
    return tex;
  }

  // Delicate hand-crocheted oatmeal lace tea doily / linen coaster mat!
  function makeLaceDoilyTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 512, 512);
    const cx = 256, cy = 256;

    // Soft woven cream linen oval interior
    ctx.fillStyle = "rgba(246, 241, 228, 0.82)";
    ctx.beginPath();
    ctx.arc(cx, cy, 202, 0, Math.PI * 2);
    ctx.fill();

    // Subtle linen weave crosshatch
    ctx.strokeStyle = "rgba(186, 174, 152, 0.25)";
    ctx.lineWidth = 1;
    for (let i = 60; i < 452; i += 8) {
      ctx.beginPath(); ctx.moveTo(i, 60); ctx.lineTo(i, 452); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(60, i); ctx.lineTo(452, i); ctx.stroke();
    }
    ctx.globalCompositeOperation = "destination-in";
    ctx.beginPath(); ctx.arc(cx, cy, 204, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    // Delicate scalloped eyelet crochet lace border around rim!
    ctx.strokeStyle = "rgba(250, 246, 236, 0.92)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 196, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const rx = cx + Math.cos(a) * 218;
      const ry = cy + Math.sin(a) * 218;
      ctx.strokeStyle = "rgba(250, 246, 236, 0.90)";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(rx, ry, 18, 0, Math.PI * 2);
      ctx.stroke();
      // Tiny embroidered eyelet dot
      ctx.fillStyle = "rgba(252, 248, 240, 0.85)";
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 184, cy + Math.sin(a) * 184, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    return new THREE.CanvasTexture(c);
  }

  // BREATHTAKING SNOWY WINTER WINDOW SCENE (composed squarely within the visible camera window band!)
  function makeSnowyWindowTexture() {
    const c = document.createElement("canvas");
    c.width = 768;
    c.height = 384;
    const ctx = c.getContext("2d");

    // Deep atmospheric starry twilight winter blue sky -> luminous silvery snow horizon
    const sky = ctx.createLinearGradient(0, 120, 0, 384);
    sky.addColorStop(0.0, "#1c2b42");
    sky.addColorStop(0.32, "#2f4766");
    sky.addColorStop(0.68, "#5d7b9b");
    sky.addColorStop(1.0, "#a9c0d4");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 768, 384);

    // Subtle tiny winter stars glittering in the upper visible twilight sky
    ctx.fillStyle = "rgba(255, 252, 240, 0.72)";
    [[118,176],[162,194],[268,168],[322,188],[432,172],[496,192],[578,164],[644,186],[704,174]].forEach(([sx, sy]) => {
      ctx.beginPath(); ctx.arc(sx, sy, 1.4, 0, Math.PI * 2); ctx.fill();
    });

    // Luminous Winter Crescent Moon placed RIGHT inside the visible upper-center-left pane!
    const mx = 236, my = 202;
    const moonHalo = ctx.createRadialGradient(mx, my, 3, mx, my, 58);
    moonHalo.addColorStop(0, "rgba(255, 252, 232, 0.78)");
    moonHalo.addColorStop(0.38, "rgba(216, 234, 255, 0.26)");
    moonHalo.addColorStop(1, "rgba(216, 234, 255, 0)");
    ctx.fillStyle = moonHalo;
    ctx.beginPath(); ctx.arc(mx, my, 58, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = "#fffbe4";
    ctx.beginPath(); ctx.arc(mx, my, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#2b4260";
    ctx.beginPath(); ctx.arc(mx + 6.2, my - 3.2, 11.2, 0, Math.PI * 2); ctx.fill();

    // Distant moonlit snow-capped Twin Peaks mountain silhouette inside visible window band!
    ctx.fillStyle = "#48627d";
    ctx.beginPath();
    ctx.moveTo(0, 384);
    [[0,288],[82,256],[154,274],[246,232],[344,272],[438,224],[532,268],[628,236],[718,264],[768,248]].forEach(([x,y]) => ctx.lineTo(x,y));
    ctx.lineTo(768, 384);
    ctx.closePath();
    ctx.fill();

    // Silvery moonlit snow ridges on the alpine peaks
    ctx.fillStyle = "rgba(236, 245, 255, 0.65)";
    [[246,232,292,256,222,262], [438,224,484,254,412,258], [628,236,672,258,604,262]].forEach(([x1,y1,x2,y2,x3,y3]) => {
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.lineTo(x3,y3); ctx.closePath(); ctx.fill();
    });

    // Soft glowing snowfield valley slope
    const slope = ctx.createLinearGradient(0, 310, 0, 384);
    slope.addColorStop(0, "#d4e2ee");
    slope.addColorStop(1, "#b4c8d8");
    ctx.fillStyle = slope;
    ctx.beginPath();
    ctx.moveTo(0, 336);
    ctx.quadraticCurveTo(210, 312, 420, 328);
    ctx.quadraticCurveTo(600, 342, 768, 314);
    ctx.lineTo(768, 384);
    ctx.lineTo(0, 384);
    ctx.closePath();
    ctx.fill();

    // Helper: Paint exquisite layered snow-laden spruce pines (deep evergreen shadow + bright snowy boughs!)
    function drawSnowySpruce(tx, topY, scale, darkCol, snowCol) {
      for (let tier = 0; tier < 6; tier++) {
        const y = topY + tier * (18 * scale);
        const w = (12 + tier * 12.5) * scale;
        const h = (28 + tier * 4) * scale;
        ctx.fillStyle = darkCol;
        ctx.beginPath();
        ctx.moveTo(tx, y);
        ctx.lineTo(tx - w, y + h);
        ctx.quadraticCurveTo(tx, y + h - 6 * scale, tx + w, y + h);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = snowCol;
        ctx.beginPath();
        ctx.moveTo(tx, y);
        ctx.lineTo(tx - w * 0.86, y + h * 0.60);
        ctx.quadraticCurveTo(tx - w * 0.34, y + h * 0.42, tx, y + h * 0.54);
        ctx.quadraticCurveTo(tx + w * 0.34, y + h * 0.42, tx + w * 0.86, y + h * 0.60);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Mid-distance snow-dusted fir silhouettes
    [[118, 256, 0.72], [298, 252, 0.78], [468, 258, 0.74], [608, 248, 0.78], [722, 260, 0.70]].forEach(([x, y, s]) => {
      drawSnowySpruce(x, y, s, "#344e5c", "rgba(234, 243, 252, 0.90)");
    });

    // Tiny cozy warm distant golden cabin window glowing peacefully in the snow forest!
    const cabinGlow = ctx.createRadialGradient(418, 344, 1, 418, 344, 22);
    cabinGlow.addColorStop(0, "rgba(255, 224, 148, 0.96)");
    cabinGlow.addColorStop(0.36, "rgba(255, 186, 98, 0.40)");
    cabinGlow.addColorStop(1, "rgba(255, 186, 98, 0)");
    ctx.fillStyle = cabinGlow;
    ctx.beginPath(); ctx.arc(418, 344, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff3cc";
    ctx.fillRect(415, 342, 6, 4.5);

    // Foreground majestic snow-laden Twin Peaks spruces standing right outside the glass
    [[64, 208, 1.05], [186, 232, 0.92], [352, 222, 0.96], [534, 212, 1.04], [678, 226, 0.96]].forEach(([x, y, s]) => {
      drawSnowySpruce(x, y, s, "#1c3138", "rgba(246, 250, 255, 0.96)");
    });

    // Soft dreamy winter mist drifting at the base of the snowy forest
    const mist = ctx.createLinearGradient(0, 326, 0, 384);
    mist.addColorStop(0, "rgba(226, 238, 248, 0.18)");
    mist.addColorStop(1, "rgba(242, 248, 255, 0.76)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, 326, 768, 58);

    // Delicate snow flurries twinkling across the twilight forest
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    for (let i = 0; i < 110; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * 768, 155 + Math.random() * 215, 1.0 + Math.random() * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    return new THREE.CanvasTexture(c);
  }

  function makeSnowflakeTexture() {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 14);
    g.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    g.addColorStop(0.5, "rgba(238, 246, 255, 0.62)");
    g.addColorStop(1, "rgba(238, 246, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }

  function makeCrystalGlassReflectionTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, 512, 256);

    for (let x = 0; x < 512; x += 32) {
      const g = ctx.createLinearGradient(x, 0, x + 14, 0);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,252,244,0.18)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x, 12, 14, 232);
    }
    const hl1 = ctx.createLinearGradient(110, 0, 148, 0);
    hl1.addColorStop(0, "rgba(255,255,255,0)");
    hl1.addColorStop(0.45, "rgba(255,254,248,0.78)");
    hl1.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hl1;
    ctx.fillRect(110, 16, 38, 214);

    const hl2 = ctx.createLinearGradient(352, 0, 378, 0);
    hl2.addColorStop(0, "rgba(255,255,255,0)");
    hl2.addColorStop(0.5, "rgba(255,248,230,0.52)");
    hl2.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hl2;
    ctx.fillRect(352, 26, 26, 192);

    ctx.fillStyle = "rgba(225, 195, 128, 0.78)";
    ctx.fillRect(0, 0, 512, 5);
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = "rgba(255, 252, 245, 0.45)";
      ctx.beginPath();
      ctx.arc(Math.random() * 512, 14 + Math.random() * 36, 1.5 + Math.random() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  }

  function makeAmberTeaTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, "#f5bd3c");
    g.addColorStop(0.38, "#de8c1a");
    g.addColorStop(0.75, "#b65f0a");
    g.addColorStop(1.0, "#eab030");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  function makeCausticGlowTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "rgba(255, 208, 92, 0.60)");
    g.addColorStop(0.45, "rgba(245, 168, 48, 0.28)");
    g.addColorStop(1, "rgba(245, 168, 48, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function makeStrawberryTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "#a81422");
    g.addColorStop(0.55, "#d82638");
    g.addColorStop(1, "#ec4c56");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#f4da90";
    for (let y = 14; y < 118; y += 16) {
      for (let x = 8; x < 124; x += 18) {
        const ox = ((y / 16) % 2) * 9;
        ctx.beginPath();
        ctx.ellipse(x + ox, y, 1.8, 3.0, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return new THREE.CanvasTexture(c);
  }

  function makeBakedCheesecakeTopTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");
    // Authentic Tokyo kissaten golden-amber caramelized baked cheesecake top (ZERO chocolate!)
    const g = ctx.createRadialGradient(132, 128, 16, 128, 128, 148);
    g.addColorStop(0.0, "#e2a956");
    g.addColorStop(0.52, "#c98536");
    g.addColorStop(0.84, "#a66222");
    g.addColorStop(1.0, "#874a18");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    // Subtle natural oven-baked caramel mottling
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.fillStyle = i % 2 === 0 ? "rgba(130, 68, 18, 0.12)" : "rgba(255, 228, 168, 0.16)";
      ctx.beginPath();
      ctx.arc(x, y, 2 + Math.random() * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    return new THREE.CanvasTexture(c);
  }

  function makeNotebookPageTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 384;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#f4efe1";
    ctx.fillRect(0, 0, 512, 384);
    const gutter = ctx.createLinearGradient(234, 0, 278, 0);
    gutter.addColorStop(0, "rgba(65, 50, 36, 0)");
    gutter.addColorStop(0.5, "rgba(65, 50, 36, 0.30)");
    gutter.addColorStop(1, "rgba(65, 50, 36, 0)");
    ctx.fillStyle = gutter;
    ctx.fillRect(234, 0, 44, 384);
    ctx.strokeStyle = "rgba(116, 108, 98, 0.24)";
    ctx.lineWidth = 1.2;
    for (let y = 42; y < 344; y += 22) {
      ctx.beginPath();
      ctx.moveTo(28, y); ctx.lineTo(234, y);
      ctx.moveTo(278, y); ctx.lineTo(484, y);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(54, 48, 42, 0.62)";
    [54, 76, 98, 142, 164, 186, 230].forEach((y, idx) => {
      ctx.fillRect(38, y, 88 + ((idx * 37) % 95), 2.8);
    });
    ctx.strokeStyle = "rgba(58, 50, 44, 0.55)";
    ctx.lineWidth = 1.2;
    for (let s = 0; s < 5; s++) {
      ctx.beginPath();
      ctx.moveTo(292, 92 + s * 6);
      ctx.lineTo(468, 92 + s * 6);
      ctx.stroke();
    }
    [[316, 108], [344, 102], [374, 96], [402, 104], [436, 98]].forEach(([nx, ny]) => {
      ctx.fillStyle = "rgba(48, 42, 38, 0.72)";
      ctx.beginPath();
      ctx.ellipse(nx, ny, 4.8, 3.4, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(nx + 3.5, ny - 22, 1.5, 22);
    });
    return new THREE.CanvasTexture(c);
  }

  function makeScallopedPlateTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#f5f2ea";
    ctx.fillRect(0, 0, 512, 512);
    const cx = 256, cy = 256;
    ctx.strokeStyle = "#b89652";
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, cy, 240, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = "#486054";
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 210, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * 224, cy + Math.sin(a) * 224);
      ctx.rotate(a + 0.5);
      ctx.fillStyle = i % 3 === 0 ? "#8e4d57" : "#445c51";
      ctx.beginPath(); ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    return new THREE.CanvasTexture(c);
  }

  function makeSteamSpriteTexture() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255, 250, 240, 0.72)");
    g.addColorStop(0.45, "rgba(250, 242, 228, 0.28)");
    g.addColorStop(1, "rgba(250, 242, 228, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // =========================================================================
  // WebGLRenderer + Crisp 4x4 Bayer-Dither & Warm Optical Bloom Shader
  // =========================================================================
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "default",
      preserveDrawingBuffer: true
    });
  } catch (err) {
    return;
  }

  renderer.setPixelRatio(1);
  renderer.setSize(RT_W, RT_H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;

  const rt = new THREE.WebGLRenderTarget(RT_W, RT_H, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat
  });

  const postScene = new THREE.Scene();
  const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postMat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: rt.texture },
      uRes: { value: new THREE.Vector2(RT_W, RT_H) },
      uLampMix: { value: state.lampMix }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      precision mediump float;
      uniform sampler2D tDiffuse;
      uniform vec2 uRes;
      uniform float uLampMix;
      varying vec2 vUv;

      float bayer4(vec2 p) {
        vec2 c = mod(floor(p), 4.0);
        int idx = int(c.x) + int(c.y) * 4;
        if (idx == 0) return 0.0 / 16.0;
        if (idx == 1) return 8.0 / 16.0;
        if (idx == 2) return 2.0 / 16.0;
        if (idx == 3) return 10.0 / 16.0;
        if (idx == 4) return 12.0 / 16.0;
        if (idx == 5) return 4.0 / 16.0;
        if (idx == 6) return 14.0 / 16.0;
        if (idx == 7) return 6.0 / 16.0;
        if (idx == 8) return 3.0 / 16.0;
        if (idx == 9) return 11.0 / 16.0;
        if (idx == 10) return 1.0 / 16.0;
        if (idx == 11) return 9.0 / 16.0;
        if (idx == 12) return 15.0 / 16.0;
        if (idx == 13) return 7.0 / 16.0;
        if (idx == 14) return 13.0 / 16.0;
        return 5.0 / 16.0;
      }

      vec3 brightPass(vec3 c) {
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        return c * smoothstep(0.66, 1.04, l);
      }

      void main() {
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        vec2 px = 1.0 / uRes;

        vec3 glow = vec3(0.0);
        glow += brightPass(texture2D(tDiffuse, vUv + vec2( px.x * 2.5,  0.0)).rgb);
        glow += brightPass(texture2D(tDiffuse, vUv + vec2(-px.x * 2.5,  0.0)).rgb);
        glow += brightPass(texture2D(tDiffuse, vUv + vec2( 0.0,  px.y * 2.5)).rgb);
        glow += brightPass(texture2D(tDiffuse, vUv + vec2( 0.0, -px.y * 2.5)).rgb);
        glow += brightPass(texture2D(tDiffuse, vUv + vec2( px.x * 5.2,  px.y * 4.2)).rgb) * 0.72;
        glow += brightPass(texture2D(tDiffuse, vUv + vec2(-px.x * 5.2,  px.y * 4.2)).rgb) * 0.72;
        glow += brightPass(texture2D(tDiffuse, vUv + vec2( px.x * 5.2, -px.y * 4.2)).rgb) * 0.72;
        glow += brightPass(texture2D(tDiffuse, vUv + vec2(-px.x * 5.2, -px.y * 4.2)).rgb) * 0.72;
        glow += brightPass(texture2D(tDiffuse, vUv + vec2( px.x * 9.5,  0.0)).rgb) * 0.45;
        glow += brightPass(texture2D(tDiffuse, vUv + vec2(-px.x * 9.5,  0.0)).rgb) * 0.45;
        glow += brightPass(texture2D(tDiffuse, vUv + vec2( 0.0,  px.y * 9.5)).rgb) * 0.45;
        glow += brightPass(texture2D(tDiffuse, vUv + vec2( 0.0, -px.y * 9.5)).rgb) * 0.45;
        glow /= 7.5;

        vec3 col = base + glow * mix(0.24, 0.66, uLampMix);

        vec2 centered = (vUv - 0.5) * vec2(1.16, 1.06);
        float vig = 1.0 - dot(centered, centered) * mix(0.22, 0.62, uLampMix);
        col *= clamp(vig, 0.34, 1.0);

        // Refined 4x4 Bayer ordered dithering (tactile miniature storybook luster)
        float b = bayer4(vUv * uRes) - 0.5;
        float levels = 42.0;
        col = floor(clamp(col + b / levels, 0.0, 1.0) * levels + 0.5) / levels;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

  // =========================================================================
  // Build Main 3D Snowy Study & Tea-Table Scene
  // =========================================================================
  const scene = new THREE.Scene();
  const bgEvening = new THREE.Color(0x161214);
  const bgMorning = new THREE.Color(0x98aab8);
  scene.background = bgEvening.clone();
  scene.fog = new THREE.FogExp2(0x161214, 0.052);

  const camera = new THREE.PerspectiveCamera(34, RT_W / RT_H, 0.1, 45);
  const camBase = new THREE.Vector3(0.0, 3.00, 5.08);
  const camTarget = new THREE.Vector3(0.0, 0.34, -0.14);
  camera.position.copy(camBase);
  camera.lookAt(camTarget);

  const hemiLight = new THREE.HemisphereLight(0xa6bdd0, 0x2f1d13, 0.34);
  scene.add(hemiLight);

  const windowLight = new THREE.DirectionalLight(0xdcebf8, 0.30);
  windowLight.position.set(-1.6, 3.8, -3.5);
  scene.add(windowLight);

  // Subtle warm study-room bounce from viewer side so scone, pudding & bunny stay warmly modeled!
  const roomBounceLight = new THREE.DirectionalLight(0xffe2bc, 0.35);
  roomBounceLight.position.set(0.6, 2.2, 4.5);
  scene.add(roomBounceLight);

  // Warm Honey Milk-Glass Study Lamp Pool (Back-Left)
  const studyLampLight = new THREE.PointLight(0xffcf88, 2.75, 9.2, 1.5);
  studyLampLight.position.set(-1.72, 1.52, -0.78);
  studyLampLight.castShadow = true;
  studyLampLight.shadow.mapSize.set(512, 512);
  studyLampLight.shadow.bias = -0.002;
  scene.add(studyLampLight);

  // Subtle warm golden glow radiating outward from the crystal tea mug
  const teaGlowLight = new THREE.PointLight(0xffb840, 0.74, 2.5, 1.8);
  teaGlowLight.position.set(0.24, 0.48, -0.32);
  scene.add(teaGlowLight);

  // Flickering Brass Candlestick PointLight (Back-Right)
  const candleLight = new THREE.PointLight(0xffa444, 1.75, 7.0, 1.55);
  candleLight.position.set(1.76, 1.38, -0.96);
  candleLight.castShadow = true;
  candleLight.shadow.mapSize.set(256, 256);
  candleLight.shadow.bias = -0.002;
  scene.add(candleLight);

  const clickables = [];
  function tagInteractive(obj, id) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData.interactId = id;
        clickables.push(child);
      }
    });
  }

  // =========================================================================
  // 1. HONEY-OAK STUDY DESK + SNOW-LADEN WINDOW, SNOWDRIFT SILL & BOOKSHELF
  // =========================================================================
  const oakTex = makeHoneyOakTexture();
  const desk = new THREE.Mesh(
    new THREE.BoxGeometry(11.0, 0.36, 5.2),
    new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.42, metalness: 0.06 })
  );
  desk.position.set(0, -0.18, 0.6);
  desk.receiveShadow = true;
  scene.add(desk);

  // Delicate hand-crocheted cream linen & lace tea mat resting softly under the tea & pudding!
  const doilyMesh = new THREE.Mesh(
    new THREE.CircleGeometry(1.18, 36),
    new THREE.MeshStandardMaterial({
      map: makeLaceDoilyTexture(),
      transparent: true,
      roughness: 0.88,
      depthWrite: false
    })
  );
  doilyMesh.rotation.x = -Math.PI / 2;
  doilyMesh.position.set(-0.08, 0.003, 0.36);
  doilyMesh.receiveShadow = true;
  scene.add(doilyMesh);

  const backWall = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 7.5),
    new THREE.MeshStandardMaterial({ color: 0x2c221d, roughness: 0.9 })
  );
  backWall.position.set(0, 1.85, -4.4);
  scene.add(backWall);

  // Expanded Panoramic Winter Snow Window!
  const snowWinTex = makeSnowyWindowTexture();
  const winMat = new THREE.MeshBasicMaterial({ map: snowWinTex, color: new THREE.Color(0x98b0c6) });
  const winPane = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.05), winMat);
  winPane.position.set(-0.55, 1.88, -4.26);
  scene.add(winPane);

  // Continuous sculpted organic snowdrift draped naturally along the lower outside windowpane sill!
  const snowSillMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, emissive: 0x35495e, roughness: 0.72 });
  const driftShape = new THREE.Shape();
  driftShape.moveTo(-3.0, 0);
  driftShape.lineTo(-3.0, 0.14);
  driftShape.quadraticCurveTo(-2.1, 0.22, -1.2, 0.12);
  driftShape.quadraticCurveTo(-0.3, 0.20, 0.7, 0.13);
  driftShape.quadraticCurveTo(1.8, 0.23, 3.0, 0.14);
  driftShape.lineTo(3.0, 0);
  driftShape.closePath();
  const driftMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(driftShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }),
    snowSillMat
  );
  driftMesh.position.set(-0.55, 0.38, -4.24);
  scene.add(driftMesh);

  // Warm cedar window mullions
  const frameWoodMat = new THREE.MeshStandardMaterial({ color: 0x38271e, roughness: 0.74 });
  [-3.58, -1.56, 0.46, 2.46].forEach((mx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.15, 0.16), frameWoodMat);
    m.position.set(mx, 1.88, -4.16);
    scene.add(m);
  });
  [0.36, 2.02, 3.38].forEach((my) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.11, 0.16), frameWoodMat);
    m.position.set(-0.55, my, -4.16);
    scene.add(m);
  });
  const sill = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.10, 0.36), frameWoodMat);
  sill.position.set(-0.55, 0.33, -4.06);
  scene.add(sill);

  // Animated 3D Falling Snowflakes drifting lazily outside the window glass!
  const snowTex = makeSnowflakeTexture();
  const snowFlakes = [];
  for (let i = 0; i < 42; i++) {
    const sm = new THREE.SpriteMaterial({
      map: snowTex,
      transparent: true,
      opacity: 0.55 + Math.random() * 0.40,
      depthWrite: false
    });
    const fl = new THREE.Sprite(sm);
    const sz = 0.045 + Math.random() * 0.068;
    fl.scale.set(sz, sz, 1);
    fl.position.set(
      -3.45 + Math.random() * 5.8,
      0.48 + Math.random() * 2.85,
      -4.20 + Math.random() * 0.03
    );
    fl.userData = {
      vy: 0.24 + Math.random() * 0.34,
      swayAmp: 0.14 + Math.random() * 0.24,
      swaySpd: 0.8 + Math.random() * 1.4,
      phase: Math.random() * 6.28
    };
    scene.add(fl);
    snowFlakes.push(fl);
  }

  // Wall bookshelf with muted linen/cloth study books
  const shelfWoodMat = new THREE.MeshStandardMaterial({ color: 0x312119, roughness: 0.78 });
  const bookPalette = [0x4c5f55, 0x7a4b52, 0x8d7a62, 0x5d5668, 0x3b4844, 0xa89b84, 0x6b4d3e];
  [0.85, 1.65, 2.42].forEach((sy, rowIdx) => {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.45), shelfWoodMat);
    sh.position.set(3.98, sy, -4.08);
    scene.add(sh);
    let bx = 2.82;
    for (let i = 0; i < 11; i++) {
      const bw = 0.11 + ((i * 5 + rowIdx * 3) % 3) * 0.035;
      const bh = 0.46 + ((i * 7 + rowIdx) % 4) * 0.055;
      const bk = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, 0.32),
        new THREE.MeshStandardMaterial({ color: bookPalette[(i + rowIdx * 2) % bookPalette.length], roughness: 0.85 })
      );
      bk.position.set(bx + bw * 0.5, sy + 0.04 + bh * 0.5, -4.06);
      if (i === 9 && rowIdx === 1) bk.rotation.z = 0.16;
      scene.add(bk);
      bx += bw + 0.025;
    }
  });

  // =========================================================================
  // 2. SHARED CRAFT MATERIALS
  // =========================================================================
  const antiqueBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd2b06c,
    metalness: 0.80,
    roughness: 0.26
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xdce1e5,
    metalness: 0.86,
    roughness: 0.20
  });

  // =========================================================================
  // 3. WARM HONEY-CREAM PLEATED MILK-GLASS STUDY LAMP (Back-Left)
  // =========================================================================
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-2.02, 0, -0.98);
  lampGroup.rotation.y = 0.34;
  scene.add(lampGroup);

  const lBasePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.41, 0.0),
    new THREE.Vector2(0.39, 0.05),
    new THREE.Vector2(0.31, 0.09),
    new THREE.Vector2(0.19, 0.15),
    new THREE.Vector2(0.085, 0.23),
    new THREE.Vector2(0.052, 0.32)
  ];
  const lBase = new THREE.Mesh(new THREE.LatheGeometry(lBasePts, 18), antiqueBrassMat);
  lBase.castShadow = true;
  lBase.receiveShadow = true;
  lampGroup.add(lBase);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.28, 0),
    new THREE.Vector3(-0.08, 1.04, -0.08),
    new THREE.Vector3(0.06, 1.70, 0.02),
    new THREE.Vector3(0.36, 1.84, 0.14),
    new THREE.Vector3(0.46, 1.62, 0.18)
  ]);
  const neckMesh = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 20, 0.030, 8, false), antiqueBrassMat);
  neckMesh.castShadow = true;
  lampGroup.add(neckMesh);

  const fitter = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.12, 12), antiqueBrassMat);
  fitter.position.set(0.46, 1.58, 0.18);
  lampGroup.add(fitter);

  const shadeGroup = new THREE.Group();
  shadeGroup.position.set(0.46, 1.52, 0.18);
  shadeGroup.rotation.z = -0.18;
  shadeGroup.rotation.x = 0.14;
  lampGroup.add(shadeGroup);

  const milkGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffefd0,
    emissive: new THREE.Color(0xffb452),
    emissiveIntensity: 1.45,
    roughness: 0.30,
    metalness: 0.04,
    side: THREE.DoubleSide
  });
  const bellPts = [
    new THREE.Vector2(0.10, 0.04),
    new THREE.Vector2(0.18, -0.06),
    new THREE.Vector2(0.30, -0.22),
    new THREE.Vector2(0.42, -0.38),
    new THREE.Vector2(0.50, -0.46),
    new THREE.Vector2(0.47, -0.48)
  ];
  const bellGeo = new THREE.LatheGeometry(bellPts, 24);
  const bPos = bellGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i), y = bPos.getY(i), z = bPos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.14) {
      const ang = Math.atan2(z, x);
      const flute = 1.0 + Math.sin(ang * 12) * 0.06 * Math.min(1, (-y) * 2.2);
      bPos.setX(i, x * flute);
      bPos.setZ(i, z * flute);
    }
  }
  bellGeo.computeVertexNormals();
  const tulipShade = new THREE.Mesh(bellGeo, milkGlassMat);
  tulipShade.castShadow = true;
  shadeGroup.add(tulipShade);

  const shadeGoldRim = new THREE.Mesh(new THREE.TorusGeometry(0.485, 0.012, 8, 28), antiqueBrassMat);
  shadeGoldRim.rotation.x = Math.PI / 2;
  shadeGoldRim.position.y = -0.465;
  shadeGroup.add(shadeGoldRim);

  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const bulbMesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), bulbMat);
  bulbMesh.position.y = -0.22;
  shadeGroup.add(bulbMesh);

  const pullChain = new THREE.Group();
  pullChain.position.set(0.36, 1.52, 0.16);
  const pLine = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.56, 6), antiqueBrassMat);
  pLine.position.y = -0.28;
  const pBead = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), antiqueBrassMat);
  pBead.position.y = -0.57;
  pullChain.add(pLine, pBead);
  lampGroup.add(pullChain);
  tagInteractive(lampGroup, "lamp");

  // =========================================================================
  // 4. REFINED CRYSTAL-CLEAR TRANSLUCENT GLASS TEACUP WITH GLOWING AMBER TEA
  // =========================================================================
  const cupGroup = new THREE.Group();
  cupGroup.position.set(0.24, 0, -0.34);
  scene.add(cupGroup);

  const causticMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.95),
    new THREE.MeshBasicMaterial({
      map: makeCausticGlowTexture(),
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  causticMesh.rotation.x = -Math.PI / 2;
  causticMesh.position.set(0.18, 0.008, 0.12);
  cupGroup.add(causticMesh);

  const coaster = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.48, 0.028, 12),
    new THREE.MeshStandardMaterial({
      color: 0xf4faf8,
      roughness: 0.08,
      metalness: 0.20,
      transparent: true,
      opacity: 0.34
    })
  );
  coaster.position.y = 0.014;
  cupGroup.add(coaster);

  const glassReflTex = makeCrystalGlassReflectionTexture();
  const crystalGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: glassReflTex,
    roughness: 0.05,
    metalness: 0.22,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const glassPts = [
    new THREE.Vector2(0.0, 0.03),
    new THREE.Vector2(0.23, 0.03),
    new THREE.Vector2(0.26, 0.08),
    new THREE.Vector2(0.34, 0.24),
    new THREE.Vector2(0.38, 0.48),
    new THREE.Vector2(0.40, 0.68),
    new THREE.Vector2(0.435, 0.80),
    new THREE.Vector2(0.412, 0.80),
    new THREE.Vector2(0.38, 0.68),
    new THREE.Vector2(0.355, 0.48),
    new THREE.Vector2(0.315, 0.24),
    new THREE.Vector2(0.22, 0.095),
    new THREE.Vector2(0.0, 0.09)
  ];
  const glassGeo = new THREE.LatheGeometry(glassPts, 28);
  const gPos = glassGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i), y = gPos.getY(i), z = gPos.getZ(i);
    if (y > 0.12 && y < 0.52) {
      const ang = Math.atan2(z, x);
      const rib = 1.0 + Math.sin(ang * 16) * 0.020;
      gPos.setX(i, x * rib);
      gPos.setZ(i, z * rib);
    }
  }
  glassGeo.computeVertexNormals();
  const glassBody = new THREE.Mesh(glassGeo, crystalGlassMat);
  glassBody.renderOrder = 4;
  cupGroup.add(glassBody);

  const rimTorus = new THREE.Mesh(
    new THREE.TorusGeometry(0.422, 0.012, 8, 30),
    new THREE.MeshStandardMaterial({ color: 0xffecc0, metalness: 0.72, roughness: 0.16, transparent: true, opacity: 0.78 })
  );
  rimTorus.rotation.x = Math.PI / 2;
  rimTorus.position.y = 0.80;
  rimTorus.renderOrder = 5;
  cupGroup.add(rimTorus);

  const gHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.40, 0.69, 0),
    new THREE.Vector3(0.59, 0.68, 0),
    new THREE.Vector3(0.62, 0.46, 0),
    new THREE.Vector3(0.53, 0.25, 0),
    new THREE.Vector3(0.32, 0.22, 0)
  ]);
  const gHandle = new THREE.Mesh(
    new THREE.TubeGeometry(gHandleCurve, 16, 0.028, 8, false),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x262624,
      roughness: 0.05,
      metalness: 0.22,
      transparent: true,
      opacity: 0.56
    })
  );
  gHandle.renderOrder = 4;
  cupGroup.add(gHandle);

  const amberTeaTex = makeAmberTeaTexture();
  const teaVolumeMat = new THREE.MeshStandardMaterial({
    map: amberTeaTex,
    color: 0xffb938,
    emissive: new THREE.Color(0xb85e0a),
    emissiveIntensity: 0.88,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.56,
    depthWrite: false
  });
  const teaVolume = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.27, 0.56, 24), teaVolumeMat);
  teaVolume.position.y = 0.40;
  teaVolume.renderOrder = 2;
  cupGroup.add(teaVolume);

  const teaTopMat = new THREE.MeshStandardMaterial({
    color: 0xf4ae2c,
    emissive: new THREE.Color(0x884206),
    emissiveIntensity: 0.65,
    roughness: 0.04,
    metalness: 0.22,
    transparent: true,
    opacity: 0.82
  });
  const teaTop = new THREE.Mesh(new THREE.CircleGeometry(0.372, 24), teaTopMat);
  teaTop.rotation.x = -Math.PI / 2;
  teaTop.position.y = 0.682;
  teaTop.renderOrder = 3;
  cupGroup.add(teaTop);

  const sachetGroup = new THREE.Group();
  sachetGroup.position.set(-0.02, 0.53, 0.06);
  sachetGroup.rotation.set(0.28, 0.45, -0.18);
  const sachetMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.185, 0.23, 4),
    new THREE.MeshStandardMaterial({
      color: 0xfff9e6,
      emissive: 0x3b2a10,
      roughness: 0.6,
      transparent: true,
      opacity: 0.55
    })
  );
  const teaLeaves = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.115, 0),
    new THREE.MeshStandardMaterial({ color: 0x2c4a2e, roughness: 0.8 })
  );
  teaLeaves.scale.set(1.15, 0.62, 1.0);
  teaLeaves.position.y = -0.04;
  sachetGroup.add(teaLeaves, sachetMesh);
  sachetGroup.renderOrder = 1;
  cupGroup.add(sachetGroup);

  const stringCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.02, 0.62, 0.06),
    new THREE.Vector3(-0.22, 0.81, 0.28),
    new THREE.Vector3(-0.35, 0.74, 0.37),
    new THREE.Vector3(-0.39, 0.46, 0.40)
  ]);
  const teaString = new THREE.Mesh(
    new THREE.TubeGeometry(stringCurve, 12, 0.007, 4, false),
    new THREE.MeshBasicMaterial({ color: 0xf4eee0 })
  );
  const teaTag = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.13, 0.01),
    new THREE.MeshStandardMaterial({ color: 0xf8f3e6, roughness: 0.8 })
  );
  teaTag.position.set(-0.40, 0.40, 0.41);
  teaTag.rotation.y = 0.55;
  cupGroup.add(teaString, teaTag);

  function syncCupVisual() {
    if (state.cupMode === 0) {
      teaVolume.visible = teaTop.visible = sachetGroup.visible = teaString.visible = teaTag.visible = causticMesh.visible = true;
      teaVolumeMat.map = amberTeaTex;
      teaVolumeMat.color.setHex(0xffb938);
      teaVolumeMat.emissive.setHex(0xb85e0a);
      teaVolumeMat.emissiveIntensity = 0.88;
      teaVolumeMat.opacity = 0.56;
      teaTopMat.color.setHex(0xf4ae2c);
      teaTopMat.emissive.setHex(0x884206);
      teaVolume.scale.set(1, 1, 1);
      teaVolume.position.y = 0.40;
      teaTop.position.y = 0.682;
      teaTop.scale.set(1, 1, 1);
      sachetGroup.position.y = 0.53;
      teaGlowLight.intensity = 0.78;
    } else if (state.cupMode === 1) {
      teaVolume.visible = teaTop.visible = sachetGroup.visible = teaString.visible = teaTag.visible = causticMesh.visible = true;
      teaVolumeMat.map = amberTeaTex;
      teaVolumeMat.color.setHex(0xf0a626);
      teaVolumeMat.emissive.setHex(0x984c06);
      teaVolume.scale.set(0.92, 0.54, 0.92);
      teaVolume.position.y = 0.25;
      teaTop.position.y = 0.405;
      teaTop.scale.set(0.91, 0.91, 1);
      sachetGroup.position.y = 0.30;
      teaGlowLight.intensity = 0.48;
    } else if (state.cupMode === 2) {
      teaVolume.visible = teaTop.visible = true;
      sachetGroup.visible = teaString.visible = teaTag.visible = causticMesh.visible = false;
      teaVolumeMat.map = null;
      teaVolumeMat.color.setHex(0x28130a);
      teaVolumeMat.emissive.setHex(0x180904);
      teaVolumeMat.emissiveIntensity = 0.5;
      teaVolumeMat.opacity = 0.90;
      teaTopMat.color.setHex(0x3a1c0e);
      teaTopMat.emissive.setHex(0x120602);
      teaVolume.scale.set(1, 0.96, 1);
      teaVolume.position.y = 0.39;
      teaTop.position.y = 0.66;
      teaTop.scale.set(0.99, 0.99, 1);
      teaGlowLight.intensity = 0.14;
    } else {
      teaVolume.visible = teaTop.visible = sachetGroup.visible = teaString.visible = teaTag.visible = causticMesh.visible = false;
      sachetGroup.position.y = 0.53;
      teaGlowLight.intensity = 0.0;
    }
    teaVolumeMat.needsUpdate = true;
  }
  syncCupVisual();
  tagInteractive(cupGroup, "cup");

  const steamTex = makeSteamSpriteTexture();
  const steamParticles = [];
  for (let i = 0; i < 10; i++) {
    const sm = new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0.30, depthWrite: false });
    const sp = new THREE.Sprite(sm);
    sp.userData = {
      age: i / 10,
      xOff: (Math.random() - 0.5) * 0.24,
      zOff: (Math.random() - 0.5) * 0.24,
      drift: (Math.random() - 0.5) * 0.14
    };
    scene.add(sp);
    steamParticles.push(sp);
  }

  // =========================================================================
  // 5. PUMPKIN RUM CREAM STRAWBERRY PUDDING (南瓜朗姆酒奶油草莓布丁)
  // =========================================================================
  const puddingGroup = new THREE.Group();
  puddingGroup.position.set(-0.34, 0, 0.86);
  scene.add(puddingGroup);

  const coupeGlassMat = new THREE.MeshStandardMaterial({
    color: 0xf6fbfa,
    roughness: 0.06,
    metalness: 0.18,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const coupePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.0),
    new THREE.Vector2(0.30, 0.035),
    new THREE.Vector2(0.14, 0.075),
    new THREE.Vector2(0.11, 0.14),
    new THREE.Vector2(0.40, 0.21),
    new THREE.Vector2(0.55, 0.34),
    new THREE.Vector2(0.58, 0.43),
    new THREE.Vector2(0.555, 0.435),
    new THREE.Vector2(0.46, 0.24),
    new THREE.Vector2(0.0, 0.17)
  ];
  const coupeMesh = new THREE.Mesh(new THREE.LatheGeometry(coupePts, 24), coupeGlassMat);
  coupeMesh.renderOrder = 4;
  puddingGroup.add(coupeMesh);

  // Fine white specular crystal rim on pudding glass coupe
  const coupeRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.568, 0.009, 6, 30),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.48 })
  );
  coupeRim.rotation.x = Math.PI / 2;
  coupeRim.position.y = 0.432;
  coupeRim.renderOrder = 5;
  puddingGroup.add(coupeRim);

  const caramelPool = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.35, 0.05, 18),
    new THREE.MeshStandardMaterial({ color: 0x4d1a08, roughness: 0.07, metalness: 0.16 })
  );
  caramelPool.position.y = 0.21;
  puddingGroup.add(caramelPool);

  const pumpkinMat = new THREE.MeshStandardMaterial({ color: 0xe38725, roughness: 0.40 });
  const rumGlazeMat = new THREE.MeshStandardMaterial({ color: 0x5c210a, roughness: 0.10, metalness: 0.18 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.48 });
  const strawberryMat = new THREE.MeshStandardMaterial({ map: makeStrawberryTexture(), roughness: 0.20, metalness: 0.06 });
  const mintMat = new THREE.MeshStandardMaterial({ color: 0x3d7e3e, roughness: 0.54 });

  function makeRoundedSlab(w, d, h) {
    const r = 0.055;
    const hw = w / 2 - r, hd = d / 2 - r;
    const s = new THREE.Shape();
    s.moveTo(-hw, -hd - r);
    s.lineTo(hw, -hd - r);
    s.quadraticCurveTo(hw + r, -hd - r, hw + r, -hd);
    s.lineTo(hw + r, hd);
    s.quadraticCurveTo(hw + r, hd + r, hw, hd + r);
    s.lineTo(-hw, hd + r);
    s.quadraticCurveTo(-hw - r, hd + r, -hw - r, hd);
    s.lineTo(-hw - r, -hd);
    s.quadraticCurveTo(-hw - r, -hd - r, -hw, -hd - r);
    const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }

  const creamPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.13, 0.0),
    new THREE.Vector2(0.12, 0.065),
    new THREE.Vector2(0.09, 0.13),
    new THREE.Vector2(0.048, 0.195),
    new THREE.Vector2(0.0, 0.24)
  ];
  const creamGeo = new THREE.LatheGeometry(creamPts, 18);
  const cPos = creamGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i), y = cPos.getY(i), z = cPos.getZ(i);
    const ang = Math.atan2(z, x);
    const star = 1.0 + Math.sin(ang * 8 + y * 14) * 0.14;
    cPos.setX(i, x * star);
    cPos.setZ(i, z * star);
  }
  creamGeo.computeVertexNormals();

  function makeStrawberry(scale) {
    const g = new THREE.Group();
    const sPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.065, 0.015),
      new THREE.Vector2(0.10, 0.075),
      new THREE.Vector2(0.092, 0.14),
      new THREE.Vector2(0.045, 0.195),
      new THREE.Vector2(0.0, 0.22)
    ];
    const bMesh = new THREE.Mesh(new THREE.LatheGeometry(sPts, 12), strawberryMat);
    bMesh.castShadow = true;
    g.add(bMesh);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const cl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 4), mintMat);
      cl.scale.set(1.3, 0.25, 0.55);
      cl.position.set(Math.cos(a) * 0.052, 0.012, Math.sin(a) * 0.052);
      cl.rotation.y = -a;
      g.add(cl);
    }
    g.scale.setScalar(scale);
    return g;
  }

  const pudFull = new THREE.Group();
  const pudBody = new THREE.Mesh(makeRoundedSlab(0.60, 0.35, 0.22), pumpkinMat);
  pudBody.position.set(0, 0.22, -0.02);
  pudBody.castShadow = true;
  const pudGlaze = new THREE.Mesh(makeRoundedSlab(0.61, 0.36, 0.045), rumGlazeMat);
  pudGlaze.position.set(0, 0.435, -0.02);
  pudGlaze.castShadow = true;
  pudFull.add(pudBody, pudGlaze);

  // Delicate glossy rum-caramel drips cascading down the pudding front edge!
  [[-0.18, 0.39, 0.17, 0.055], [0.06, 0.37, 0.17, 0.07], [0.24, 0.40, 0.17, 0.045]].forEach(([dx, dy, dz, len]) => {
    const drip = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), rumGlazeMat);
    drip.scale.set(0.9, len / 0.024, 0.65);
    drip.position.set(dx, dy, dz);
    pudFull.add(drip);
  });

  [[-0.22, 0.23, 0.22, 0.96], [0.02, 0.23, 0.24, 0.84], [0.21, 0.48, -0.05, 0.90]].forEach(([cx, cy, cz, sc]) => {
    const cr = new THREE.Mesh(creamGeo, creamMat);
    cr.position.set(cx, cy, cz);
    cr.scale.setScalar(sc);
    cr.castShadow = true;
    pudFull.add(cr);
  });

  const berryTop = makeStrawberry(1.0);
  berryTop.position.set(0.11, 0.49, 0.06);
  berryTop.rotation.set(0.28, 0.4, -0.35);
  pudFull.add(berryTop);

  const berryFront = makeStrawberry(0.76);
  berryFront.position.set(-0.10, 0.27, 0.23);
  berryFront.rotation.set(0.85, -0.2, 0.25);
  pudFull.add(berryFront);

  [[-0.21, 0.50, -0.06, 0.42, 0.32], [-0.12, 0.51, -0.12, -0.35, 0.42]].forEach(([mx, my, mz, rz, rx]) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.068, 7, 5), mintMat);
    leaf.scale.set(1.35, 0.2, 0.72);
    leaf.position.set(mx, my, mz);
    leaf.rotation.set(rx, 0.2, rz);
    pudFull.add(leaf);
  });
  puddingGroup.add(pudFull);

  const pudHalf = new THREE.Group();
  const pudHalfBody = new THREE.Mesh(makeRoundedSlab(0.34, 0.34, 0.22), pumpkinMat);
  pudHalfBody.position.set(0.12, 0.22, -0.02);
  const pudHalfGlaze = new THREE.Mesh(makeRoundedSlab(0.35, 0.35, 0.045), rumGlazeMat);
  pudHalfGlaze.position.set(0.12, 0.435, -0.02);
  const crHalf = new THREE.Mesh(creamGeo, creamMat);
  crHalf.position.set(0.16, 0.48, -0.04);
  crHalf.scale.setScalar(0.82);
  const bHalf = makeStrawberry(0.75);
  bHalf.position.set(0.04, 0.27, 0.21);
  bHalf.rotation.set(0.7, 0.2, 0.1);
  pudHalf.add(pudHalfBody, pudHalfGlaze, crHalf, bHalf);
  puddingGroup.add(pudHalf);

  const pudLast = new THREE.Group();
  const pudLastBody = new THREE.Mesh(makeRoundedSlab(0.18, 0.24, 0.20), pumpkinMat);
  pudLastBody.position.set(0.16, 0.22, -0.04);
  const pudLastGlaze = new THREE.Mesh(makeRoundedSlab(0.19, 0.25, 0.042), rumGlazeMat);
  pudLastGlaze.position.set(0.16, 0.415, -0.04);
  pudLast.add(pudLastBody, pudLastGlaze);
  puddingGroup.add(pudLast);

  const pSpoon = new THREE.Group();
  pSpoon.position.set(0.56, 0.02, 0.30);
  pSpoon.rotation.y = 0.55;
  const pSpoonStem = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.012, 0.028), silverMat);
  const pSpoonBowl = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 6), silverMat);
  pSpoonBowl.scale.set(1.45, 0.28, 0.9);
  pSpoonBowl.position.set(-0.30, 0, 0);
  pSpoon.add(pSpoonStem, pSpoonBowl);
  puddingGroup.add(pSpoon);

  function syncPuddingVisual() {
    pudFull.visible = state.puddingStage === 0;
    pudHalf.visible = state.puddingStage === 1;
    pudLast.visible = state.puddingStage === 2;
    caramelPool.visible = state.puddingStage <= 2;
  }
  syncPuddingVisual();
  tagInteractive(puddingGroup, "pudding");

  // =========================================================================
  // 6. AUTHENTIC DENSE BAKED CHEESECAKE (本格ベイクドチーズケーキ) + FRESH CREAM
  //    Pure creamy vanilla-ivory cheese body, thin graham biscuit base,
  //    golden-amber oven-baked crust (ZERO chocolate!), whipped cream & fork!
  // =========================================================================
  const cakeGroup = new THREE.Group();
  cakeGroup.position.set(1.06, 0, 0.44);
  cakeGroup.rotation.y = -0.32;
  scene.add(cakeGroup);

  const plateTex = makeScallopedPlateTexture();
  const cakePlateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.26, metalness: 0.04 });
  const cPlatePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.34, 0.0),
    new THREE.Vector2(0.45, 0.028),
    new THREE.Vector2(0.66, 0.088),
    new THREE.Vector2(0.68, 0.098),
    new THREE.Vector2(0.63, 0.102),
    new THREE.Vector2(0.42, 0.044),
    new THREE.Vector2(0.0, 0.038)
  ];
  const cPlateGeo = new THREE.LatheGeometry(cPlatePts, 24);
  const cpPos = cPlateGeo.attributes.position;
  const cpUv = cPlateGeo.attributes.uv;
  for (let i = 0; i < cpPos.count; i++) {
    cpUv.setXY(i, cpPos.getX(i) / 1.4 + 0.5, cpPos.getZ(i) / 1.4 + 0.5);
  }
  const cakePlate = new THREE.Mesh(cPlateGeo, cakePlateMat);
  cakePlate.castShadow = true;
  cakePlate.receiveShadow = true;
  cakeGroup.add(cakePlate);

  // Authentic creamy baked cheesecake materials (pure golden-ivory & warm amber, NO chocolate!)
  const cheeseBodyMat = new THREE.MeshStandardMaterial({ color: 0xfbf2d6, roughness: 0.52 });
  const biscuitCrustMat = new THREE.MeshStandardMaterial({ color: 0xc29258, roughness: 0.84 });
  const bakedTopMat = new THREE.MeshStandardMaterial({ map: makeBakedCheesecakeTopTexture(), roughness: 0.36 });
  const bakedBackMat = new THREE.MeshStandardMaterial({ color: 0xb06e2e, roughness: 0.48 });

  function buildBakedCheesecakeSlice(lengthRatio) {
    const g = new THREE.Group();
    // Classic Japanese kissaten wedge: pointed nose on left (-x), curved golden crust on right (+x)
    const xStart = -0.38 + (1 - lengthRatio) * 0.56;
    const xEnd = 0.30;
    const halfWStart = 0.018 + (1 - lengthRatio) * 0.175;
    const halfWEnd = 0.27;

    const s = new THREE.Shape();
    s.moveTo(xStart, -halfWStart);
    s.lineTo(xEnd, -halfWEnd);
    s.quadraticCurveTo(xEnd + 0.065, 0, xEnd, halfWEnd);
    s.lineTo(xStart, halfWStart);
    s.closePath();

    // 1. Thin toasted graham-biscuit base crust
    const baseGeo = new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: false });
    baseGeo.rotateX(-Math.PI / 2);
    const baseMesh = new THREE.Mesh(baseGeo, biscuitCrustMat);
    baseMesh.position.y = 0.048;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;

    // 2. Thick, dense, silky pale vanilla-ivory cheesecake body!
    const bodyGeo = new THREE.ExtrudeGeometry(s, { depth: 0.275, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.010, bevelSegments: 2 });
    bodyGeo.rotateX(-Math.PI / 2);
    const bodyMesh = new THREE.Mesh(bodyGeo, cheeseBodyMat);
    bodyMesh.position.y = 0.095;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;

    // 3. Golden-amber caramelized oven-baked top glaze!
    const topGeo = new THREE.ExtrudeGeometry(s, { depth: 0.026, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 2 });
    topGeo.rotateX(-Math.PI / 2);
    const topMesh = new THREE.Mesh(topGeo, bakedTopMat);
    topMesh.position.y = 0.372;
    topMesh.castShadow = true;

    // 4. Curved caramelized back oven wall (classic kissaten baked cheesecake heel)
    const backArc = new THREE.CylinderGeometry(0.285, 0.285, 0.32, 12, 1, true, Math.PI * 0.24, Math.PI * 0.52);
    const backMesh = new THREE.Mesh(backArc, bakedBackMat);
    backMesh.position.set(xEnd - 0.22, 0.235, 0);
    backMesh.scale.set(0.98, 1.0, 1.02);

    g.add(baseMesh, bodyMesh, topMesh, backMesh);
    return g;
  }

  const cakeFull = buildBakedCheesecakeSlice(1.0);
  const cakeHalf = buildBakedCheesecakeSlice(0.66);
  const cakeLast = buildBakedCheesecakeSlice(0.36);
  cakeGroup.add(cakeFull, cakeHalf, cakeLast);

  // Fresh snow-white unsweetened whipped cream rosette beside the cheesecake!
  const cakeCream = new THREE.Mesh(creamGeo, new THREE.MeshStandardMaterial({ color: 0xfffcf4, roughness: 0.44 }));
  cakeCream.scale.set(1.05, 0.92, 1.05);
  cakeCream.position.set(-0.24, 0.048, 0.23);
  cakeCream.castShadow = true;
  cakeGroup.add(cakeCream);

  // Delicate toasted biscuit crumbs (appear after bites)
  const cakeCrumbs = new THREE.Group();
  [[-0.26, 0.056, 0.06], [-0.18, 0.054, -0.04], [-0.10, 0.055, 0.12], [0.02, 0.054, 0.16], [-0.22, 0.055, -0.10]].forEach(([cx, cy, cz]) => {
    const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(0.022, 0), biscuitCrustMat);
    cr.position.set(cx, cy, cz);
    cakeCrumbs.add(cr);
  });
  cakeGroup.add(cakeCrumbs);

  const pFork = new THREE.Group();
  pFork.position.set(0.04, 0.105, 0.42);
  pFork.rotation.y = -0.18;
  pFork.add(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.012, 0.026), antiqueBrassMat));
  [-0.02, 0, 0.02].forEach((tz) => {
    const tine = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.01, 0.01), antiqueBrassMat);
    tine.position.set(-0.33, 0, tz);
    pFork.add(tine);
  });
  cakeGroup.add(pFork);

  function syncCakeVisual() {
    cakeFull.visible = state.cakeStage === 0;
    cakeHalf.visible = state.cakeStage === 1;
    cakeLast.visible = state.cakeStage === 2;
    cakeCream.visible = state.cakeStage <= 1;
    cakeCrumbs.visible = state.cakeStage >= 1;
  }
  syncCakeVisual();
  tagInteractive(cakeGroup, "cake");

  // =========================================================================
  // 7. ROASTED GLOSSY MAHOGANY CHESTNUTS (栗子) ON SMALL CELADON DISH
  // =========================================================================
  const chestnutGroup = new THREE.Group();
  chestnutGroup.position.set(-0.78, 0, -0.66);
  scene.add(chestnutGroup);

  const celadonMat = new THREE.MeshStandardMaterial({ color: 0xc2d4c8, roughness: 0.22, metalness: 0.05 });
  const dishPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.40, 0.068),
    new THREE.Vector2(0.42, 0.088),
    new THREE.Vector2(0.39, 0.092),
    new THREE.Vector2(0.22, 0.032),
    new THREE.Vector2(0.0, 0.028)
  ];
  const chestnutDish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 18), celadonMat);
  chestnutDish.castShadow = true;
  chestnutDish.receiveShadow = true;
  chestnutGroup.add(chestnutDish);

  const chestnutShellMat = new THREE.MeshStandardMaterial({ color: 0x5c230f, roughness: 0.14, metalness: 0.14 });
  const chestnutHilumMat = new THREE.MeshStandardMaterial({ color: 0xdcc29e, roughness: 0.85 });
  const chestnutFleshMat = new THREE.MeshStandardMaterial({ color: 0xf2c852, emissive: 0x362404, roughness: 0.52 });

  function makeChestnut(isCracked) {
    const g = new THREE.Group();
    const cPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.13, 0.015),
      new THREE.Vector2(0.17, 0.08),
      new THREE.Vector2(0.155, 0.165),
      new THREE.Vector2(0.092, 0.24),
      new THREE.Vector2(0.028, 0.295),
      new THREE.Vector2(0.0, 0.34)
    ];
    const shellGeo = new THREE.LatheGeometry(cPts, 14);
    shellGeo.scale(1.06, 0.94, 0.78);
    const shell = new THREE.Mesh(shellGeo, chestnutShellMat);
    shell.castShadow = true;
    g.add(shell);

    const hilum = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.028, 12), chestnutHilumMat);
    hilum.scale.set(1.02, 1.0, 0.76);
    hilum.position.y = 0.014;
    g.add(hilum);

    if (isCracked) {
      const kernel = new THREE.Mesh(new THREE.SphereGeometry(0.128, 10, 10), chestnutFleshMat);
      kernel.scale.set(1.02, 1.08, 0.82);
      kernel.position.set(0.035, 0.16, 0.055);
      kernel.castShadow = true;
      g.add(kernel);
    }
    return g;
  }

  const ch1 = makeChestnut(false);
  ch1.position.set(-0.14, 0.04, -0.06);
  ch1.rotation.set(0.42, 0.45, 0.65);

  const ch2 = makeChestnut(false);
  ch2.position.set(0.15, 0.04, -0.07);
  ch2.rotation.set(-0.32, -0.65, -0.52);

  const ch3Closed = makeChestnut(false);
  ch3Closed.position.set(0.02, 0.042, 0.12);
  ch3Closed.rotation.set(0.68, 0.2, -0.22);
  ch3Closed.visible = !state.chestnutOpen;

  const ch3Cracked = makeChestnut(true);
  ch3Cracked.position.set(0.02, 0.042, 0.12);
  ch3Cracked.rotation.set(0.58, 0.15, -0.16);
  ch3Cracked.visible = state.chestnutOpen;

  chestnutGroup.add(ch1, ch2, ch3Closed, ch3Cracked);
  tagInteractive(chestnutGroup, "chestnut");

  // =========================================================================
  // 8. ADORABLE MOCHI-ROUND KYOTO PORCELAIN BUNNY (玉兔)
  //    Facing gracefully toward the viewer (-0.82 rad around Y) so both big
  //    sparkling eyes, rosy sakura cheeks, button nose & tilted ears shine!
  // =========================================================================
  const rabbitGroup = new THREE.Group();
  rabbitGroup.position.set(-1.32, 0, 0.46);
  rabbitGroup.rotation.y = -0.82; // Negative Y turns +X face lovingly toward +Z viewer camera!
  scene.add(rabbitGroup);

  const bunnyPorcelainMat = new THREE.MeshStandardMaterial({
    color: 0xf7f8f3,
    roughness: 0.16,
    metalness: 0.04
  });
  const sakuraGlazeMat = new THREE.MeshStandardMaterial({
    color: 0xebaeb6,
    emissive: 0x381218,
    roughness: 0.28
  });
  const cheekBlushMat = new THREE.MeshStandardMaterial({
    color: 0xf29ca8,
    emissive: 0x421218,
    roughness: 0.35,
    transparent: true,
    opacity: 0.72
  });
  const obsidianEyeMat = new THREE.MeshStandardMaterial({
    color: 0x181111,
    roughness: 0.05,
    metalness: 0.25
  });
  const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Soft mochi-plump tucked bunny loaf body!
  const rBody = new THREE.Mesh(new THREE.SphereGeometry(0.245, 18, 16), bunnyPorcelainMat);
  rBody.scale.set(1.12, 0.90, 0.98);
  rBody.position.set(-0.04, 0.195, 0);
  rBody.castShadow = true;
  rBody.receiveShadow = true;
  rabbitGroup.add(rBody);

  // Fluffy big cotton pom-pom tail!
  const rTail = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), bunnyPorcelainMat);
  rTail.position.set(-0.29, 0.145, 0);
  rTail.castShadow = true;
  rabbitGroup.add(rTail);

  // Cute tucked tiny round forepaws
  [-0.075, 0.075].forEach((pz) => {
    const paw = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), bunnyPorcelainMat);
    paw.scale.set(1.22, 0.72, 0.88);
    paw.position.set(0.175, 0.052, pz);
    paw.castShadow = true;
    rabbitGroup.add(paw);
  });

  // Delicate spun-gold silk collar thread + tiny pearl charm under chin
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.142, 0.011, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0xd9b870, metalness: 0.78, roughness: 0.24 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.rotation.y = 0.26;
  collar.position.set(0.085, 0.27, 0);
  rabbitGroup.add(collar);

  const charmPearl = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe8b0, metalness: 0.65, roughness: 0.18 })
  );
  charmPearl.position.set(0.225, 0.23, 0);
  rabbitGroup.add(charmPearl);

  // Chubby round bunny head (tilted slightly up & cozy!)
  const rHeadGroup = new THREE.Group();
  rHeadGroup.position.set(0.105, 0.375, 0);
  rHeadGroup.rotation.z = -0.06;
  rabbitGroup.add(rHeadGroup);

  const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.182, 18, 16), bunnyPorcelainMat);
  rHead.scale.set(1.04, 0.94, 1.08);
  rHead.castShadow = true;
  rHeadGroup.add(rHead);

  // Chubby soft cheeks puffing gently outward!
  [-0.095, 0.095].forEach((cz) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), bunnyPorcelainMat);
    cheek.scale.set(0.92, 0.85, 0.95);
    cheek.position.set(0.10, -0.042, cz);
    rHeadGroup.add(cheek);

    // Soft rosy sakura cheek blush dot!
    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), cheekBlushMat);
    blush.scale.set(0.45, 0.68, 1.0);
    blush.position.set(0.148, -0.036, cz * 1.18);
    rHeadGroup.add(blush);
  });

  // Adorable tiny pink button nose!
  const rNose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), sakuraGlazeMat);
  rNose.scale.set(0.75, 0.72, 1.15);
  rNose.position.set(0.186, -0.015, 0);
  rHeadGroup.add(rNose);

  // Big glossy obsidian eyes + bright white anime/porcelain catchlights!
  [-0.086, 0.086].forEach((ez) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.029, 10, 10), obsidianEyeMat);
    eye.position.set(0.155, 0.026, ez);
    rHeadGroup.add(eye);
    // Tiny sparkling white highlight dot inside each eye!
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.010, 6, 6), eyeGlintMat);
    glint.position.set(0.178, 0.038, ez + (ez > 0 ? 0.008 : -0.008));
    rHeadGroup.add(glint);
  });

  // Plush, wider, softly rounded ceramic ears (playful slight asymmetric tilt!)
  const rEarLeft = new THREE.Group();
  const rEarRight = new THREE.Group();
  [
    [rEarLeft, -0.068, 0.24, -0.22],
    [rEarRight, 0.068, 0.06, 0.26]
  ].forEach(([earPivot, ez, rotZ, rotX]) => {
    earPivot.position.set(-0.015, 0.135, ez);
    earPivot.rotation.set(rotX, 0, rotZ);
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 14), bunnyPorcelainMat);
    outer.scale.set(0.68, 2.75, 0.88);
    outer.position.y = 0.145;
    outer.castShadow = true;
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 12), sakuraGlazeMat);
    inner.scale.set(0.38, 2.05, 0.60);
    inner.position.set(0.024, 0.145, 0);
    earPivot.add(outer, inner);
    rHeadGroup.add(earPivot);
  });
  tagInteractive(rabbitGroup, "rabbit");

  // =========================================================================
  // 9. TURNED BRASS CANDLESTICK + FLICKERING FLAME + CULTIST PALE MOTH
  // =========================================================================
  const candleGroup = new THREE.Group();
  candleGroup.position.set(1.76, 0, -0.96);
  scene.add(candleGroup);

  const holderPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.27, 0.0),
    new THREE.Vector2(0.25, 0.045),
    new THREE.Vector2(0.15, 0.095),
    new THREE.Vector2(0.065, 0.17),
    new THREE.Vector2(0.088, 0.30),
    new THREE.Vector2(0.052, 0.45),
    new THREE.Vector2(0.078, 0.56),
    new THREE.Vector2(0.18, 0.63),
    new THREE.Vector2(0.19, 0.67),
    new THREE.Vector2(0.11, 0.66),
    new THREE.Vector2(0.075, 0.63)
  ];
  const holderMesh = new THREE.Mesh(new THREE.LatheGeometry(holderPts, 16), antiqueBrassMat);
  holderMesh.castShadow = true;
  holderMesh.receiveShadow = true;
  candleGroup.add(holderMesh);

  const waxMat = new THREE.MeshStandardMaterial({ color: 0xf2e9da, roughness: 0.62 });
  const waxBody = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.084, 0.54, 12), waxMat);
  waxBody.position.y = 0.91;
  waxBody.castShadow = true;
  candleGroup.add(waxBody);

  [[0.07, 1.09, 0.02, 0.026], [-0.064, 1.01, 0.04, 0.02], [0.02, 1.13, 0.07, 0.022]].forEach(([dx, dy, dz, r]) => {
    const drip = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 7), waxMat);
    drip.scale.set(0.8, 1.6, 0.8);
    drip.position.set(dx, dy, dz);
    candleGroup.add(drip);
  });

  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.011, 0.075, 5),
    new THREE.MeshBasicMaterial({ color: 0x1c1410 })
  );
  wick.position.y = 1.21;
  candleGroup.add(wick);

  const flameGroup = new THREE.Group();
  flameGroup.position.y = 1.30;
  const outerFlame = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff9f3a }));
  outerFlame.scale.set(0.72, 1.95, 0.72);
  const innerFlame = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff8dc }));
  innerFlame.scale.set(0.65, 1.7, 0.65);
  innerFlame.position.y = -0.022;
  flameGroup.add(outerFlame, innerFlame);
  candleGroup.add(flameGroup);
  tagInteractive(candleGroup, "candle");

  const mothGroup = new THREE.Group();
  const mothWingMat = new THREE.MeshStandardMaterial({ color: 0xf8f0dc, emissive: 0x524228, roughness: 0.65, side: THREE.DoubleSide });
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.quadraticCurveTo(0.09, 0.07, 0.13, 0.02);
  wingShape.quadraticCurveTo(0.12, -0.05, 0.06, -0.07);
  wingShape.lineTo(0, -0.03);
  const wingGeo = new THREE.ShapeGeometry(wingShape);

  const mothLeftPivot = new THREE.Group();
  const leftWing = new THREE.Mesh(wingGeo, mothWingMat);
  leftWing.rotation.x = -Math.PI / 2;
  leftWing.scale.x = -1;
  mothLeftPivot.add(leftWing);

  const mothRightPivot = new THREE.Group();
  const rightWing = new THREE.Mesh(wingGeo, mothWingMat);
  rightWing.rotation.x = -Math.PI / 2;
  mothRightPivot.add(rightWing);

  const mothBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.01, 0.08, 6),
    new THREE.MeshStandardMaterial({ color: 0x4b3b2c, roughness: 0.8 })
  );
  mothBody.rotation.x = Math.PI / 2;
  mothGroup.add(mothBody, mothLeftPivot, mothRightPivot);
  scene.add(mothGroup);

  // =========================================================================
  // 10. SNOW-WHITE AVALANCHE ROSE (白雪山) IN SLENDER CRYSTAL VASE
  // =========================================================================
  const roseGroup = new THREE.Group();
  roseGroup.position.set(1.96, 0, 0.64);
  scene.add(roseGroup);

  const vasePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.16, 0.0),
    new THREE.Vector2(0.19, 0.14),
    new THREE.Vector2(0.15, 0.29),
    new THREE.Vector2(0.09, 0.44),
    new THREE.Vector2(0.11, 0.56),
    new THREE.Vector2(0.09, 0.56),
    new THREE.Vector2(0.075, 0.43),
    new THREE.Vector2(0.14, 0.14),
    new THREE.Vector2(0.0, 0.04)
  ];
  const vaseMesh = new THREE.Mesh(new THREE.LatheGeometry(vasePts, 16), coupeGlassMat);
  vaseMesh.renderOrder = 3;
  roseGroup.add(vaseMesh);

  const waterMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.138, 0.155, 0.21, 14),
    new THREE.MeshStandardMaterial({ color: 0xbdd8dc, roughness: 0.1, transparent: true, opacity: 0.34 })
  );
  waterMesh.position.y = 0.14;
  roseGroup.add(waterMesh);

  const roseStemPivot = new THREE.Group();
  roseStemPivot.position.y = 0.08;
  roseGroup.add(roseStemPivot);

  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b5949, roughness: 0.68 });
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.03, 0.42, 0.01),
    new THREE.Vector3(-0.07, 0.88, 0.04)
  ]);
  roseStemPivot.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 12, 0.017, 6, false), stemMat));

  [[-0.14, 0.64, 0.04, 0.55, 0.25], [0.06, 0.71, -0.02, -0.62, -0.2]].forEach(([lx, ly, lz, rz, rx]) => {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.086, 8, 6), stemMat);
    leaf.scale.set(1.35, 0.18, 0.65);
    leaf.position.set(lx, ly, lz);
    leaf.rotation.set(rx, 0, rz);
    roseStemPivot.add(leaf);
  });

  const bloomGroup = new THREE.Group();
  bloomGroup.position.set(-0.08, 0.94, 0.04);
  bloomGroup.rotation.set(0.32, -0.2, 0.14);
  roseStemPivot.add(bloomGroup);

  const outerPetalMat = new THREE.MeshStandardMaterial({ color: 0xf8f8f2, roughness: 0.44, side: THREE.DoubleSide });
  const innerPetalMat = new THREE.MeshStandardMaterial({ color: 0xe6eee0, roughness: 0.42, side: THREE.DoubleSide });
  const petalGeo = new THREE.SphereGeometry(0.105, 8, 8, 0, Math.PI * 0.9, 0.15, Math.PI * 0.72);

  for (let i = 0; i < 14; i++) {
    const ring = i < 5 ? 0 : i < 10 ? 1 : 2;
    const angle = i * 2.39996;
    const rad = ring === 0 ? 0.030 : ring === 1 ? 0.068 : 0.108;
    const tilt = ring === 0 ? 0.22 : ring === 1 ? 0.54 : 0.88;
    const p = new THREE.Mesh(petalGeo, ring === 0 ? innerPetalMat : outerPetalMat);
    p.scale.setScalar(ring === 0 ? 0.55 : ring === 1 ? 0.82 : 1.02);
    p.position.set(Math.cos(angle) * rad, -ring * 0.015, Math.sin(angle) * rad);
    p.rotation.set(Math.sin(angle) * tilt, -angle, -Math.cos(angle) * tilt);
    p.castShadow = true;
    bloomGroup.add(p);
  }
  tagInteractive(roseGroup, "rose");

  const activePetals = [];
  const restingPetals = [];
  const fallenPetalGeo = new THREE.SphereGeometry(0.066, 6, 5, 0, Math.PI, 0, Math.PI * 0.55);
  function spawnRosePetal() {
    const p = new THREE.Mesh(fallenPetalGeo, outerPetalMat);
    p.position.set(
      roseGroup.position.x - 0.08 + (Math.random() - 0.5) * 0.12,
      0.98,
      roseGroup.position.z + (Math.random() - 0.5) * 0.12
    );
    p.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    p.userData = {
      vx: -0.25 - Math.random() * 0.45,
      vy: -0.22 - Math.random() * 0.12,
      vz: (Math.random() - 0.4) * 0.28,
      phase: Math.random() * 6.28
    };
    scene.add(p);
    activePetals.push(p);
  }

  // =========================================================================
  // 11. OPEN CREAM LINEN STUDY NOTEBOOK & BRASS FOUNTAIN PEN (Front-Left)
  // =========================================================================
  const notebookGroup = new THREE.Group();
  notebookGroup.position.set(-2.05, 0.025, 1.38);
  notebookGroup.rotation.y = 0.24;
  scene.add(notebookGroup);

  const nbCover = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.025, 1.04),
    new THREE.MeshStandardMaterial({ color: 0x4a5e55, roughness: 0.82 })
  );
  nbCover.castShadow = true;
  nbCover.receiveShadow = true;
  notebookGroup.add(nbCover);

  const nbPages = new THREE.Mesh(
    new THREE.BoxGeometry(1.44, 0.036, 0.96),
    new THREE.MeshStandardMaterial({ map: makeNotebookPageTexture(), roughness: 0.78 })
  );
  nbPages.position.y = 0.022;
  nbPages.receiveShadow = true;
  notebookGroup.add(nbPages);

  const turnPagePivot = new THREE.Group();
  turnPagePivot.position.set(0, 0.044, 0);
  const turnPage = new THREE.Mesh(
    new THREE.PlaneGeometry(0.70, 0.94),
    new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.76, side: THREE.DoubleSide })
  );
  turnPage.rotation.x = -Math.PI / 2;
  turnPage.position.x = 0.35;
  turnPagePivot.add(turnPage);
  turnPagePivot.visible = false;
  notebookGroup.add(turnPagePivot);

  const pen = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.018, 0.76, 8),
    new THREE.MeshStandardMaterial({ color: 0x2e221b, roughness: 0.35, metalness: 0.2 })
  );
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.42;
  pen.position.set(0.32, 0.06, 0.26);
  const penRing = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), antiqueBrassMat);
  penRing.rotation.z = Math.PI / 2;
  penRing.rotation.y = 0.42;
  penRing.position.set(0.24, 0.06, 0.22);
  notebookGroup.add(pen, penRing);
  tagInteractive(notebookGroup, "notebook");

  // --- FLOATING GOLDEN SPARKLES ---
  const sparkles = [];
  const sparkleGeo = new THREE.OctahedronGeometry(0.034, 0);
  const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });
  function spawnSparkles(x, y, z, count) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(sparkleGeo, sparkleMat.clone());
      m.position.set(x + (Math.random() - 0.5) * 0.32, y + Math.random() * 0.14, z + (Math.random() - 0.5) * 0.32);
      m.userData = { vy: 0.40 + Math.random() * 0.28, life: 1.0 };
      scene.add(m);
      sparkles.push(m);
    }
  }

  // =========================================================================
  // Raycasting & Pointer Interactions
  // =========================================================================
  const raycaster = new THREE.Raycaster();

  function updatePointer(e) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    state.pointerNdc.set(nx, ny);
    state.parallaxTarget.x = nx * 0.26;
    state.parallaxTarget.y = ny * 0.13;
  }

  function pickObject() {
    raycaster.setFromCamera(state.pointerNdc, camera);
    const hits = raycaster.intersectObjects(clickables, false);
    return hits.length ? hits[0].object.userData.interactId : null;
  }

  function handleInteract(id) {
    if (!id) return;
    if (id === "lamp") {
      state.lampOn = !state.lampOn;
      state.lampPull = 1.0;
      playFoley("lamp_pull");
      showWhisper(state.lampOn ? "雪夜の灯り" : "雪の朝");
    } else if (id === "candle") {
      state.candleOn = !state.candleOn;
      playFoley("candle_puff");
      showWhisper(state.candleOn ? "灯をともす" : "静かな煙");
    } else if (id === "cup") {
      state.cupMode = (state.cupMode + 1) % 4;
      state.cupBounce = 1.0;
      syncCupVisual();
      // Authentic matching sound: pouring fresh tea/coffee vs cozy sipping tea vs setting empty glass down!
      if (state.cupMode === 1) {
        playFoley("tea_sip");
      } else if (state.cupMode === 0 || state.cupMode === 2) {
        playFoley("tea_pour");
      } else {
        playFoley("glass_set");
      }
      showWhisper(["淹れたての香り", "ひとくち", "深煎り", "おかわり"][state.cupMode]);
    } else if (id === "pudding") {
      state.puddingStage = (state.puddingStage + 1) % 4;
      state.puddingBounce = 1.0;
      syncPuddingVisual();
      playFoley("pudding_spoon");
      showWhisper(["かぼちゃとラム", "なめらか", "カラメルの余韻", "ごちそうさま"][state.puddingStage]);
    } else if (id === "cake") {
      state.cakeStage = (state.cakeStage + 1) % 4;
      state.cakeBounce = 1.0;
      syncCakeVisual();
      playFoley(state.cakeStage === 0 ? "glass_set" : "cake_fork");
      showWhisper(["もう一皿", "濃厚でなめらか", "あと少し", "ごちそうさま"][state.cakeStage]);
    } else if (id === "chestnut") {
      state.chestnutOpen = !state.chestnutOpen;
      state.chestnutBounce = 1.0;
      ch3Closed.visible = !state.chestnutOpen;
      ch3Cracked.visible = state.chestnutOpen;
      playFoley("chestnut_pop");
      if (state.chestnutOpen) spawnSparkles(chestnutGroup.position.x, 0.28, chestnutGroup.position.z, 3);
      showWhisper(state.chestnutOpen ? "ほくほくの栗" : "秋の実り");
    } else if (id === "rabbit") {
      state.rabbitHappy = 1.65;
      playFoley("bunny_cute");
      spawnSparkles(rabbitGroup.position.x, 0.54, rabbitGroup.position.z, 4);
      showWhisper("ふわっ");
    } else if (id === "rose") {
      state.roseSway = 1.2;
      spawnRosePetal();
      playFoley("rose_petal");
      showWhisper("ひとひら");
    } else if (id === "notebook") {
      state.pageFlip = 1.0;
      playFoley("page_turn");
      const note = STUDY_NOTES[noteIdx % STUDY_NOTES.length];
      noteIdx++;
      showWhisper(note);
    }
  }

  canvas.addEventListener("mousemove", (e) => {
    updatePointer(e);
    const hit = pickObject();
    state.hoverId = hit;
    canvas.style.cursor = hit ? "pointer" : "default";
  });

  canvas.addEventListener("mouseleave", () => {
    state.hoverId = null;
    state.parallaxTarget.x = 0;
    state.parallaxTarget.y = 0;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener("click", (e) => {
    updatePointer(e);
    handleInteract(pickObject());
  });

  if (kDialog && kExpand && kClose && inlineMount && dialogMount) {
    kExpand.addEventListener("click", () => {
      dialogMount.appendChild(canvas);
      kDialog.showModal();
    });
    const restoreCanvas = () => {
      if (canvas.parentElement !== inlineMount) {
        inlineMount.appendChild(canvas);
      }
    };
    kClose.addEventListener("click", () => {
      kDialog.close();
      restoreCanvas();
    });
    kDialog.addEventListener("close", restoreCanvas);
    kDialog.addEventListener("click", (e) => {
      if (e.target === kDialog) kDialog.close();
    });
  }

  // =========================================================================
  // Animation & Rendering Loop
  // =========================================================================
  const tmpColor = new THREE.Color();
  let last = performance.now();

  function renderFrame(dt) {
    state.time += dt;
    const t = state.time;

    const targetLamp = state.lampOn ? 1.0 : 0.0;
    state.lampMix += (targetLamp - state.lampMix) * Math.min(1, dt * 4.2);
    const m = state.lampMix;

    tmpColor.copy(bgMorning).lerp(bgEvening, m);
    scene.background.copy(tmpColor);
    scene.fog.color.copy(tmpColor);
    scene.fog.density = 0.020 + m * 0.036;
    postMat.uniforms.uLampMix.value = m;

    hemiLight.intensity = 1.28 - m * 0.92;
    windowLight.intensity = 1.28 - m * 0.96;
    // Let the snowy winter pine forest & crescent moon glow vividly even in cozy evening lamplight!
    winMat.color.setRGB(
      1.08 - m * 0.14,
      1.10 - m * 0.12,
      1.14 - m * 0.06
    );

    studyLampLight.intensity = 0.14 + m * 2.75;
    milkGlassMat.emissiveIntensity = 0.08 + m * 1.48;
    bulbMat.color.setRGB(
      0.72 + m * 0.28,
      0.70 + m * 0.27,
      0.66 + m * 0.20
    );
    if (state.lampPull > 0) {
      state.lampPull = Math.max(0, state.lampPull - dt * 3.8);
      pullChain.position.y = 1.52 - Math.sin(state.lampPull * Math.PI) * 0.12;
    }

    const flicker = state.candleOn
      ? (0.86 + Math.sin(t * 11.4) * 0.08 + Math.sin(t * 24.3) * 0.06)
      : 0;
    flameGroup.visible = state.candleOn;
    candleLight.intensity = state.candleOn ? (0.78 + m * 1.02) * flicker : 0;
    if (state.candleOn) {
      flameGroup.scale.set(0.95 + Math.sin(t * 15) * 0.08, flicker, 0.95);
      flameGroup.rotation.z = Math.sin(t * 8.3) * 0.08;
      mothGroup.visible = true;
      const ma = t * 1.55;
      mothGroup.position.set(
        candleGroup.position.x + Math.cos(ma) * 0.42,
        1.45 + Math.sin(ma * 1.7) * 0.12,
        candleGroup.position.z + Math.sin(ma) * 0.34
      );
      mothGroup.rotation.y = -ma + Math.PI / 2;
      const flap = Math.sin(t * 28) * 0.72;
      mothLeftPivot.rotation.z = flap;
      mothRightPivot.rotation.z = -flap;
    } else {
      mothGroup.visible = false;
    }

    if (state.cupBounce > 0) state.cupBounce = Math.max(0, state.cupBounce - dt * 4.5);
    cupGroup.position.y = Math.sin(state.cupBounce * Math.PI) * 0.075 + (state.hoverId === "cup" ? 0.025 : 0);
    if (sachetGroup.visible) {
      sachetGroup.rotation.y = 0.45 + Math.sin(t * 0.9) * 0.15;
    }

    if (state.puddingBounce > 0) state.puddingBounce = Math.max(0, state.puddingBounce - dt * 4.5);
    puddingGroup.position.y = Math.sin(state.puddingBounce * Math.PI) * 0.06 + (state.hoverId === "pudding" ? 0.025 : 0);

    if (state.cakeBounce > 0) state.cakeBounce = Math.max(0, state.cakeBounce - dt * 4.5);
    cakeGroup.position.y = Math.sin(state.cakeBounce * Math.PI) * 0.06 + (state.hoverId === "cake" ? 0.025 : 0);

    if (state.chestnutBounce > 0) state.chestnutBounce = Math.max(0, state.chestnutBounce - dt * 4.5);
    chestnutGroup.position.y = Math.sin(state.chestnutBounce * Math.PI) * 0.06 + (state.hoverId === "chestnut" ? 0.025 : 0);

    // Cute bunny breathing, joyful hop, bouncy ear wiggle & head tilt when petted!
    if (state.rabbitHappy > 0) {
      state.rabbitHappy = Math.max(0, state.rabbitHappy - dt);
      rabbitGroup.position.y = Math.abs(Math.sin(state.rabbitHappy * 9.8)) * 0.13;
      rHeadGroup.rotation.x = Math.sin(state.rabbitHappy * 12) * 0.14;
      rEarLeft.rotation.z = 0.24 + Math.sin(state.rabbitHappy * 22) * 0.22;
      rEarRight.rotation.z = 0.06 - Math.sin(state.rabbitHappy * 22) * 0.22;
      cheekBlushMat.opacity = 0.92;
    } else {
      rabbitGroup.position.y = state.hoverId === "rabbit" ? 0.028 : 0;
      rHeadGroup.rotation.x = Math.sin(t * 1.1) * 0.035;
      rEarLeft.rotation.z = 0.24 + Math.sin(t * 1.4) * 0.025;
      rEarRight.rotation.z = 0.06 - Math.sin(t * 1.4) * 0.025;
      cheekBlushMat.opacity = 0.72;
    }

    if (state.roseSway > 0) state.roseSway = Math.max(0, state.roseSway - dt * 1.6);
    roseStemPivot.rotation.z = state.roseSway > 0
      ? Math.sin(state.roseSway * 22) * state.roseSway * 0.12
      : Math.sin(t * 1.2) * 0.015;

    if (state.pageFlip > 0) {
      state.pageFlip = Math.max(0, state.pageFlip - dt * 2.2);
      turnPagePivot.visible = true;
      turnPagePivot.rotation.z = (1.0 - state.pageFlip) * Math.PI;
    } else {
      turnPagePivot.visible = false;
    }
    notebookGroup.position.y = 0.025 + (state.hoverId === "notebook" ? 0.018 : 0);

    // Gently falling 3D winter snowflakes drifting outside the window glass!
    snowFlakes.forEach((fl) => {
      fl.position.y -= fl.userData.vy * dt;
      fl.position.x += Math.sin(t * fl.userData.swaySpd + fl.userData.phase) * fl.userData.swayAmp * dt;
      if (fl.position.y < 0.42) {
        fl.position.y = 3.32;
        fl.position.x = -3.45 + Math.random() * 5.8;
      }
    });

    const isHot = state.cupMode === 0 || state.cupMode === 2;
    steamParticles.forEach((sp) => {
      sp.userData.age += dt * 0.36;
      if (sp.userData.age > 1) {
        sp.userData.age = 0;
        sp.userData.xOff = (Math.random() - 0.5) * 0.22;
        sp.userData.zOff = (Math.random() - 0.5) * 0.22;
      }
      const a = sp.userData.age;
      sp.visible = isHot;
      if (isHot) {
        sp.position.set(
          cupGroup.position.x + sp.userData.xOff + Math.sin(t * 1.9 + a * 5) * 0.06,
          0.84 + a * 0.85,
          cupGroup.position.z + sp.userData.zOff + sp.userData.drift * a
        );
        const s = 0.16 + a * 0.34;
        sp.scale.set(s, s, 1);
        sp.material.opacity = Math.sin(a * Math.PI) * (0.30 + m * 0.16);
      }
    });

    for (let i = activePetals.length - 1; i >= 0; i--) {
      const p = activePetals[i];
      p.userData.phase += dt * 4.0;
      p.position.x += (p.userData.vx + Math.sin(p.userData.phase) * 0.22) * dt;
      p.position.y += p.userData.vy * dt;
      p.position.z += p.userData.vz * dt;
      p.rotation.x += dt * 1.8;
      p.rotation.z += dt * 1.4;
      if (p.position.y <= 0.014) {
        p.position.y = 0.014;
        p.rotation.set(0, Math.random() * Math.PI * 2, 0);
        activePetals.splice(i, 1);
        restingPetals.push(p);
        if (restingPetals.length > 8) {
          const old = restingPetals.shift();
          scene.remove(old);
        }
      }
    }

    for (let i = sparkles.length - 1; i >= 0; i--) {
      const sp = sparkles[i];
      sp.position.y += sp.userData.vy * dt;
      sp.rotation.y += dt * 5;
      sp.userData.life -= dt * 1.15;
      sp.scale.setScalar(Math.max(0.01, sp.userData.life));
      if (sp.userData.life <= 0) {
        scene.remove(sp);
        sparkles.splice(i, 1);
      }
    }

    state.parallax.x += (state.parallaxTarget.x - state.parallax.x) * Math.min(1, dt * 5.0);
    state.parallax.y += (state.parallaxTarget.y - state.parallax.y) * Math.min(1, dt * 5.0);
    camera.position.set(
      camBase.x + state.parallax.x,
      camBase.y + state.parallax.y,
      camBase.z
    );
    camera.lookAt(camTarget);

    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);

    renderer.setRenderTarget(null);
    renderer.render(postScene, postCamera);
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    renderFrame(dt);
    window.requestAnimationFrame(tick);
  }

  renderFrame(0.016);
  window.requestAnimationFrame(tick);
})();
