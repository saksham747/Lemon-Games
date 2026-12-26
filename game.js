"use strict";

/* =====================================================================
   DUM SHARAADS: hold the phone to your forehead, friends give
   clues, tilt forward when you guess the word, backward to skip it.
   Screens, in order: start menu, bundle and timer, 3-2-1, play, results.
     1. Settings
     2. Game state and screens
     3. Bundles and words
     4. A round       (3-2-1, play, results)
     5. Sound         (music, effects and the countdown voice)
     6. Input         (tilting the phone, or the buttons and arrow keys)
     7. Camera        (placeholder: recording will plug in here)
     8. Add to home screen
     9. Main loop
   ===================================================================== */

// ---------------------------------------------------------------- 1. SETTINGS
const TIMER_MIN    = 10;        // the timer slider, in seconds
const TIMER_MAX    = 120;
const TIMER_STEP   = 5;
const TIMER_START  = 30;        // where the slider begins
const FIRST_BUNDLE = "Sports";  // the bundle picked to begin with. The bundles themselves are in words.js
const CUES         = [          // heard at 3, 2 and 1: where each word is in the countdown recording, in seconds
  { word: "Lights", from: 1.18, length: 0.34 },
  { word: "Camera", from: 1.92, length: 0.55 },
  { word: "Action", from: 2.84, length: 0.55 },
];
const COUNTDOWN    = CUES.length;                      // seconds to get the phone up to your forehead
const BOARD_TIME   = 0.8;       // seconds the gold "got it" or red "skipped" board stays up before the next word
const END_HOLD     = 1;         // seconds the End button must be held, so a stray finger does not end the round
const LOW_TIME     = 7;         // the clock turns red and tick-tocks for the last this-many seconds
const OVER_DELAY   = 1;         // seconds the buzzer gets to itself before the game over music
const MUSIC_VOLUME = 0.5;       // 0 to 1 (iPhones ignore this and use the volume buttons)
const SOUND_FILES  = {
  menu: "Sounds/Start menu music.mp3",
  over: "Sounds/Game over music.mp3",
  got:  "Sounds/Got it.mp3",
  skip: "Sounds/Skip.mp3",
  countdown: "Sounds/Lights Camera Action.mp3",
};
const WORD_MAX_PX  = 300;       // biggest and smallest lettering for the word (it is fitted to the screen)
const WORD_MIN_PX  = 24;
const TILT_ANGLE   = 45;        // degrees from the starting position that count as a tilt
const REARM_ANGLE  = 20;        // come back to within this many before the next tilt can count
const MAX_START    = 25;        // the furthest from upright (degrees) accepted as a starting position
const TILT_SMOOTH  = 0.1;       // seconds of smoothing, so a shake or a bump is not a tilt
const REMIND_AFTER = 3;         // seconds into the first round before the "add to home screen" reminder
const REMIND_FOR   = 10;        // it then leaves by itself: the player cannot see it to close it

// ---------------------------------------------------------------- 2. GAME STATE AND SCREENS
const $ = id => document.getElementById(id);
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
               (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // iPads claim to be Macs

let screen_ = "title";    // "title" | "setup" | "leader" | "play" | "over"
let bundle = FIRST_BUNDLE;
let roundTime = TIMER_START;   // seconds per turn, from the slider
let timeLeft = 0;         // seconds left on this screen's clock (leader and play)
let cued = 0;             // the 3, 2 or 1 announced last
let boardLeft = 0;        // more than 0 while the gold or red board is showing
let word = "";            // the word on screen now
let guessed = [];         // words guessed this round
let skipped = [];         // words skipped this round

function show(name) {
  screen_ = name;
  document.body.dataset.screen = name;
  // Menus are upright, the game is sideways. Only an installed Android app may turn the screen itself;
  // everywhere else this is refused, and the "turn your phone" notice does the job.
  const way = { title: "portrait", setup: "portrait", leader: "landscape", play: "landscape" }[name];
  if (way && screen.orientation && screen.orientation.lock) screen.orientation.lock(way).catch(() => {});
  if (name !== "over") music.play(name === "title" || name === "setup" ? "menu" : null);
}

// ---------------------------------------------------------------- 3. BUNDLES AND WORDS
const decks = {};   // shuffled words still to come, per bundle. They carry over between rounds, so nothing repeats until all are used.

function drawWord() {
  let deck = decks[bundle];
  if (!deck || !deck.length) {
    const all = WORDS[bundle];
    deck = decks[bundle] = all.length > 1 ? all.filter(w => w !== word) : [...all];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }
  return deck.pop();
}

// The small drawing on each bundle's button, by bundle name. A bundle without one just shows its name.
const BUNDLE_ART = {
  // India Gate
  Dilli: `<path fill="currentColor" d="M16 4h16v3H16zM13 8h22v4H13zM10 13h28v25h-8V25a6 6 0 0 0-12 0v13h-8zM7 39h12v3H7zM29 39h12v3H29z"/>`,
  // a basketball
  Sports: `<g fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="24" cy="23" r="17"/>
    <path d="M24 6v34M7 23h34M12 11c7 7 7 17 0 24M36 11c-7 7-7 17 0 24"/></g>`,
};

function pickBundle(name) {
  bundle = name;
  for (const b of $("bundles").children) b.setAttribute("aria-pressed", String(b.dataset.name === name));
}

for (const name of Object.keys(WORDS)) {
  const b = document.createElement("button");
  b.type = "button";
  if (BUNDLE_ART[name]) b.innerHTML = `<svg viewBox="0 0 48 46" aria-hidden="true">${BUNDLE_ART[name]}</svg>`;
  b.append(name);
  b.dataset.name = name;
  b.disabled = !WORDS[name].length;      // an empty list cannot be played
  b.addEventListener("click", () => pickBundle(name));
  $("bundles").append(b);
}
pickBundle(FIRST_BUNDLE);

function setTimer() {
  roundTime = Number($("timer").value);
  $("seconds").textContent = roundTime + " seconds";
}
Object.assign($("timer"), { min: TIMER_MIN, max: TIMER_MAX, step: TIMER_STEP, value: TIMER_START });
$("timer-min").textContent = TIMER_MIN;
$("timer-max").textContent = TIMER_MAX;
$("timer").addEventListener("input", setTimer);
setTimer();

// Makes the word as big as the board allows. Only spaces can break a line, so a single word is never split.
function fitWord() {
  const box = $("stage"), el = $("word");
  let lo = WORD_MIN_PX, hi = WORD_MAX_PX;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    el.style.fontSize = mid + "px";
    if (el.offsetWidth <= box.clientWidth - 24 && el.offsetHeight <= box.clientHeight) lo = mid; else hi = mid - 1;
  }
  el.style.fontSize = lo + "px";
}

function setWord(text) {
  $("word").textContent = text;
  fitWord();
}

// ---------------------------------------------------------------- 4. A ROUND
function startLeader() {
  timeLeft = COUNTDOWN;
  cued = 0;           // update() announces each number, so nothing is said until the phone is sideways
  $("count").textContent = COUNTDOWN;
  $("reel").style.setProperty("--sweep", "0deg");
  show("leader");
  wake.on();
}

function startPlay() {
  timeLeft = roundTime;
  boardLeft = 0;
  guessed = [];
  skipped = [];
  word = drawWord();
  $("bundle-name").textContent = bundle;
  $("score").textContent = "0";
  $("time").textContent = roundTime;
  $("clock").classList.remove("low");
  $("play").classList.remove("correct", "skipped");
  show("play");       // must be visible before the word can be measured
  setWord(word);
  motion.calibrate();
  beep(990, 0.3);
  camera.startRecording();
}

// One tilt counts once, and none count while the game is paused
const canTilt = () => screen_ === "play" && boardLeft <= 0 && !paused();

function showBoard(cls, text) {
  boardLeft = BOARD_TIME;
  $("play").classList.add(cls);
  setWord(text);
}

// A right guess. Everything that means "tilted forward" calls this: the motion sensor, the button and the arrow key.
function tiltForward() {
  if (!canTilt()) return;
  guessed.push(word);
  $("score").textContent = guessed.length;
  showBoard("correct", "Got it!");
  effect("got");
}

// A skip. The same, for "tilted backward". It costs nothing but the moment the red board is up.
function tiltBackward() {
  if (!canTilt()) return;
  skipped.push(word);
  showBoard("skipped", "Skipped");
  effect("skip");
}

function nextWord() {
  $("play").classList.remove("correct", "skipped");
  word = drawWord();
  setWord(word);
}

function stopRound() {
  hold.stop();
  camera.stopRecording();
  wake.off();
  install.hideReminder();
}

// Back, on the "turn your phone" notice: drop this round without a score and go back to the bundle and timer screen
function quitRound() {
  if (screen_ !== "leader" && screen_ !== "play") return;
  stopRound();
  if (window.speechSynthesis) speechSynthesis.cancel();
  show("setup");
}

function endRound() {
  stopRound();
  buzzer();
  music.play("over", OVER_DELAY);
  const n = guessed.length;
  $("total").textContent = n === 1 ? "1 word guessed" : n + " words guessed";
  const items = guessed.map(w => [w, ""]);
  items.push(...skipped.map(w => [w + " (skipped)", "missed"]));
  if (boardLeft <= 0) items.push([word + (timeLeft > 0 ? " (round ended)" : " (ran out of time)"), "missed"]);
  $("results").replaceChildren(...items.map(([text, cls]) => {
    const li = document.createElement("li");
    li.textContent = text;
    li.className = cls;
    return li;
  }));
  show("over");
}

function update(dt) {
  if (screen_ !== "leader" && screen_ !== "play") return;
  const before = Math.ceil(timeLeft);
  timeLeft = Math.max(0, timeLeft - dt);
  const now = Math.ceil(timeLeft);

  if (screen_ === "leader") {
    if (timeLeft === 0) { startPlay(); return; }
    $("reel").style.setProperty("--sweep", (now - timeLeft) * 360 + "deg");
    if (now !== cued) {
      cued = now;
      const cue = CUES[COUNTDOWN - now];
      $("count").textContent = now;
      if (effects.countdown) sayCue(cue);
      else { beep(660, 0.12); say(cue.word); }
    }
    return;
  }

  if (timeLeft === 0) { endRound(); return; }
  if (now !== before) {
    $("time").textContent = now;
    if (now <= LOW_TIME) { $("clock").classList.add("low"); tickTock(); }
  }
  if (boardLeft > 0) {
    boardLeft -= dt;
    if (boardLeft <= 0) nextWord();
  }
  install.updateReminder(roundTime - timeLeft);
}

// ---------------------------------------------------------------- 5. SOUND
// Sound matters: the player holding the phone cannot see the screen.
let audio = null;
const effects = {};     // the short sounds, loaded and ready to play the moment the phone tilts

// Phones only allow sound after a tap, so every tap calls this. Only the first one does the work.
function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!audio && AC) {
    if (navigator.audioSession) navigator.audioSession.type = "playback";   // iPhone: play even when set to silent
    audio = new AC();
    for (const name of ["got", "skip", "countdown"]) {
      fetch(encodeURI(SOUND_FILES[name])).then(r => r.arrayBuffer()).then(data => audio.decodeAudioData(data))
        .then(sound => { effects[name] = sound; }, () => {});    // not loaded: a beep or the voice stands in
    }
  }
  if (audio && audio.state !== "running") audio.resume();
  music.resume();
}
for (const type of ["touchend", "click", "keydown"]) document.addEventListener(type, unlockAudio, true);

// Background music: one player for all tracks, because iPhones unlock each player separately
const music = {
  player: new Audio(),
  track: null,
  timer: 0,
  play(name, delay = 0) {
    clearTimeout(this.timer);
    if (name === this.track) return;       // the start menu music runs on through both menus
    this.track = null;
    this.player.pause();
    if (!name) return;
    const begin = () => {
      this.track = name;
      this.player.src = encodeURI(SOUND_FILES[name]);
      this.player.loop = name === "menu";
      this.player.volume = MUSIC_VOLUME;
      this.resume();
    };
    if (delay) this.timer = setTimeout(begin, delay * 1000); else begin();
  },
  resume() {
    if (this.track && this.player.paused && !this.player.ended && !document.hidden) this.player.play().catch(() => {});
  },
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { music.player.pause(); return; }
  music.resume();
  if (audio) audio.resume();
});

function effect(name) {
  if (!audio) return;
  if (!effects[name]) { beep(name === "got" ? 1320 : 294, 0.25); return; }
  const source = audio.createBufferSource();
  source.buffer = effects[name];
  source.connect(audio.destination);
  source.start();
}

// Plays one word of the countdown recording. The recording is quiet, so it is turned up as far as it goes undistorted.
let cueGain = 0;
function sayCue(cue) {
  const sound = effects.countdown;
  if (!cueGain) {
    let peak = 0.05;
    for (const v of sound.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
    cueGain = 0.9 / peak;
  }
  const source = audio.createBufferSource(), gain = audio.createGain();
  source.buffer = sound;
  gain.gain.value = cueGain;
  source.connect(gain);
  gain.connect(audio.destination);
  source.start(0, cue.from, cue.length);
}

// The phone's own voice, for the countdown if the recording did not load
function say(text) {
  if (!window.speechSynthesis) return;
  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = "en-US";
  speech.rate = 1.1;
  speechSynthesis.speak(speech);
}

// hold: stay at full volume until the end, instead of fading like a bell
function beep(freq, length, { delay = 0, type = "triangle", hold = false } = {}) {
  if (!audio) return;
  const t = audio.currentTime + delay, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.3, t);
  if (hold) gain.gain.setValueAtTime(0.3, t + length - 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(t);
  osc.stop(t + length);
}

// One second of clock: tick, then tock half a second later
function tickTock() {
  beep(1900, 0.05, { type: "square" });
  beep(1300, 0.05, { type: "square", delay: 0.5 });
}

function buzzer() {
  beep(110, 0.9, { type: "sawtooth", hold: true });
  beep(117, 0.9, { type: "sawtooth", hold: true });   // slightly out of tune, for the rattle
}

// ---------------------------------------------------------------- 6. INPUT
// The phone's lean, worked out from the direction of gravity: 0 is upright, + is backward (screen to the
// ceiling), - is forward (screen to the floor). Gravity along the screen's own axis is the same whichever way
// round the phone is held sideways. The rotation angles phones also report jump about in this position.
const motion = {
  listening: false,
  gravity: null,     // smoothed reading, { x, y, z }
  lastRead: 0,
  lean: 0,           // degrees
  start: 0,          // the lean when the round began; tilts are measured from here
  armed: false,      // false after a tilt, until the phone comes back up

  // Must be called from inside a tap: iPhones only allow asking then. Returns false if motion is not available.
  async enable() {
    if (this.listening) return true;
    if (!window.DeviceMotionEvent) return false;      // also the case on some phones without https
    if (DeviceMotionEvent.requestPermission) {
      try { if (await DeviceMotionEvent.requestPermission() !== "granted") return false; }
      catch { return false; }
    }
    addEventListener("devicemotion", e => this.read(e));
    this.listening = true;
    return true;
  },

  read(e) {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x === null || a.y === null || a.z === null) return;   // computers send empty readings
    if (!this.gravity) {
      this.gravity = { x: a.x, y: a.y, z: a.z };
      document.body.classList.add("motion");          // it works, so hide the buttons
      refit();
    }
    const g = this.gravity, k = 1 - Math.exp(-Math.max(0, e.timeStamp - this.lastRead) / 1000 / TILT_SMOOTH);
    this.lastRead = e.timeStamp;
    for (const axis of ["x", "y", "z"]) g[axis] += (a[axis] - g[axis]) * k;

    const size = Math.hypot(g.x, g.y, g.z);
    if (size < 1) return;                             // falling: there is no direction to read
    const z = (IS_IOS ? -g.z : g.z) / size;           // iPhones report gravity the other way round
    this.lean = Math.asin(Math.max(-1, Math.min(1, z))) * 180 / Math.PI;
    this.check();
  },

  // Called as the round starts. If the phone is not up yet, the limit keeps the starting position sensible.
  calibrate() {
    this.start = Math.max(-MAX_START, Math.min(MAX_START, this.lean));
    this.armed = false;
  },

  check() {
    if (screen_ !== "play") return;
    const tilt = this.lean - this.start;
    if (Math.abs(tilt) <= REARM_ANGLE) this.armed = true;
    else if (this.armed && Math.abs(tilt) >= TILT_ANGLE) {
      this.armed = false;                             // one nod counts once
      if (tilt < 0) tiltForward(); else tiltBackward();
    }
  },
};

// Keeps the screen lit: nobody touches it during a round, so the phone would dim or lock.
const wake = {
  lock: null,
  wanted: false,
  async on() {
    this.wanted = true;
    if (!navigator.wakeLock || (this.lock && !this.lock.released)) return;
    try { this.lock = await navigator.wakeLock.request("screen"); } catch { return; }   // e.g. low battery
    if (!this.wanted) this.off();
  },
  off() {
    this.wanted = false;
    if (this.lock) this.lock.release();
    this.lock = null;
  },
};
// Phones drop the lock when you leave the page, so take it again on return
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && wake.wanted) wake.on();
});

let starting = false;     // true while the phone is asking about motion access
async function startRound() {
  if (starting) return;
  starting = true;
  // iPhones only let the voice speak later if it first spoke during a tap, so say nothing, silently
  if (window.speechSynthesis) {
    const hush = new SpeechSynthesisUtterance(" ");
    hush.volume = 0;
    speechSynthesis.speak(hush);
  }
  const ok = await motion.enable();
  starting = false;
  $("leader-note").textContent = ok ? "Phone to forehead" : "Motion is off, so use the buttons";
  startLeader();
}

$("start").addEventListener("click", () => show("setup"));
$("back").addEventListener("click", () => show("title"));
$("play-button").addEventListener("click", startRound);
$("again").addEventListener("click", startRound);
$("home").addEventListener("click", () => show("title"));
// The End button: held for END_HOLD seconds it goes to the results, with the score so far
const hold = {
  timer: 0,
  start() {
    if (screen_ !== "play" || paused()) return;
    this.stop();
    $("end").classList.add("holding");
    this.timer = setTimeout(() => { if (screen_ === "play") endRound(); }, END_HOLD * 1000);
  },
  stop() {
    clearTimeout(this.timer);
    $("end").classList.remove("holding");
  },
};
$("end").style.setProperty("--hold", END_HOLD + "s");
$("end").addEventListener("pointerdown", () => hold.start());
for (const type of ["pointerup", "pointercancel", "pointerleave", "blur"]) $("end").addEventListener(type, () => hold.stop());
$("end").addEventListener("contextmenu", e => e.preventDefault());    // a long press would open a menu
const isHoldKey = e => e.key === "Escape" || (e.target === $("end") && (e.key === "Enter" || e.key === " "));
addEventListener("keyup", e => { if (isHoldKey(e)) hold.stop(); });
addEventListener("blur", () => hold.stop());

$("quit").addEventListener("click", quitRound);
$("tilt").addEventListener("click", tiltForward);          // for when there is no motion sensor
$("skip").addEventListener("click", tiltBackward);
addEventListener("keydown", e => {                         // the same on a computer: down and up arrows
  if (e.repeat) return;
  if (e.key === "ArrowDown") tiltForward();
  if (e.key === "ArrowUp") tiltBackward();
  if (isHoldKey(e)) hold.start();
});

// ---------------------------------------------------------------- 7. CAMERA
// PLACEHOLDER, for later: the button is hidden in index.html, and nothing is recorded yet.
const camera = {
  on: false,
  toggle() {
    this.on = !this.on;
    $("camera").textContent = this.on ? "Camera: on (coming soon)" : "Camera: off";
    $("camera").setAttribute("aria-pressed", String(this.on));
  },
  startRecording() { /* LATER: if (this.on) film the clue-givers for this round */ },
  stopRecording()  { /* LATER: stop, and offer the clip on the results screen */ },
};
$("camera").addEventListener("click", () => camera.toggle());

// ---------------------------------------------------------------- 8. ADD TO HOME SCREEN
// Chrome, Edge and Samsung Internet hand us their own install prompt to open. iPhones have no such thing,
// so there we can only say which buttons to press. Needs an https:// address (or localhost), not a file.
const install = {
  prompt: null,       // the browser's install prompt, once it offers one
  prompting: false,   // true while that prompt is open
  reminded: false,    // the mid-round reminder shows once per visit
  done: navigator.standalone === true ||      // already opened from the home screen
        matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches,

  steps: IS_IOS
    ? ["Tap the Share button: a square with an arrow, sometimes behind •••. (Not there? Open this page in Safari.)",
       "Tap “Add to Home Screen”.",
       "Open Dum Sharaads from its new icon."]
    : ["Open your browser’s menu.",
       "Tap “Add to Home screen” or “Install”.",
       "Open Dum Sharaads from its new icon."],

  // The start menu always shows the steps. The button joins them once the browser offers its own prompt.
  refresh() {
    $("add-panel").hidden = this.done;
    $("add").hidden = !this.prompt;
  },

  async add() {
    this.hideReminder();
    if (!this.prompt) { $("install").showModal(); return; }
    const prompt = this.prompt;
    this.prompt = null;          // each one can only be used once
    this.prompting = true;
    this.refresh();
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") this.finish();
    } catch { $("install").showModal(); } // the browser refused, so explain how to do it by hand
    finally { this.prompting = false; }
  },

  finish() {
    this.done = true;
    this.refresh();
    this.hideReminder();
    $("install").close();
  },

  updateReminder(elapsed) {
    if (!this.reminded && !this.done && elapsed >= REMIND_AFTER) {
      this.reminded = true;
      $("reminder").hidden = false;
      refit();
    } else if (elapsed >= REMIND_AFTER + REMIND_FOR) this.hideReminder();
  },

  hideReminder() {
    if ($("reminder").hidden) return;
    $("reminder").hidden = true;
    refit();
  },
};

addEventListener("beforeinstallprompt", e => { e.preventDefault(); install.prompt = e; install.refresh(); });
addEventListener("appinstalled", () => install.finish());
$("add").addEventListener("click", () => install.add());
$("install-close").addEventListener("click", () => $("install").close());
$("reminder-add").addEventListener("click", () => install.add());
$("reminder-close").addEventListener("click", () => install.hideReminder());

for (const list of document.querySelectorAll(".install-steps")) {
  list.append(...install.steps.map(text => {
    const li = document.createElement("li");
    li.textContent = text;
    return li;
  }));
}
install.refresh();

// ---------------------------------------------------------------- 9. MAIN LOOP
// The clock waits while a phone is upright, because the "turn your phone" notice covers the 3-2-1 and the round,
// and while the home screen instructions or prompt are open.
const upright = matchMedia("(orientation: portrait) and (pointer: coarse)");
const paused = () => (upright.matches && (screen_ === "leader" || screen_ === "play")) || install.prompting || $("install").open;

let lastTime = performance.now();
function frame(now) {
  // At most 0.25 s per frame, so the clock also waits while the page is in the background
  const dt = Math.min(0.25, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (!paused()) update(dt);
  requestAnimationFrame(frame);
}

function refit() { if (screen_ === "play") fitWord(); }
addEventListener("resize", refit);
if (document.fonts) document.fonts.ready.then(() => {
  // Fetch the word's font up front, so the first word does not change shape on screen
  document.fonts.load('40px "Anton"').then(refit, () => {});
});

show("title");     // the music starts here if the browser allows it, otherwise at the first tap
requestAnimationFrame(frame);
