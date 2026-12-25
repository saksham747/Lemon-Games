"use strict";

/* =====================================================================
   HEADSHOT (working title): hold the phone to your forehead, friends give
   clues, tilt forward when you guess the word, backward to skip it.
     1. Settings
     2. Game state and screens
     3. Words
     4. A round       (3-2-1, play, results)
     5. Sound
     6. Input         (tilting the phone, or the buttons and arrow keys)
     7. Camera        (placeholder: recording will plug in here)
     8. Add to home screen
     9. Main loop
   ===================================================================== */

// ---------------------------------------------------------------- 1. SETTINGS
const ROUND_TIME   = 60;        // seconds per round
const COUNTDOWN    = 3;         // seconds to get the phone up to your forehead
const BOARD_TIME   = 0.8;       // seconds the gold "got it" or red "skipped" board stays up before the next word
const LOW_TIME     = 10;        // the clock turns red and ticks for the last this-many seconds
const CATEGORY     = "Sports";  // which list in words.js to play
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

let screen_ = "title";    // "title" | "leader" | "play" | "wrap"
let timeLeft = 0;         // seconds left on this screen's clock (leader and play)
let boardLeft = 0;        // more than 0 while the gold or red board is showing
let word = "";            // the word on screen now
let guessed = [];         // words guessed this round
let skipped = [];         // words skipped this round

function show(name) {
  screen_ = name;
  document.body.dataset.screen = name;
}

// ---------------------------------------------------------------- 3. WORDS
let deck = [];   // shuffled words still to come. It carries over between rounds, so nothing repeats until all are used.

function drawWord() {
  if (!deck.length) {
    deck = WORDS[CATEGORY].filter(w => w !== word);
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }
  return deck.pop();
}

// Makes the word as big as the board allows. Only spaces can break a line, so a single word is never split.
function fitWord() {
  const box = $("stage"), el = $("word");
  let lo = WORD_MIN_PX, hi = WORD_MAX_PX;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    el.style.fontSize = mid + "px";
    if (el.offsetWidth <= box.clientWidth && el.offsetHeight <= box.clientHeight) lo = mid; else hi = mid - 1;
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
  $("count").textContent = COUNTDOWN;
  show("leader");
  wake.on();
  beep(660, 0.12);
}

function startPlay() {
  timeLeft = ROUND_TIME;
  boardLeft = 0;
  guessed = [];
  skipped = [];
  word = drawWord();
  $("scene").textContent = CATEGORY;
  $("score").textContent = "0";
  $("time").textContent = ROUND_TIME;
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
  beep(880, 0.12);
  beep(1320, 0.25, 0.12);
}

// A skip. The same, for "tilted backward". It costs nothing but the moment the red board is up.
function tiltBackward() {
  if (!canTilt()) return;
  skipped.push(word);
  showBoard("skipped", "Skipped");
  beep(440, 0.12);
  beep(294, 0.25, 0.12);
}

function nextWord() {
  $("play").classList.remove("correct", "skipped");
  word = drawWord();
  setWord(word);
}

function endRound() {
  camera.stopRecording();
  wake.off();
  install.hideReminder();
  beep(220, 0.7);
  const n = guessed.length;
  $("total").textContent = n === 1 ? "1 word guessed" : n + " words guessed";
  const items = guessed.map(w => [w, ""]);
  items.push(...skipped.map(w => [w + " (skipped)", "missed"]));
  if (boardLeft <= 0) items.push([word + " (ran out of time)", "missed"]);
  $("credits").replaceChildren(...items.map(([text, cls]) => {
    const li = document.createElement("li");
    li.textContent = text;
    li.className = cls;
    return li;
  }));
  show("wrap");
}

function update(dt) {
  if (screen_ !== "leader" && screen_ !== "play") return;
  const before = Math.ceil(timeLeft);
  timeLeft = Math.max(0, timeLeft - dt);
  const now = Math.ceil(timeLeft);

  if (screen_ === "leader") {
    if (timeLeft === 0) { startPlay(); return; }
    $("reel").style.setProperty("--sweep", (now - timeLeft) * 360 + "deg");
    if (now !== before) { $("count").textContent = now; beep(660, 0.12); }
    return;
  }

  if (timeLeft === 0) { endRound(); return; }
  if (now !== before) {
    $("time").textContent = now;
    if (now <= LOW_TIME) { $("clock").classList.add("low"); beep(440, 0.06); }
  }
  if (boardLeft > 0) {
    boardLeft -= dt;
    if (boardLeft <= 0) nextWord();
  }
  install.updateReminder(ROUND_TIME - timeLeft);
}

// ---------------------------------------------------------------- 5. SOUND
// Plain beeps. They matter: the player holding the phone cannot see the screen.
let audio = null;

// Phones only allow sound after a tap, so the Start buttons call this.
function unlockAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!audio && AC) audio = new AC();
  if (audio && audio.state !== "running") audio.resume();
}

function beep(freq, length, delay = 0) {
  if (!audio) return;
  const t = audio.currentTime + delay, osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.3, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(t);
  osc.stop(t + length);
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
  unlockAudio();
  const ok = await motion.enable();
  starting = false;
  $("leader-note").textContent = ok ? "Phone to forehead" : "Motion is off, so use the buttons";
  startLeader();
}

$("start").addEventListener("click", startRound);
$("again").addEventListener("click", startRound);
$("home").addEventListener("click", () => show("title"));
$("tilt").addEventListener("click", tiltForward);          // for when there is no motion sensor
$("skip").addEventListener("click", tiltBackward);
addEventListener("keydown", e => {                         // the same on a computer: down and up arrows
  if (e.repeat) return;
  if (e.key === "ArrowDown") tiltForward();
  if (e.key === "ArrowUp") tiltBackward();
});

// ---------------------------------------------------------------- 7. CAMERA
// PLACEHOLDER: the button only remembers your choice. Nothing is recorded yet.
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

  steps() {
    return IS_IOS
      ? "Tap the Share button (a square with an arrow, sometimes behind the ••• button), then “Add to Home Screen”. If it is not there, open this page in Safari."
      : "Open your browser’s menu, then tap “Add to Home screen” or “Install”.";
  },

  open(withSteps) {
    $("install-steps").textContent = this.steps();
    $("install-steps").hidden = !withSteps;
    $("install-add").hidden = withSteps;
    $("install-close").textContent = withSteps ? "Done" : "Not now";
    if (!$("install").open) $("install").showModal();
  },

  async add() {
    this.hideReminder();
    if (!this.prompt) { this.open(true); return; }
    const prompt = this.prompt;
    this.prompt = null;          // each one can only be used once
    this.prompting = true;
    $("install").close();
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") this.finish();
    } catch { this.open(true); } // the browser refused, so explain how to do it by hand
    finally { this.prompting = false; }
  },

  finish() {
    this.done = true;
    $("add").hidden = true;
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

addEventListener("beforeinstallprompt", e => { e.preventDefault(); install.prompt = e; });
addEventListener("appinstalled", () => install.finish());
$("add").addEventListener("click", () => install.add());
$("install-add").addEventListener("click", () => install.add());
$("install-close").addEventListener("click", () => $("install").close());
$("reminder-add").addEventListener("click", () => install.add());
$("reminder-close").addEventListener("click", () => install.hideReminder());

if (install.done) $("add").hidden = true;
else install.open(false);

// ---------------------------------------------------------------- 9. MAIN LOOP
// The clock waits while a phone is upright, because the "turn your phone" notice is covering the game,
// and while the home screen instructions or prompt are open.
const upright = matchMedia("(orientation: portrait) and (pointer: coarse)");
const paused = () => upright.matches || install.prompting || $("install").open;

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

$("title-meta").textContent = `Now showing: ${CATEGORY}. ${ROUND_TIME} seconds a round.`;
requestAnimationFrame(frame);
