"use strict";

/* =====================================================================
   KOPTER: fly a helicopter, rope up stranded people,
   land them safely on the green finish pad at the far right.
   Everything is in this one file. Read it top to bottom:
     1. Settings        (every number you will want to tweak)
     2. Level data      (levels are just data: add one = add one entry)
     3. Level helpers   (ground height, pads, validation)
     4. Game state
     5. Input           (keyboard, and the touch buttons in 5a)
     6. Update          (physics, rope, rescue, win/crash)
     7. Drawing
     8. Main loop
   ===================================================================== */

// ---------------------------------------------------------------- 1. SETTINGS
let VIEW_W = 800;                     // width of the canvas in game pixels: it changes to match the shape of the screen (see resizeCanvas)
const VIEW_H = 450;                   // height of the canvas in game pixels
const MIN_ASPECT = 1.3;               // the narrowest shape (width / height) the game fills (an iPad is 1.33): anything narrower gets bars top and bottom
const MAX_ASPECT = 3.2;               // the widest shape it fills (long phones are about 2.2, some folding phones 2.6): anything wider gets bars at the sides
const WORLD_H = 450;                  // height of the playable world (terrain and sky) in world pixels

// Water is the base of every level. It counts as ground: touching it (or a missile hitting it) blows up, like any crash.
const WATER_Y     = 420;              // the water level (world y). Land that is lower than this is simply under water
const DEEP        = WORLD_H + 1000;   // for level data: "no land here, only water" (the terrain drops this far down)
const WAVE_LENGTH = 48;               // the repeating zigzag: one full wave is this wide (world px)
const WAVE_HEIGHT = 8;                // how far the troughs dip below the crests
const WAVE_THICK  = 4;                // thickness of the light wave line
const WAVE_SPEED  = 18;               // px/s the pattern drifts (0 = standing still)
const WATER_COLOR = "#2a6fb0";

// A level may also have a ceiling: land that hangs down from the sky (see "ceiling" in the level data below).
const CEILING_TOP     = -3000;        // the ceiling is filled upward from its edge to here (far above anything you can see)
const GAP_FACTOR      = 5;            // thumb rule, checked when the game loads: any gap the helicopter must fly through is at least
                                      // this many times the helicopter's height (38 px: rotor top to skids), so 190 px
const WAVE_COLOR  = "#8fd0ff";

// ZOOM: how much of the world you see (fixed). 1 = the screen shows 800 x 450 world pixels.
// 0.5 = twice as much (1600 wide), everything half the size. 2 = half as much, twice the size.
// The game never zooms out further than the level is wide.
const ZOOM = 0.51;
const DT = 1 / 60;                    // physics always steps at 60 per second
const BUTTON_CLEARANCE = 8;           // css pixels of breathing room kept between the game and the touch buttons

// Flight
const GRAVITY       = 260;            // px/s^2, pulls the helicopter down
const MAX_THRUST    = 520;            // px/s^2 at full throttle (260 = exactly cancels gravity)
const THROTTLE_HOVER   = 0.2;         // no key held: weak thrust, so you sink (0.5 would exactly cancel gravity)
const THROTTLE_CLIMB   = 0.85;        // Up held
const THROTTLE_DESCEND = -0.2;         // Down held: negative = pushes the helicopter down
const THROTTLE_RATE = 2.5;            // how fast the throttle moves toward its target (per second)
const TURN_ACCEL    = 7;              // how hard Left/Right tilts the helicopter (Right = nose down, Left = nose up)
const TILT_SPRING   = 10;             // pulls the helicopter back to level
const TILT_DAMPING  = 5;              // stops the tilt from wobbling
const DRAG          = 0.9;            // air resistance, caps top speed
const CEILING_Y     = -380;           // you cannot fly above this (smaller = higher; the ground is around y = 150..400)
const WORLD_TOP     = CEILING_Y - 40;  // top of the world the camera may show

// Landing: ALL of these must be true on a pad, otherwise it is a crash
const LAND_MAX_VY    = 90;            // px/s downward
const LAND_MAX_VX    = 70;            // px/s sideways
const LAND_MAX_ANGLE = 0.25;          // radians (about 14 degrees)

// Rope and rescue
const ROPE_MAX   = 140;               // longest the rope can get
const ROPE_OUT   = 110;               // px/s while the rope is lowering
const ROPE_IN    = 150;               // px/s while it winds back in
const ROPE_AUTO_X = 90;               // the rope lowers by itself when a waiting survivor is closer than this (sideways)
const REACH_X    = 24;                // how close (sideways) the rope tip must be to grab someone
const PERSON_H   = 26;                // how tall a person is (tip must be within this of their feet)
const BOARD_LEN  = 16;                // when the rope is this short, a climber is aboard

// Weapons and enemies
const HELI_HP          = 3;     // hits the helicopter can take before it is destroyed
const HIT_INVULN       = 0.8;   // seconds of protection (the helicopter blinks) after a hit
const MISSILE_SPEED    = 330;   // px/s
const MISSILE_TURN     = 3.2;   // rad/s: how sharply a locked missile can steer
const MISSILE_LIFE     = 2.6;   // seconds before a missile self-destructs
const MISSILE_COOLDOWN = 0.5;   // seconds between shots (was 1.0)
const MISSILE_BLAST    = 26;    // explosion radius. It also kills people standing inside it!
// Missile look: a small square, trailing square smoke puffs that fade out while growing a little
const MISSILE_SIZE     = 4;         // side of the square missile (world px)
const MISSILE_COLOR    = "#000000";
const SMOKE_INTERVAL   = 0.017;     // seconds between puffs (smaller = denser trail)
const SMOKE_LIFE       = 1;       // seconds a puff lasts
const SMOKE_SIZE_START = 6;         // side of a puff when it is new...
const SMOKE_SIZE_END   = 8;         // ...and when it has faded away
const SMOKE_ALPHA      = 0.7;       // opacity of a new puff (it fades to 0)
const SMOKE_COLOR      = "#d8d8d8";
// Spray: these make the trail ragged and fanned out instead of a straight line
const SMOKE_SCATTER    = 2;         // px: how far a new puff can start from the exact centre line
const SMOKE_DIFFUSE    = 40;        // px/s: random drift speed, so the trail fans out as it ages
const SMOKE_DRAG       = 1.5;       // how quickly the drift slows (higher = puffs hang closer to the path)
const SMOKE_VARIATION  = 0.35;      // 0 = every puff identical, 1 = wildly different sizes, lifetimes and opacities
// Explosion look: squares in four colours. (The damage radius is MISSILE_BLAST above and is not changed by these.)
const EXPLOSION_RED    = "#000000";
const EXPLOSION_ORANGE = "#ff8a1f";
const EXPLOSION_YELLOW = "#ffd43b";
const EXPLOSION_GRAY   = "#8c8c8c";
const EXPLOSION_PIXELS = 80;        // how many squares fly out
const EXPLOSION_SPEED  = 400;       // px/s: the fastest squares; bigger = a wider blast
const EXPLOSION_SIZE_MIN = 4;       // smallest and biggest square (world px)
const EXPLOSION_SIZE_MAX = 11;
const EXPLOSION_HOLD   = 0.6;       // share of its life that an explosion square stays fully solid before it starts to fade
const SHAKE_SIZE       = 16;        // screen shake from every explosion: the furthest the view moves, in world px (0 = no shake)
const SHAKE_TIME       = 0.45;      // seconds until the shake has died away
// When a person (gunner or survivor) dies, a dash of these squares is added to the explosion, on top of the fire.
const DEATH_RED        = "#ff0000"; // bright blood red: purer than EXPLOSION_RED so it stands out
const DEATH_PIXELS     = 30;        // how many squares
const DEATH_SPEED      = 280;       // px/s: the fastest ones
const DEATH_SIZE_MIN   = 5;         // smallest and biggest square (world px; about half that on screen)
const DEATH_SIZE_MAX   = 10;
const DEBRIS_COUNT     = 6;        // chunks thrown out by every explosion (and by the helicopter crash), each in its own direction
const DEBRIS_SPEED     = 230;       // px/s at launch (each chunk gets 70% to 130% of this); smaller = a tighter spread
const DEBRIS_FAN       = 2.1;       // radians: next to the ground the chunks share this upward arc (about 120 degrees)
const DEBRIS_SIZE      = 5;         // the chunk, and where its trail starts, in world px (the trail tapers to nothing)
const DEBRIS_TRAIL_GAP = 16;        // world px between one bit of trail and the next
const DEBRIS_TRAIL_LIFE = 0.45;     // seconds a bit of trail stays visible
const DEBRIS_COLORS = ["#000000", EXPLOSION_YELLOW, EXPLOSION_ORANGE]; // chunk and trail colours, handed out in turn
const LOCK_RANGE       = 560;   // how far away a target can be locked
const LOCK_CONE        = 0.5;   // radians either side of the nose (about 29 degrees)
const LOCK_TIME        = 0.5;   // seconds a target must stay in the cone before the lock is made
// Enemies fire the same missiles as you (same size, colour, smoke, life and explosion) but a bit slower than MISSILE_SPEED,
// aimed straight at you (they do not steer).
const GUNNER_RANGE = 430, GUNNER_INTERVAL = 2.4, GUNNER_MISSILE_SPEED = 230, GUNNER_SPREAD = 0.14;
const CHOPPER_HP = 2, CHOPPER_RANGE = 480, CHOPPER_INTERVAL = 2.0, CHOPPER_MISSILE_SPEED = 270, CHOPPER_SPREAD = 0.10;
const CHOPPER_PATROL_SPEED = 0.5; // rad/s along its back-and-forth patrol
// Chasing (level.chase = true): once you come within CHASE_AGGRO px an enemy helicopter stops patrolling and hunts you for good.
const CHASE_AGGRO = 900;          // px: how close you must come to wake a chopper up
const CHASE_SPEED = 120;          // px/s: top speed of a chasing chopper (slower than you, so you can outrun them)
const CHASE_ACCEL = 2.0;          // how quickly it changes speed (per second)
const CHASE_DIST_MIN = 170, CHASE_DIST_MAX = 300;   // each chopper keeps its own distance from you, in this range
const CHASE_SEPARATION = 70;      // choppers push apart when closer than this, so they do not pile up

// Night levels (level.night = true): a dark sky, and every helicopter carries a searchlight.
const CHOPPER_LENGTH   = 86;                 // nose to tail fin, world px (see HULL below)
const LIGHT_RADIUS     = 4 * CHOPPER_LENGTH; // how far a searchlight reaches
const LIGHT_ANGLE      = 75 * Math.PI / 180; // how wide its sector is
const LIGHT_TILT       = 0.45;               // radians the beam points below the nose line
const LIGHT_COLOR      = "255,240,170";      // red,green,blue of the beam
const LIGHT_STRENGTH   = 0.40;               // how bright it is right at the lamp (0 to 1), fading to nothing at the far edge
const GLOW_SIZE        = 26;                 // gunners and survivors glow at night: side of the biggest glow square
// Rain (level.rain = true): drawn on the screen only, it never touches the physics.
const RAIN_DROPS = 140, RAIN_SPEED = 620, RAIN_SLANT = -0.22, RAIN_LENGTH = 16, RAIN_COLOR = "#9fb4d8";
const LOSSES_ALLOWED   = 0;     // how many people you may lose and still complete a level (0 = lose one and it is over)
const ENEMY_COLOR      = "#d64541";   // gunners
const CHOPPER_COLOR    = "#000000";   // your helicopter and enemy helicopters
const PAD_START_COLOR  = "#f2d24b";
const PAD_FINISH_COLOR = "#3fbf5a";
const TAIL_ROTOR_SIZE  = 10;          // length of each tail rotor blade
const LEDGE_THICK     = 10;          // thickness of a floating ledge (level.ledges)
const PAD_THICKNESS    = 15;          // height of the coloured pad stripe (the top edge stays at the ground line)

// Where the helicopter's body parts are, relative to its centre (nose points to +x)
const SKIDS = [[-16, 16], [16, 16]];                 // the two landing contact points
// Hull points: nose, tail end, rotor top, rotor tips, tail fin tip, belly, tail boom, under the nose.
// (More points = narrow rock spikes cannot slip through the gaps in the body.)
const HULL  = [[26, 0], [-44, -4], [0, -22], [38, -19], [-38, -19], [-48, -14], [0, 13], [-22, -2], [13, 8]];

// ---------------------------------------------------------------- 2. LEVEL DATA
// terrain : list of [x, y] points joined by straight lines (y grows downward). First x must be 0, last x = width.
// start   : [x1, x2] of the START pad (yellow, with an H): where you take off. Both ends must be terrain points and the
//           ground between must be flat.
// finish  : [x1, x2] of the FINISH pad (green), same rules. Land here with every survivor aboard to win. Put it at the
//           right-hand end: the helicopter always faces right, so a level is a one-way run from left to right.
// ceiling : optional. Land hanging from the sky: a list of [x, y] points, joined by straight lines, that are its LOWER edge.
//           Everything above that edge is solid. x increases; it may start and stop anywhere inside the level (there is no
//           ceiling outside its first and last x), so start it with a very high point (y = -400) for a wall-like left edge.
//           Touching it crashes you, and it stops missiles, like the ground does. The room under it must be at least
//           GAP_FACTOR x the helicopter's height (190 px) everywhere.
// survivors: x positions of people standing on the ground.
// enemies : optional. { type: "gunner", x }                      a soldier standing on the ground at x
//                     { type: "chopper", x, y, range }          an enemy helicopter patrolling x-range .. x+range at height y
//                     { type: "chopper", x, y, range, vertical: true }   the same, but patrolling up and down: y-range .. y+range at x
// night   : optional. true = a dark starry sky, searchlights on every helicopter, and a glow around gunners and survivors.
// rain    : optional. true = rain streaks on the screen (looks only, no effect on the helicopter).
// chase   : optional. true = enemy helicopters hunt you once you come near, and shoot as they close in.
// ledges  : optional. Thin floating slabs: [{ x1, x2, y }], y = the top surface. Solid (crash, stop missiles and sight lines).
//           A gunner may stand on one: { type: "gunner", x, y }, with y = the ledge's y.
// hint    : optional. Which controls tip to show for the first seconds: "flight", "rescue", "fire" or "noMissiles" (see HINTS).
// noMissiles: optional. true = your helicopter has no missiles (no fire button, no lock-on). You can only avoid the enemies.
// heliScale / chopperScale: optional. With timeScale, your helicopter and your missiles run at heliScale, enemy helicopters and their
//           missiles at chopperScale, and everything else at timeScale.
// timeScale: optional. Slow motion: 1 = normal, 0.25 = everything at a quarter of normal speed. The game still draws 60 frames a second;
//           only the simulated time per frame shrinks, so it stays smooth.
// wind    : air speed in px/s, always blowing from right to left. 0 = calm. An idle helicopter slowly drifts left
//           at this speed; flying left is easier, flying right is harder. Leave it out for no wind.
const LEVELS = [
  {
    name: "1",                                        // from sketch "Level 1": fly across the sea, no survivors (stretched longer, steeper terrain)
    width: 2034,
    wind: 0,
    hint: "flight",
    terrain: [
      [0, 260], [81, 260], [261, 260], [269, DEEP], [1805, DEEP], [1814, 239],
      [1994, 239], [2002, DEEP], [2034, DEEP],
    ],
    start: [81, 261],
    finish: [1814, 1994],
    survivors: [],
  },
  {
    name: "2",                                        // from sketch "Level-2" (rescue only: no enemies) (stretched longer, steeper terrain)
    width: 3114,
    wind: 0,
    hint: "rescue",
    terrain: [
      [0, 330], [81, 330], [261, 330], [329, 330], [410, 302], [545, 232],
      [585, 225], [693, 225], [788, 225], [815, 218], [909, 176], [1584, 162],
      [1692, 190], [1760, 232], [1800, 246], [1854, 260], [2016, 281], [2057, 295],
      [2097, 337], [2124, 393], [2132, DEEP], [2885, DEEP], [2894, 246], [3074, 246],
      [3082, DEEP], [3114, DEEP],
    ],
    start: [81, 261],
    finish: [2894, 3074],
    survivors: [693, 1962],
  },
  {
    name: "3",                                        // from sketch "Level-3": four gunners, a cliff, a tunnel under a ceiling (stretched longer, steeper terrain)
    width: 4194,
    wind: 0,
    hint: "fire",
    terrain: [
      [0, 302], [81, 400], [261, 400], [315, 386], [410, 323], [477, 295],
      [545, 295], [626, 323], [869, 316], [990, 302], [1152, 92], [1220, 36],
      [1301, 1], [1368, -13], [1571, -27], [1787, -76], [1962, -76], [2057, -90],
      [2084, -90], [2092, DEEP], [3101, DEEP], [3110, 316], [3164, 302], [3258, 225],
      [3299, 211], [3582, 176], [3677, 155], [3690, 134], [3785, 127], [3906, 134],
      [3974, 120], [4154, 120], [4162, DEEP], [4194, DEEP],
    ],
    ceiling: [
      [2165, -610], [2219, -165], [2327, -160], [2475, -130], [2678, -60], [2799, -40],
      [2907, -40], [3150, -65], [3663, -70], [4194, -100],
    ],
    start: [81, 261],
    finish: [3974, 4154],
    survivors: [],
    enemies: [
      { type: "gunner", x: 788 }, { type: "gunner", x: 1976 }, { type: "gunner", x: 3110 },
      { type: "gunner", x: 3420 },
    ],
  },
  {
    name: "4",                                        // from sketch "Level-4": the staircase of gunners, a chopper, a survivor beyond the finish pad (stretched longer, steeper terrain)
    width: 3452,
    wind: 0,
    terrain: [
      [0, 235], [81, 235], [261, 235], [302, 373], [389, 395], [545, 400],
      [653, 400], [747, 395], [889, 345], [983, 285], [1145, 241], [1159, 208],
      [1274, 175], [1375, 108], [1436, 98], [1692, 81], [1706, 26], [1733, 20],
      [1739, 15], [1787, -84], [1800, -139], [1834, -139], [1861, -183], [1868, -178],
      [2165, -150], [2833, -156], [2840, -156], [3020, -156], [3087, -156], [3095, DEEP],
      [3133, DEEP], [3141, 26], [3404, 26], [3412, DEEP], [3452, DEEP],
    ],
    ceiling: [
      [0, 30], [101, 30], [201, 25], [383, -5], [457, 5], [497, -40],
      [558, -20], [619, -25], [646, -35], [727, -65], [761, -65], [808, -110],
      [862, -105], [889, -110], [916, -180], [983, -175], [1051, -190], [1078, -240],
      [1091, -235], [1099, -610], [1911, -610], [1927, -610], [1935, -500], [2333, -500],
      [2482, -480], [2678, -490], [2813, -460], [2965, -400], [3087, -360], [3283, -320],
      [3404, -300], [3452, -300],
    ],
    start: [81, 261],
    finish: [2840, 3020],
    survivors: [565, 3242],
    enemies: [
      { type: "gunner", x: 990 }, { type: "gunner", x: 1503 }, { type: "gunner", x: 1658 },
      { type: "gunner", x: 1712 }, { type: "gunner", x: 1766 }, { type: "chopper", x: 2374, y: -233, range: 295 },
    ],
  },
  {
    name: "5",                                                  // from sketch "Level-5": night and rain, searchlights on every helicopter (stretched longer, with steeper terrain)
    width: 3654,
    wind: 0,
    night: true,
    rain: true,
    terrain: [
      [0, 340], [81, 340], [261, 340], [268, DEEP], [720, DEEP], [734, 375],
      [801, 375], [835, 305], [862, 221], [923, 151], [990, 130], [1193, 109],
      [1476, 81], [1598, 88], [1699, 144], [1800, 193], [1922, 200], [2165, 207],
      [2408, 214], [2570, 193], [2657, 109], [2678, 39], [3022, 39], [3049, DEEP],
      [3096, DEEP], [3104, 291], [3110, 291], [3290, 291], [3298, 291], [3306, DEEP],
      [3344, DEEP], [3384, 53], [3546, 53], [3627, 326], [3654, DEEP],
    ],
    ledges: [{ x1: 126, x2: 246, y: -108 }],                      // the floating nook over the start pad (its gunner stands on it)
    ceiling: [                                                  // two hanging masses with a gap between them
      [840, -610], [848, -75], [1112, -100], [1314, -110], [1598, -130], [1719, -115],
      [1841, -60], [2003, -25], [2165, -15], [2173, -610], [2426, -610], [2435, -255],
      [2570, -235], [2813, -255], [3056, -290], [3096, -295], [3398, -275], [3654, -275],
    ],
    start: [81, 261],
    finish: [3110, 3290],
    survivors: [990, 3479],
    enemies: [
      { type: "gunner", x: 186, y: -108 }, { type: "gunner", x: 767 },
      { type: "gunner", x: 1537 }, { type: "gunner", x: 2185 },
      { type: "gunner", x: 2516 }, { type: "gunner", x: 2772 },
      { type: "chopper", x: 2495, y: -59, range: 133, vertical: true },
    ],
  },
  {
    name: "6",                                                  // from sketch "Level-6": the dogfight (stretched longer, with steeper terrain)
    width: 3452,
    wind: 0,
    chase: true,                                                // the helicopters hunt you once you come near
    terrain: [
      [0, 335], [81, 335], [261, 335], [322, 286], [403, 230], [484, 265],
      [585, 300], [828, 307], [1031, 293], [1193, 209], [1314, 188], [1841, 188],
      [2529, 188], [2603, 216], [2630, 244], [2738, 244], [2765, 258], [2867, 258],
      [2887, 251], [2975, 251], [3022, 286], [3096, 335], [3276, 335], [3330, 314],
      [3438, 314], [3452, 314],
    ],
    ceiling: [                                                  // a rough rock roof over the arena that steps down toward the pad on the right
      [81, -120], [261, -150], [383, -135], [639, -190], [801, -165], [1044, -215],
      [1233, -185], [1449, -235], [1638, -200], [1854, -250], [2070, -205], [2286, -240],
      [2502, -195], [2705, -230], [2880, -180], [2995, -160], [3062, -20], [3181, 60],
      [3310, 111], [3377, 105], [3452, 105],
    ],
    start: [81, 261],
    finish: [3096, 3276],
    survivors: [2671, 2813, 2934],
    enemies: [
      { type: "gunner", x: 848 }, { type: "gunner", x: 963 },
      { type: "chopper", x: 1382, y: -36, range: 60 }, { type: "chopper", x: 1571, y: -71, range: 70 },
      { type: "chopper", x: 1571, y: 20, range: 80 }, { type: "chopper", x: 1760, y: -134, range: 50 },
      { type: "chopper", x: 1760, y: -29, range: 70 }, { type: "chopper", x: 1760, y: 69, range: 90 },
    ],
  },
];

// ---------------------------------------------------------------- 3. LEVEL HELPERS
// Catches typos in level data early, with a message in the console.
// Height of a polyline (a list of [x, y] points, x increasing) at x, by straight lines between the points.
function lineY(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const x0 = pts[i - 1][0], y0 = pts[i - 1][1], x1 = pts[i][0], y1 = pts[i][1];
      return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
    }
  }
  return pts[pts.length - 1][1];
}

function validateLevel(L, index) {
  const where = "Level " + (index + 1) + " (" + L.name + "): ";
  const t = L.terrain;
  if (t[0][0] !== 0) throw new Error(where + "terrain must start at x = 0");
  if (t[t.length - 1][0] !== L.width) throw new Error(where + "terrain must end at x = width");
  for (let i = 1; i < t.length; i++) {
    if (t[i][0] <= t[i - 1][0]) throw new Error(where + "terrain x must increase (point " + i + ")");
  }
  for (const name of ["start", "finish"]) {
    if (!L[name]) throw new Error(where + "needs a " + name + " pad");
    const [x1, x2] = L[name];
    if (!t.some(p => p[0] === x1) || !t.some(p => p[0] === x2)) {
      throw new Error(where + name + " pad " + x1 + "-" + x2 + " must start and end on terrain points");
    }
    const ys = new Set(t.filter(p => p[0] >= x1 && p[0] <= x2).map(p => p[1]));
    if (ys.size !== 1) throw new Error(where + name + " pad " + x1 + "-" + x2 + " is not flat");
  }
  if (L.start[1] >= L.finish[0]) throw new Error(where + "the finish pad must be to the right of the start pad");
  if (L.ceiling) {
    const c = L.ceiling;
    if (c.length < 2) throw new Error(where + "a ceiling needs at least 2 points");
    for (let i = 1; i < c.length; i++) {
      if (c[i][0] <= c[i - 1][0]) throw new Error(where + "ceiling x must increase (point " + i + ")");
    }
    if (c[0][0] < 0 || c[c.length - 1][0] > L.width) throw new Error(where + "the ceiling must stay inside the level");
    const heliHeight = Math.max(...SKIDS.map(p => p[1])) - Math.min(...HULL.map(p => p[1]));   // rotor top to skids
    const minGap = GAP_FACTOR * heliHeight;
    for (let x = c[0][0]; x <= c[c.length - 1][0]; x += 10) {   // room to fly: ground (or water) minus ceiling edge
      const room = Math.min(lineY(t, x), WATER_Y) - lineY(c, x);
      if (room < minGap) throw new Error(where + "the ceiling leaves only " + Math.round(room) + " px of room at x = " + x + " (the rule needs " + minGap + ": " + GAP_FACTOR + " x the helicopter's height)");
    }
  }
  for (const l of L.ledges || []) {
    if (!(l.x1 < l.x2 && l.x1 >= 0 && l.x2 <= L.width)) throw new Error(where + "a ledge must have x1 < x2 inside the level");
    const room = Math.min(lineY(t, (l.x1 + l.x2) / 2), WATER_Y) - (l.y + LEDGE_THICK);
    if (room < GAP_FACTOR * (Math.max(...SKIDS.map(p => p[1])) - Math.min(...HULL.map(p => p[1])))) throw new Error(where + "a ledge at x " + l.x1 + " leaves too little room below it");
  }
  if (L.wind !== undefined && !(L.wind >= 0)) throw new Error(where + "wind must be a number, 0 or more");
  for (const e of L.enemies || []) {
    if (e.type !== "gunner" && e.type !== "chopper") throw new Error(where + "unknown enemy type " + e.type);
    if (!(e.x > 0 && e.x < L.width)) throw new Error(where + "enemy x must be inside the level");
    if (e.type === "chopper" && !(typeof e.y === "number" && e.range > 0)) throw new Error(where + "a chopper needs y and range");
  }
}
// Level 7: Level 4 again, in slow motion (a quarter speed).
LEVELS.push({ ...LEVELS[3], name: "7", timeScale: 0.25, heliScale: 0.4, chopperScale: 0.35 });
// Level 8: Level 5 in daylight, with a longer cave, no first survivor, and no missiles for you.
LEVELS.push({
    name: "8",                                        // from level 5, in daylight: no missiles for you, rescue only (a cave with extra steep drops)
    width: 4354,
    wind: 0,
    hint: "noMissiles",
    noMissiles: true,                                           // your helicopter has no missiles: the gunners and chopper can only be avoided
    terrain: [
      [0, 340], [81, 340], [261, 340], [268, DEEP], [720, DEEP], [734, 375],
      [801, 375], [835, 305], [862, 221], [923, 151], [990, 130], [1193, 109],
      [1476, 81], [1598, 88], [1660, 95], [1675, 215], [1850, 225], [1865, 350],
      [2250, 360], [2340, 300], [2480, 230], [2600, 207], [2865, 207], [3108, 214],
      [3270, 193], [3357, 109], [3378, 39], [3722, 39], [3749, DEEP], [3796, DEEP],
      [3804, 291], [3810, 291], [3990, 291], [3998, 291], [4006, DEEP], [4044, DEEP],
      [4084, 53], [4246, 53], [4327, 326], [4354, DEEP],
    ],
    ceiling: [
      [840, -610], [848, -75], [1112, -100], [1314, -110], [1598, -130], [1719, -115],
      [1841, -60], [1900, 0], [2000, 100], [2250, 150], [2340, 95], [2480, 10],
      [2600, -15], [2865, -15], [2873, -610], [3126, -610], [3135, -255], [3270, -235],
      [3513, -255], [3756, -290], [3796, -295], [4098, -275], [4354, -275],
    ],
    ledges: [{ x1: 126, x2: 246, y: -108 }],
    start: [81, 261],
    finish: [3810, 3990],
    survivors: [4179],
    enemies: [
      { type: "gunner", x: 186, y: -108 }, { type: "gunner", x: 767 }, { type: "gunner", x: 1537 },
      { type: "gunner", x: 2885 }, { type: "gunner", x: 3216 }, { type: "gunner", x: 3472 },
      { type: "chopper", x: 3195, y: -59, range: 133, vertical: true }, { type: "gunner", x: 2050 },
    ],
  });
LEVELS.forEach(validateLevel);

let level = null; // the level currently being played (one entry of LEVELS)

// Height of the ground at world position x (linear interpolation between terrain points).
function groundY(x) { return Math.min(landY(x), WATER_Y); }   // the water is ground too
function landY(x) { return lineY(level.terrain, x); }

// Height of the ceiling's lower edge at x. Anything with y smaller than this is inside the ceiling (up is smaller y).
// Where the level has no ceiling this is -Infinity, so nothing is ever inside it.
function inLedge(x, y) {   // is the point inside a floating ledge?
  for (const l of level.ledges || []) if (x >= l.x1 && x <= l.x2 && y >= l.y && y <= l.y + LEDGE_THICK) return true;
  return false;
}
function ceilingY(x) {
  const c = level.ceiling;
  if (!c || x < c[0][0] || x > c[c.length - 1][0]) return -Infinity;
  return lineY(c, x);
}

// Index of the pad that contains x, or -1.
function padAt(x) {
  for (const name of ["start", "finish"]) {
    if (x >= level[name][0] && x <= level[name][1]) return name;
  }
  return null;
}

// ---------------------------------------------------------------- 4. GAME STATE
const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");

// The canvas fills the whole window (inside any phone notch). A wider screen simply shows more of the world to the
// sides, so VIEW_W grows with the shape of the screen, but never below 800: you never see less than a 16:9 screen shows.
// Sharpness: the canvas is drawn at the real pixel size of the window (times the screen's pixel density).
// A fixed 800 x 450 canvas that the browser stretches looks blurry. All drawing code still thinks in VIEW_W x VIEW_H;
// renderScale converts that to real pixels.
let renderScale = 1;
let safe = { l: 0, r: 0, t: 0, b: 0 };   // game pixels the notch / rounded corners cover on each side: the writing stays clear of them
let buttonStrip = 0;   // game pixels at the bottom of the canvas covered by the touch buttons (0 on desktop)
function resizeCanvas() {
  // The canvas covers the whole screen, notch and all (the world is drawn right to the edges). Only the writing and the
  // buttons keep clear of the notch and rounded corners: 'safe' says how far, in game pixels.
  const pad = getComputedStyle(document.body);   // the page's padding is the notch / corner allowance (see index.html)
  const availW = document.body.clientWidth, availH = document.body.clientHeight;
  const aspect = clamp(availW / availH, MIN_ASPECT, MAX_ASPECT);
  const cssW = Math.min(availW, availH * aspect), cssH = cssW / aspect;
  canvas.style.width = cssW + "px";
  canvas.style.height = cssH + "px";
  VIEW_W = Math.round(VIEW_H * aspect);
  // Phones draw about 0.9 million pixels, whatever their shape, to stay fast; computers draw up to 2560 across.
  const pixelW = Math.min(TOUCH ? Math.round(Math.sqrt(900000 * aspect)) : 2560, Math.round(cssW * (window.devicePixelRatio || 1)));
  canvas.width = pixelW;
  canvas.height = Math.round(pixelW / aspect);
  renderScale = pixelW / VIEW_W;
  const toGame = VIEW_H / cssH;                  // css pixels -> game pixels
  const edge = v => Math.max(0, parseFloat(v) || 0) * toGame;
  safe = { l: edge(pad.paddingLeft), r: edge(pad.paddingRight), t: edge(pad.paddingTop), b: edge(pad.paddingBottom) };
  // On touch screens the buttons sit on top of the canvas. Measure how far up the highest one reaches and keep exactly
  // that strip clear of the game, so this works for any screen shape and button size without a fixed guess.
  buttonStrip = 0;
  if (TOUCH) {
    const canvasBottom = canvas.getBoundingClientRect().bottom;
    for (const b of document.querySelectorAll("#controls .btn")) {
      if (b.offsetParent === null) continue;       // a hidden button (no missiles on this level) does not count
      const reach = canvasBottom - b.getBoundingClientRect().top + BUTTON_CLEARANCE;   // css pixels
      buttonStrip = Math.max(buttonStrip, reach * toGame);                              // game pixels
    }
    buttonStrip = clamp(buttonStrip, 0, VIEW_H * 0.45);
  }
}
window.addEventListener("resize", resizeCanvas);
if (window.visualViewport) visualViewport.addEventListener("resize", resizeCanvas);

let levelIndex = 0;
let state = "play";     // "play" | "crashed" | "won" | "end"
let levelTime = 0;      // seconds since the level started
let camX = 0, camY = 0; // top-left corner of what the camera sees, in world pixels
let shake = 0;          // screen shake: 1 right after an explosion, 0 when it is over
let heli, survivors, particles, streaks, enemies, missiles;   // missiles: yours AND the enemies' (see 'owner')
let menuHelp = false;     // true while the "Add to Home Screen" steps are showing
let installPrompt = null; // Chrome's install prompt, kept until the player taps the button
let installed = false;
let rain = [];   // rain drops on the screen: { x, y, spd }
let lock = { target: null, time: 0 }; // what the missile lock is on, and for how long

// The zoom actually used: never zoomed out further than the level is wide.
function effZoom() { return Math.max(ZOOM, VIEW_W / level.width); }

// Where the camera wants to be: the helicopter sits left of centre so you see further ahead.
function cameraTarget() {
  const Z = effZoom(), vw = VIEW_W / Z, vh = VIEW_H / Z;
  const x = clamp(heli.x - vw * 0.4 + heli.vx * 0.25, 0, level.width - vw);
  // The bottom edge of what we show is the bottom of the world, plus (on a touch screen) room for the buttons.
  // If the screen shows the whole height of the world, pin that edge to the bottom of the screen.
  const bottom = WORLD_H + buttonStrip / Z;
  const y = vh >= bottom - WORLD_TOP ? bottom - vh : clamp(heli.y - vh * 0.55, WORLD_TOP, bottom - vh);
  return [x, y];
}

function loadLevel(i) {
  document.body.classList.remove("menu");
  levelIndex = i;
  level = LEVELS[i];
  const pad = level.start;
  const padY = groundY(pad[0]);
  heli = {
    x: (pad[0] + pad[1]) / 2, y: padY - SKIDS[0][1],
    vx: 0, vy: 0,
    a: 0, w: 0,                // tilt angle and how fast it is changing
    throttle: THROTTLE_HOVER,
    landed: true, pad: "start",   // pad: which pad you are sitting on
    rope: 0, rotor: 0, dead: false,
    hp: HELI_HP, invuln: 0, fireCd: 0,
  };
  survivors = level.survivors.map(x => ({ x, y: groundY(x), mode: "wait" })); // wait -> climb -> aboard
  enemies = (level.enemies || []).map(d => d.type === "chopper"
    ? { type: "chopper", cx: d.x, baseY: d.y, range: d.range, vertical: !!d.vertical, vx: 0, vy: 0, hunting: false,
        slot: rand() * 6.28, dist: CHASE_DIST_MIN + rand() * (CHASE_DIST_MAX - CHASE_DIST_MIN), x: d.x, y: d.y, hp: CHOPPER_HP, alive: true,
        cd: 0.5 + rand() * 1.5, phase: rand() * 6.28, face: 1, rotor: 0, radius: 24 }
    : { type: "gunner", x: d.x, y: d.y !== undefined ? d.y : groundY(d.x), hp: 1, alive: true, cd: 0.5 + rand() * 1.5, aim: Math.PI, face: -1, radius: 12 });
  missiles = [];
  lock = { target: null, time: 0 };
  document.querySelectorAll('.btn[data-key="fire"]').forEach(b => { b.style.display = level.noMissiles ? "none" : ""; });   // no missiles: no fire buttons
  resizeCanvas();
  particles = [];
  shake = 0;
  streaks = [];
  for (let i = 0; i < 22; i++) streaks.push(newStreak(true));
  rain = level.rain ? Array.from({ length: RAIN_DROPS }, () => newDrop(true)) : [];
  state = "play";
  levelTime = 0;
  [camX, camY] = cameraTarget();
}

// A thin streak of 'wind' on screen. Purely cosmetic: it shows which way and how hard the air moves.
// The start menu: Level 1's sea and start tower as the backdrop, with the helicopter idling on its pad.
function showMenu() {
  loadLevel(0);
  state = "menu";
  setHelp(false);
  refreshMenu();
  document.body.classList.add("menu");      // shows the menu (HTML in index.html, so it also works held upright) and hides the game and its buttons
}
const byId = id => document.getElementById(id);
function startFlying() {
  unlockAudio();
  goFullscreen();       // on Android this also turns the phone sideways; on an iPhone the 'turn your phone' message does that job
  loadLevel(0);
}
function setHelp(on) { menuHelp = on; byId("menu-main").hidden = on; byId("menu-steps").hidden = !on; }
// The steps for putting the game on the home screen. They differ for iPhone / iPad (Safari) and Android (Chrome).
function refreshMenu() {
  byId("home").hidden = byId("home-note").hidden = !canAddHome();
  const steps = IS_IOS
    ? ["Open this page in <b>Safari</b> (not inside another app).",
       "Tap the <b>Share</b> button: the square with an arrow pointing up.",
       "Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.",
       "Open Kopter from your home screen. It plays full screen."]
    : ["Open this page in <b>Chrome</b>.",
       "Tap the <b>menu</b>: the three dots at the top right.",
       "Tap <b>Add to Home screen</b> (or <b>Install app</b>), then confirm.",
       "Open Kopter from your home screen. It plays full screen."];
  byId("steps-list").innerHTML = steps.map(t => "<li>" + t + "</li>").join("");
  byId("steps-platform").textContent = IS_IOS ? "iPhone / iPad" : "Android";
}
byId("start").addEventListener("click", startFlying);
byId("home").addEventListener("click", () => addToHomeScreen());
byId("steps-back").addEventListener("click", () => setHelp(false));
function menuPill() { return { x: VIEW_W / 2 - 32, y: 8 + safe.t, w: 64, h: 22 }; }   // the small MENU button at the top of the screen while playing
// The tips shown for the first seconds of a level (chosen by level.hint)
const HINTS = {
  flight: {
    desktop: ["Hold Up: thrust    Right: tilt forward    Left: back up    Down: less thrust",
              "Land gently and level on the green pad to finish.    R: restart    Esc: menu"],
    touch:   ["Up / Down: thrust    Right: tilt forward    Left: back up",
              "Land gently and level on the green pad to finish."],
  },
  rescue: {
    desktop: ["Hover over a survivor: the rope lowers by itself and lifts them aboard.",
              "Rescuing is mandatory: bring every survivor aboard, then land on the green pad."],
    touch:   ["Hover over a survivor: the rope lowers by itself and lifts them aboard.",
              "Rescuing is mandatory: bring every survivor aboard, then land on the green pad."],
  },
  fire: {
    desktop: ["F: fire a missile. Keep an enemy in front of the nose until the lock turns red.",
              "Killing everyone is not mandatory: you only have to reach the green pad."],
    touch:   ["Fire buttons: fire a missile. Keep an enemy in front of the nose until the lock turns red.",
              "Killing everyone is not mandatory: you only have to reach the green pad."],
  },
  noMissiles: {
    desktop: ["No missiles on this level: stay out of the enemies' sight.",
              "Rescuing is mandatory: pick up the survivor, then land on the green pad."],
    touch:   ["No missiles on this level: stay out of the enemies' sight.",
              "Rescuing is mandatory: pick up the survivor, then land on the green pad."],
  },
};

function newDrop(anywhere) {
  return { x: Math.random() * (VIEW_W + 120), y: anywhere ? Math.random() * VIEW_H : -RAIN_LENGTH, spd: RAIN_SPEED * (0.8 + Math.random() * 0.4) };
}
function updateRain(dt) {
  for (let i = 0; i < rain.length; i++) {
    const d = rain[i];
    d.y += d.spd * dt; d.x += d.spd * RAIN_SLANT * dt;
    if (d.y > VIEW_H || d.x < -RAIN_LENGTH) rain[i] = newDrop(false);
  }
}

function newStreak(anywhere) {
  return { x: anywhere ? Math.random() * VIEW_W : VIEW_W + Math.random() * 80, y: Math.random() * VIEW_H * 0.85,
           len: 20 + Math.random() * 40, spd: 0.7 + Math.random() * 0.6 };
}

// A small seeded random number generator, so a test can replay exactly the same fight.
let rngState = 12345;
function seedRandom(n) { rngState = n >>> 0; }
function rand() {
  rngState = (rngState + 0x6D2B79F5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function aboardCount() { return survivors.filter(s => s.mode === "aboard").length; }

// Converts a point on the helicopter (local coordinates) to a world position. The nose always points right.
function toWorld(px, py) {
  const c = Math.cos(heli.a), s = Math.sin(heli.a);
  return [heli.x + px * c - py * s, heli.y + px * s + py * c];
}

// ---------------------------------------------------------------- 5. INPUT
const keys = { up: false, down: false, left: false, right: false, fire: false };
const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right", KeyF: "fire", KeyX: "fire",
};
window.addEventListener("keydown", e => {
  if (state === "menu") {                                   // the start menu: Enter / Space starts flying; any key closes the home-screen steps
    if (menuHelp) setHelp(false);
    else if (e.code === "Enter" || e.code === "Space") startFlying();
    if (e.code === "KeyM") toggleMute();
    unlockAudio();
    e.preventDefault();
    return;
  }
  if (e.code === "Escape") { showMenu(); return; }
  const k = KEYMAP[e.code];
  if (k) { keys[k] = true; e.preventDefault(); }
  if (e.code === "KeyR") loadLevel(levelIndex);
  if (e.code === "KeyM") toggleMute();
  unlockAudio(); // browsers only allow sound after a key press or click
  if (e.code === "Enter") advance();
});
window.addEventListener("keyup", e => {
  const k = KEYMAP[e.code];
  if (k) { keys[k] = false; e.preventDefault(); }
});
// Lets go of every key and on-screen button (used when the window loses focus or the game pauses).
function releaseAll() {
  for (const k in keys) keys[k] = false;
  for (const k in fingers) fingers[k].clear();
  for (const el of document.querySelectorAll("[data-key]")) el.classList.remove("down");
}
window.addEventListener("blur", releaseAll);

// Enter: next level after winning, or back to the menu after the last one.
function advance() {
  if (state === "won") loadLevel(levelIndex + 1);
  else if (state === "end") showMenu();
}

// ---------------------------------------------------------------- 5a. TOUCH CONTROLS
// On a phone or tablet the buttons in index.html (left, right, up, down, and a fire button beside each thumb) press the
// same keys as the keyboard. Add ?touch to the address to try them with a mouse on a computer.
const TOUCH = matchMedia("(pointer: coarse)").matches || /[?&]touch\b/.test(location.search);
if (TOUCH) document.body.classList.add("touch");

// Home screen: the game can be added to a phone's home screen and then plays truly full screen.
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const IS_STANDALONE = matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || navigator.standalone === true;
function canAddHome() { return TOUCH && !IS_STANDALONE && !installed; }   // phones and tablets only, and not once it is already a home-screen app
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; });   // Chrome on Android: lets the button install in one tap
window.addEventListener("appinstalled", () => { installed = true; installPrompt = null; });
function addToHomeScreen() {
  if (installPrompt) { const p = installPrompt; installPrompt = null; p.prompt(); }   // Android with the prompt ready
  else setHelp(true);                                                                // iPhone / iPad, or no prompt yet: show the steps
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

// A key stays pressed while at least one finger is on any button for it (fire has two buttons).
const fingers = {};   // key -> the fingers (pointer ids) currently pressing it
for (const el of document.querySelectorAll("[data-key]")) {
  const key = el.dataset.key;
  fingers[key] = fingers[key] || new Set();
  const press = (e, on) => {
    e.preventDefault();
    if (on) fingers[key].add(e.pointerId); else fingers[key].delete(e.pointerId);
    keys[key] = fingers[key].size > 0;
    el.classList.toggle("down", on);
    unlockAudio();   // on a touch screen it is lifting a finger that counts as a tap, so we try on both
  };
  el.addEventListener("pointerdown", e => {
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* the release below still works without it */ }
    press(e, true);
  });
  el.addEventListener("pointerup", e => press(e, false));
  el.addEventListener("pointercancel", e => press(e, false));
}

// On the end screens a tap on the game replaces R and Enter.
let stateTime = 0;   // seconds since the level stopped being played (a tap in the first moments is ignored)
const inRect = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
function viewPoint(e) {    // where a pointer is on the canvas, in game pixels
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * VIEW_W, (e.clientY - r.top) / r.height * VIEW_H];
}
canvas.addEventListener("pointerdown", e => {
  unlockAudio();
  const [vx, vy] = viewPoint(e);
  if (state === "menu") return;
  if (inRect(menuPill(), vx, vy)) { showMenu(); return; }
  if (!TOUCH || state === "play" || stateTime < 0.6) return;
  if (state === "won" || state === "end") advance(); else loadLevel(levelIndex);
});

if (TOUCH) {
  // Keep Apple's (and Android's) shortcuts out of the way: pinch zoom, double-tap zoom, the magnifier and menus from a
  // long press, selecting text, scrolling. (The same things are also switched off in the styles in index.html.)
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(type, e => e.preventDefault());
  document.addEventListener("touchstart", e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener("touchmove", e => e.preventDefault(), { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener("touchend", e => {
    unlockAudio();
    if (state !== "menu") goFullscreen();    // from the menu, the Start button does it (and it stays upright until then)
    const now = Date.now();
    if (now - lastTouchEnd < 400) e.preventDefault();   // a second quick tap would zoom in
    lastTouchEnd = now;
  }, { passive: false });
  for (const type of ["contextmenu", "selectstart", "dblclick"]) document.addEventListener(type, e => e.preventDefault());
}

// Android browsers and iPads can go truly full screen (and hold landscape). iPhones cannot: there, use "Add to Home Screen".
function goFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: "hide" })
    .then(() => { if (screen.orientation && screen.orientation.lock) return screen.orientation.lock("landscape"); })
    .catch(() => { /* not allowed here: nothing to do */ });
}

// The game stands still (and goes quiet) while the tab is hidden or a phone is held upright.
function isPaused() { return document.hidden || (TOUCH && innerHeight > innerWidth); }
let wasPaused = false;
function syncPause() {
  const paused = isPaused();
  if (paused !== wasPaused) {
    wasPaused = paused;
    releaseAll();
    if (audioCtx) { if (paused) audioCtx.suspend(); else audioCtx.resume(); }
  }
  return paused;
}
document.addEventListener("visibilitychange", syncPause);
window.addEventListener("resize", syncPause);

// ---------------------------------------------------------------- 5b. SOUND
// Sound effects are .wav files in the sounds/ folder, played with the Web Audio API. If they fail to load (for example
// the page was opened as a file:// address) the game simply stays silent. M mutes and unmutes.
const SOUND_VOLUME = 0.7;     // master volume, 0 to 1
// The rotor is not a file: it is made live (see createRotorSound) so its pitch can follow the throttle.
const ROTOR_VOLUME = 0.45;        // loudness of the rotor next to the other sounds, 0 to 1
const ROTOR_BEATS_PER_RAD = 0.35; // "thwop" beats per second for every radian per second the rotor turns (hover is about 7 per second)
// Each sound is either one ["file", volume] or a list of them. With a list, a random one plays each time, for variety.
// Volume is 1 for the file as it is; above 1 makes a quiet file louder, below 1 makes a loud one softer.
const SOUND_FILES = {
  launch:      [["sounds/missile_fire1.wav", 1.0]],               // you fire a missile
  enemyLaunch: [["sounds/missile_fire1.wav", 0.6]],               // an enemy fires one (the same missile, quieter)
  lock:        [["sounds/Aiming lock.wav", 0.8]],                 // the lock-on is made
  explosion:   ["sounds/cs_explosion_02.wav", 0.8],              // every explosion, including crashes
};
let audioCtx = null, masterGain = null, muted = false, rotorSound = null;
const soundBuffers = {};     // name -> [{ buffer, volume }] for the files that loaded
const soundLog = [];          // the last 200 sounds played, as {name, pan} (used by the tests)

function unlockAudio() {
  if (audioCtx) { if (audioCtx.state === "suspended") audioCtx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = muted ? 0 : SOUND_VOLUME;
  masterGain.connect(audioCtx.destination);
  rotorSound = createRotorSound(audioCtx, masterGain);
  const decoded = {};                      // file -> its decoded sound, so a file used twice is only fetched once
  for (const name in SOUND_FILES) {
    soundBuffers[name] = [];
    const entry = SOUND_FILES[name];
    const choices = typeof entry[0] === "string" ? [entry] : entry;   // one [file, volume], or a list of them
    for (const [file, volume] of choices) {
      decoded[file] = decoded[file] || fetch(file)
        .then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(data => audioCtx.decodeAudioData(data));
      decoded[file]
        .then(buffer => soundBuffers[name].push({ buffer, volume }))
        .catch(err => console.warn("sound not loaded:", file, err));
    }
  }
}

// Builds the rotor sound inside any audio context and sends it to 'out'. Two layers:
//   - a rush of noise whose loudness is chopped by a falling ramp, which gives the sharp "thwop" of each blade passing
//   - a low rough tone underneath for the engine
// Call .set(...) to change it as the throttle changes. (ctx can also be an OfflineAudioContext, which the tests use.)
function createRotorSound(ctx, out) {
  const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noiseBuffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;

  const whoosh = ctx.createBiquadFilter();          // dull the noise: low and thuddy at idle, brighter with speed
  whoosh.type = "lowpass";
  const chop = ctx.createGain();                    // its gain swings 1 -> 0 over each beat, then jumps back to 1
  chop.gain.value = 0.5;
  const beat = ctx.createOscillator();
  beat.type = "sawtooth";
  const beatDepth = ctx.createGain();
  beatDepth.gain.value = -0.5;
  beat.connect(beatDepth);
  beatDepth.connect(chop.gain);                     // gain = 0.5 - 0.5 * sawtooth

  const engine = ctx.createOscillator();
  engine.type = "sawtooth";
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = "lowpass";
  engineFilter.frequency.value = 220;
  const engineGain = ctx.createGain();
  engineGain.gain.value = 0.3;

  const level = ctx.createGain();                   // the overall loudness, 0 when the rotor should be silent
  level.gain.value = 0;
  noise.connect(whoosh); whoosh.connect(chop); chop.connect(level);
  engine.connect(engineFilter); engineFilter.connect(engineGain); engineGain.connect(level);
  level.connect(out);
  noise.start(); beat.start(); engine.start();

  return {
    // p comes from rotorSoundParams. 'on' false fades it to silence. 'fast' jumps there at once instead of gliding.
    set(p, on, fast) {
      const t = ctx.currentTime, glide = fast ? 0.001 : 0.06;
      beat.frequency.setTargetAtTime(p.beatHz, t, glide);
      whoosh.frequency.setTargetAtTime(p.cutoff, t, glide);
      engine.frequency.setTargetAtTime(p.engineHz, t, glide);
      level.gain.setTargetAtTime(on ? p.level : 0, t, on ? glide : 0.15);
    },
  };
}

// What the rotor should sound like for a given rotor speed (radians per second, from rotorSpeed).
function rotorSoundParams(speed, k) {   // k: slow-motion factor for your helicopter (1 = normal)
  const n = clamp((speed - 8) / 32, 0, 1);           // 0 = idling on the pad ... 1 = full climb
  return {
    beatHz: speed * ROTOR_BEATS_PER_RAD * k,                // the thwop slows down in step
    cutoff: (350 + 900 * n) * (0.5 + 0.5 * k),
    engineHz: (80 + 80 * n) * Math.sqrt(k),                  // the pitch drops too, but gently so it stays audible
    level: ROTOR_VOLUME * (0.35 + 0.65 * n),
  };
}

// Keeps the rotor sound in step with the throttle. Silent whenever the helicopter is not flying (crashed, level over).
function updateRotorSound() {
  if (rotorSound) rotorSound.set(rotorSoundParams(rotorSpeed(), tk.heli), state === "play" && !heli.dead);
}

function toggleMute() {
  muted = !muted;
  if (masterGain) masterGain.gain.value = muted ? 0 : SOUND_VOLUME;
}

// Play a sound that happened at world position x. Every sound plays at its own volume from SOUND_FILES, wherever it
// happened; it is only panned left or right (-1 to 1) by where it is compared with your helicopter.
// If the sound has several files, one is picked at random.
function playSound(name, x) {
  const pan = clamp((x - heli.x) / 600, -1, 1);
  soundLog.push({ name, pan: +pan.toFixed(2) });
  if (soundLog.length > 200) soundLog.shift();
  const choices = soundBuffers[name];
  if (!audioCtx || muted || !choices || !choices.length) return;
  const pick = choices[Math.floor(Math.random() * choices.length)];
  const src = audioCtx.createBufferSource();
  src.buffer = pick.buffer;
  const gain = audioCtx.createGain();
  gain.gain.value = pick.volume;
  src.connect(gain);
  if (audioCtx.createStereoPanner) {
    const panner = audioCtx.createStereoPanner();
    panner.pan.value = pan;
    gain.connect(panner);
    panner.connect(masterGain);
  } else {
    gain.connect(masterGain);
  }
  src.start();
}

// ---------------------------------------------------------------- 6. UPDATE
// Slow motion. level.timeScale slows the whole world (gunners, smoke, waves, explosions...). Your helicopter (and your missiles)
// can run at their own speed with level.heliScale, and enemy helicopters (and their missiles) with level.chopperScale.
// 'tk' holds the three multipliers for the current frame.
let tk = { world: 1, heli: 1, chopper: 1 };
function update(dt) {
  const realDt = dt;
  const ts = level.timeScale || 1;
  tk = { world: ts, heli: level.heliScale !== undefined ? level.heliScale : ts, chopper: level.chopperScale !== undefined ? level.chopperScale : ts };
  dt *= ts;
  levelTime += dt;
  stateTime = state === "play" ? 0 : stateTime + realDt;   // the 'tap to continue' delay stays in real seconds
  if (state === "play") {
    const hd = realDt * tk.heli;
    updateHeli(hd);
    updateRope(hd);
    updateSurvivors(hd);
    updateCombat(realDt);
    checkWin();
  }
  updateParticles(dt);
  updateStreaks(dt);
  updateRain(dt);
  updateCamera(realDt * tk.heli);
  updateRotorSound();
}

// How fast your rotor turns (radians per second): faster with more throttle, slower while sitting on a pad.
// The picture and the sound both use this.
function rotorSpeed() {
  return (heli.landed ? 12 : 30) * (0.5 + heli.throttle);
}

function updateHeli(dt) {
  const h = heli;
  h.rotor += dt * rotorSpeed();

  // Throttle glides toward the value for the key you are holding
  let target = THROTTLE_HOVER;
  if (keys.up) target = THROTTLE_CLIMB;
  else if (keys.down) target = THROTTLE_DESCEND;
  h.throttle += clamp(target - h.throttle, -THROTTLE_RATE * dt, THROTTLE_RATE * dt);

  // Sitting on the pad: just wait until the player pulls Up
  if (h.landed) {
    if (!keys.up) return;
    h.landed = false;
    h.vy = -30;
  }

  // Tilt: Right dips the nose (and pushes you forward), Left lifts it (and backs you up).
  // A spring pulls the angle back to level and damping calms the wobble.
  const turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  h.w += (TURN_ACCEL * turn - TILT_SPRING * h.a - TILT_DAMPING * h.w) * dt;
  h.a += h.w * dt;
  h.a = clamp(h.a, -1.2, 1.2);

  // Thrust points along the helicopter's "up". Tilt it and part of the thrust pushes you sideways.
  const thrust = h.throttle * MAX_THRUST;
  h.vx += Math.sin(h.a) * thrust * dt;
  h.vy += (-Math.cos(h.a) * thrust + GRAVITY) * dt;
  // Air drag pulls your speed toward the speed of the air. Calm air = 0, so drag just slows you down.
  // With wind the air moves left, so an idle helicopter ends up drifting left at the wind speed.
  const drag = Math.exp(-DRAG * dt);
  const airVx = -(level.wind || 0);
  h.vx = airVx + (h.vx - airVx) * drag;
  h.vy *= drag;

  h.x += h.vx * dt;
  h.y += h.vy * dt;

  // Edges of the world and the ceiling are soft walls
  if (h.x < 20) { h.x = 20; h.vx = Math.max(h.vx, 0); }
  if (h.x > level.width - 20) { h.x = level.width - 20; h.vx = Math.min(h.vx, 0); }
  if (h.y < CEILING_Y) { h.y = CEILING_Y; h.vy = Math.max(h.vy, 0); }

  collide();
}

// Checks every body part against the ground.
function collide() {
  const h = heli;

  // 1) Skids touching the ground: a safe landing on a pad, or a crash
  let skidHit = false;
  const skidPads = [];
  for (const [sx, sy] of SKIDS) {
    const [wx, wy] = toWorld(sx, sy);
    skidPads.push(padAt(wx));
    if (wy >= groundY(wx)) skidHit = true;
  }
  if (skidHit) {
    const onPad = skidPads[0] !== null && skidPads[0] === skidPads[1];
    const gentle = h.vy <= LAND_MAX_VY && Math.abs(h.vx) <= LAND_MAX_VX && Math.abs(h.a) <= LAND_MAX_ANGLE;
    if (onPad && gentle) {
      h.landed = true;
      h.pad = skidPads[0];
      h.vx = 0; h.vy = 0; h.a = 0; h.w = 0;
      h.y = groundY(h.x) - SKIDS[0][1];
      return;
    }
    crash();
    return;
  }

  // 2) Any other part touching the ground is always a crash
  for (const [px, py] of HULL) {
    const [wx, wy] = toWorld(px, py);
    if (wy >= groundY(wx)) { crash(); return; }
  }

  // 3) Any part (skids included) inside the ceiling is a crash too
  for (const [px, py] of SKIDS.concat(HULL)) {
    const [wx, wy] = toWorld(px, py);
    if (wy <= ceilingY(wx) || inLedge(wx, wy)) { crash(); return; }
  }
}

function crash() {
  state = "crashed";
  heli.dead = true;
  spawnExplosion(heli.x, heli.y);
  playSound("explosion", heli.x);
  // The wreck kills everyone (gunners and survivors) within the blast radius of any part of the helicopter
  for (const e of enemies) {
    if (e.alive && e.type === "gunner" && heliWithin(...enemyPos(e), MISSILE_BLAST)) damageEnemy(e);
  }
  for (const s of survivors) {
    if ((s.mode === "wait" || s.mode === "climb") && heliWithin(s.x, s.y - 12, MISSILE_BLAST)) killSurvivor(s);
  }
}

// Where the rope starts and ends this frame.
function ropeTip() {
  const topY = heli.y + 10;
  const len = Math.min(heli.rope, Math.max(0, groundY(heli.x) - 2 - topY));
  return { x: heli.x, topY, y: topY + len, len };
}

// The rope lowers by itself when a waiting survivor is close enough to reach, and winds back in otherwise.
// While someone is climbing it always winds in, to pull them up first.
function ropeShouldBeOut() {
  if (heli.landed || heli.dead) return false;
  if (survivors.some(s => s.mode === "climb")) return false;
  return survivors.some(s => s.mode === "wait" && Math.abs(s.x - heli.x) < ROPE_AUTO_X
                              && s.y - PERSON_H <= heli.y + 10 + ROPE_MAX);
}

function updateRope(dt) {
  if (ropeShouldBeOut()) heli.rope = Math.min(ROPE_MAX, heli.rope + ROPE_OUT * dt);
  else heli.rope = Math.max(0, heli.rope - ROPE_IN * dt);
  // The rope cannot be longer than the distance to the ground
  heli.rope = ropeTip().len;
}

function updateSurvivors(dt) {
  const tip = ropeTip();
  for (const s of survivors) {
    if (s.mode === "wait") {
      // Grab: rope tip is next to their feet and the rope is out
      if (heli.rope > BOARD_LEN + 4 && Math.abs(tip.x - s.x) < REACH_X && tip.y >= s.y - PERSON_H) {
        s.mode = "climb";
      }
    } else if (s.mode === "climb") {
      // Hang on the rope tip, a little lagging behind so it feels like swinging
      s.x += (tip.x - s.x) * Math.min(1, 10 * dt);
      s.y = tip.y;
      if (heli.rope <= BOARD_LEN) s.mode = "aboard";
    }
  }
}

function lostCount() { return survivors.filter(s => s.mode === "dead").length; }

function checkWin() {
  if (state !== "play") return;   // crashed during this very step: keep the "Crashed" message
  if (lostCount() > LOSSES_ALLOWED) { state = "failed"; return; }
  const stillOut = survivors.some(s => s.mode === "wait" || s.mode === "climb");
  if (!stillOut && (survivors.length === 0 || aboardCount() > 0) && heli.landed && heli.pad === "finish") {
    state = levelIndex + 1 < LEVELS.length ? "won" : "end";
  }
}

// ---- Combat ------------------------------------------------------------------------------
function angDiff(a, b) { return ((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; } // shortest signed angle from b to a
function enemyPos(e) { return e.type === "gunner" ? [e.x, e.y - 12] : [e.x, e.y]; }  // the middle of the enemy

// True if nothing solid is between two points (we walk along the line and compare with the ground).
function lineClear(x0, y0, x1, y1) {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    if (y >= groundY(x) || y <= ceilingY(x) || inLedge(x, y)) return false;
  }
  return true;
}

function updateCombat(realDt) {
  const h = heli, hd = realDt * tk.heli;
  h.fireCd = Math.max(0, h.fireCd - hd);
  h.invuln = Math.max(0, h.invuln - hd);
  if (!level.noMissiles) {
    updateLock(hd);
    if (keys.fire && h.fireCd === 0) fireMissile();
  }
  updateEnemies(realDt);
  updateMissiles(realDt);
}

// Lock-on: the enemy closest to the line of the nose (inside the cone, in range, in view) becomes the target.
// Keep it there for LOCK_TIME seconds and the lock is made. A locked missile steers to its target.
function updateLock(dt) {
  const h = heli, nose = h.a; // the nose points along the tilt angle
  let best = null, bestScore = Infinity;
  for (const e of enemies) {
    if (!e.alive) continue;
    const [ex, ey] = enemyPos(e);
    const dx = ex - h.x, dy = ey - h.y, d = Math.hypot(dx, dy);
    if (d > LOCK_RANGE || d < 30) continue;
    const diff = Math.abs(angDiff(Math.atan2(dy, dx), nose));
    if (diff > LOCK_CONE) continue;
    if (!lineClear(h.x, h.y, ex, ey)) continue;
    const score = diff + d * 0.0005;
    if (score < bestScore) { best = e; bestScore = score; }
  }
  if (best && best === lock.target) {
    const was = lock.time >= LOCK_TIME;
    lock.time += dt;
    if (!was && lock.time >= LOCK_TIME) playSound("lock", h.x);
  } else { lock.target = best; lock.time = 0; }
}

function fireMissile() {
  const [x, y] = toWorld(26, 0);
  const locked = lock.target && lock.target.alive && lock.time >= LOCK_TIME;
  missiles.push({ owner: "player", x, y, ang: heli.a, speed: MISSILE_SPEED, target: locked ? lock.target : null, life: MISSILE_LIFE, smoke: 0, k: tk.heli });
  heli.fireCd = MISSILE_COOLDOWN;
  playSound("launch", x);
}

function updateEnemies(realDt) {
  const h = heli;
  for (const e of enemies) {
    if (!e.alive) continue;
    const dt = realDt * (e.type === "chopper" ? tk.chopper : tk.world);   // each enemy runs at its own speed
    if (e.type === "chopper") {
      e.phase += CHOPPER_PATROL_SPEED * dt;
      if (level.chase && !h.dead && (e.hunting || Math.hypot(h.x - e.x, h.y - e.y) < CHASE_AGGRO)) {
        e.hunting = true;                                 // hunting: fly to a spot at its own distance from you, keep clear of the others
        let tx = h.x + Math.cos(e.slot) * e.dist, ty = h.y + Math.sin(e.slot) * e.dist * 0.6;
        let ax = tx - e.x, ay = ty - e.y;
        const away = Math.hypot(ax, ay) || 1;
        let wx = ax / away, wy = ay / away;
        for (const o of enemies) {
          if (o === e || !o.alive || o.type !== "chopper") continue;
          const sx = e.x - o.x, sy = e.y - o.y, sd = Math.hypot(sx, sy);
          if (sd > 0 && sd < CHASE_SEPARATION) { wx += sx / sd * 1.5; wy += sy / sd * 1.5; }
        }
        const wl = Math.hypot(wx, wy) || 1, want = Math.min(1, away / 60);   // slow down on arrival
        e.vx += (wx / wl * CHASE_SPEED * want - e.vx) * Math.min(1, CHASE_ACCEL * dt);
        e.vy += (wy / wl * CHASE_SPEED * want - e.vy) * Math.min(1, CHASE_ACCEL * dt);
        e.x = clamp(e.x + e.vx * dt, 20, level.width - 20);
        e.y = clamp(e.y + e.vy * dt, ceilingY(e.x) + 40, groundY(e.x) - 40);
        e.face = h.x >= e.x ? 1 : -1;
      } else if (e.vertical) {                            // patrols up and down at x, and turns to face you
        e.x = e.cx;
        e.y = e.baseY + e.range * Math.sin(e.phase);
        e.face = h.x >= e.x ? 1 : -1;
      } else {
        e.x = e.cx + e.range * Math.sin(e.phase);
        e.y = e.baseY + 6 * Math.sin(e.phase * 3);
        e.face = Math.cos(e.phase) >= 0 ? 1 : -1;
      }
      e.rotor += dt * 30;
    }
    const [ex, ey] = enemyPos(e);
    const dx = h.x - ex, dy = h.y - ey, d = Math.hypot(dx, dy);
    const range = e.type === "gunner" ? GUNNER_RANGE : CHOPPER_RANGE;
    if (e.type === "gunner") {
      e.aim = Math.atan2(dy, dx);
      if (d < range) e.face = dx >= 0 ? 1 : -1;
    }
    e.cd -= dt;
    if (e.cd > 0) continue;
    if (!h.dead && d < range && lineClear(ex, ey, h.x, h.y)) {
      const spread = e.type === "gunner" ? GUNNER_SPREAD : CHOPPER_SPREAD;
      const speed = e.type === "gunner" ? GUNNER_MISSILE_SPEED : CHOPPER_MISSILE_SPEED;
      const interval = e.type === "gunner" ? GUNNER_INTERVAL : CHOPPER_INTERVAL;
      const ang = Math.atan2(dy, dx) + (rand() - 0.5) * 2 * spread;
      missiles.push({ owner: "enemy", x: ex, y: ey, ang, speed, target: null, life: MISSILE_LIFE, smoke: 0, k: e.type === "chopper" ? tk.chopper : tk.world });
      playSound("enemyLaunch", ex);
      e.cd = interval * (0.8 + 0.4 * rand());
    } else {
      e.cd = 0; // ready, waiting for a clear shot
    }
  }
}

// One puff of smoke behind something flying along direction 'ang'. Everything random here is only for looks (it uses Math.random, not the
// seeded generator, so it never changes how a fight plays out).
function spawnSmoke(x, y, ang, back) {
  const wobble = () => Math.random() + Math.random() - 1;   // random from -1 to 1, mostly near 0 (like a spray)
  const sizeK = 1 + SMOKE_VARIATION * wobble();
  const lifeK = 1 + SMOKE_VARIATION * 0.7 * wobble();
  const alphaK = 1 + SMOKE_VARIATION * 0.6 * wobble();
  const behind = MISSILE_SIZE * 0.5 + back;
  const life = SMOKE_LIFE * lifeK;
  particles.push({
    x: x - Math.cos(ang) * behind + wobble() * SMOKE_SCATTER,
    y: y - Math.sin(ang) * behind + wobble() * SMOKE_SCATTER,
    vx: wobble() * SMOKE_DIFFUSE, vy: -8 + wobble() * SMOKE_DIFFUSE, g: 0, drag: SMOKE_DRAG,
    life, max: life,
    size: SMOKE_SIZE_START * sizeK, size2: SMOKE_SIZE_END * sizeK,
    alpha: Math.min(1, SMOKE_ALPHA * alphaK), color: SMOKE_COLOR,
  });
}

// Leaves a trail of smoke behind a missile. 'o.smoke' is its countdown to the next puff (start it at 0).
function trailSmoke(o, ang, speed, dt) {
  o.smoke -= dt;
  while (o.smoke <= 0) {
    // "back" is how far behind it this puff belongs, which keeps the spacing even whatever the frame rate
    spawnSmoke(o.x, o.y, ang, -o.smoke * speed);
    o.smoke += Math.max(0.005, SMOKE_INTERVAL);
  }
}

// Moves every missile (yours and the enemies'), leaves its smoke, and explodes it when it touches something:
// the ground, the edge of the world, the end of its life, or whatever it was fired at.
// Yours blow up on enemies. Theirs blow up on you (while you are not blinking after a hit) and on survivors.
function updateMissiles(realDt) {
  for (const m of missiles) {
    const dt = realDt * m.k;                      // each missile keeps the speed of whoever fired it
    if (m.target && m.target.alive) {
      const [tx, ty] = enemyPos(m.target);
      m.ang += clamp(angDiff(Math.atan2(ty - m.y, tx - m.x), m.ang), -MISSILE_TURN * dt, MISSILE_TURN * dt);
    }
    m.x += Math.cos(m.ang) * m.speed * dt;
    m.y += Math.sin(m.ang) * m.speed * dt;
    m.life -= dt;
    trailSmoke(m, m.ang, m.speed, dt);
    let boom = m.life <= 0 || m.y >= groundY(m.x) || m.y <= ceilingY(m.x) || inLedge(m.x, m.y) || m.x < 0 || m.x > level.width;
    if (!boom && m.owner === "player") {
      boom = enemies.some(e => e.alive && Math.hypot(m.x - enemyPos(e)[0], m.y - enemyPos(e)[1]) < e.radius + 6);
    } else if (!boom) {
      boom = (!heli.dead && heli.invuln <= 0 && heliWithin(m.x, m.y, 9))
          || survivors.some(s => (s.mode === "wait" || s.mode === "climb") && Math.hypot(m.x - s.x, m.y - (s.y - 12)) < 9);
    }
    if (boom) { explode(m.x, m.y, m.owner); m.dead = true; }
  }
  missiles = missiles.filter(m => !m.dead);
}

// True if (x, y) is within 'reach' of the helicopter's body: its middle (which counts as 9 px wide on top of reach)
// or any of its outline points (tail, rotor tips, skids...).
function heliWithin(x, y, reach) {
  if (Math.hypot(x - heli.x, y - heli.y) < reach + 9) return true;
  return SKIDS.concat(HULL).some(([px, py]) => {
    const [wx, wy] = toWorld(px, py);
    return Math.hypot(x - wx, y - wy) < reach;
  });
}

// Six chunks that fly out of an explosion in different directions, each leaving a trail in its own colour.
// Next to the ground they all go upward in a fan (the ones aimed at the rock would be hidden anyway); in open air
// they are spread all the way round. Only for looks (Math.random).
function spawnDebris(x, y) {
  const nearGround = groundY(x) - y < 30;
  const base = Math.random() * Math.PI * 2;
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const slot = (i + 0.5) / DEBRIS_COUNT + (Math.random() - 0.5) * 0.5 / DEBRIS_COUNT;   // this chunk's share of the circle
    const ang = nearGround ? -Math.PI / 2 + (slot - 0.5) * DEBRIS_FAN : base + slot * Math.PI * 2;   // -PI/2 is straight up
    const sp = DEBRIS_SPEED * (0.7 + Math.random() * 0.6), life = 0.9 + Math.random() * 0.4;
    particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 260, drag: 0.3, life, max: life,
                     size: DEBRIS_SIZE, alpha: 1, hold: 0.7, color: DEBRIS_COLORS[i % DEBRIS_COLORS.length], trail: true });
  }
}

// The look of a blast. First a hot core flash, then squares in four colours:
// yellow, orange and red fly out fast, shrink and fade; gray smoke is slower, grows, and hangs around longest.
// Only for looks (Math.random), it never affects how a fight plays out.
function spawnExplosion(x, y) {
  shake = 1;   // a new explosion restarts the shake; several at once do not add up
  // A missile detonates a few pixels inside the ground. Show the blast from just above the surface instead,
  // so the core flash is not half-buried. (Only the look moves; the damage still uses the real position.)
  y = Math.max(Math.min(y, groundY(x) - 3), ceilingY(x) + 3);   // (and just below the ceiling, if it hit that)
  const rnd = (a, b) => a + Math.random() * (b - a);
  // share = fraction of all squares; speed = fraction of EXPLOSION_SPEED; end = final size as a multiple of the start size.
  // Listed from the back to the front: later squares are drawn on top, so gray smoke sits behind the fire.
  const kinds = [
    { color: EXPLOSION_GRAY,   share: 0.20, speed: [0.1, 0.5],   life: [0.9, 1.5],   end: 1.8,  alpha: 0.95, drag: 1.2, g: -25 },
    { color: EXPLOSION_RED,    share: 0.25, speed: [0.15, 0.7],  life: [0.45, 0.9],  end: 0.4,  alpha: 1,    drag: 2.2, g: -30 },
    { color: EXPLOSION_ORANGE, share: 0.30, speed: [0.25, 0.85], life: [0.35, 0.75], end: 0.35, alpha: 1,    drag: 2.2, g: -40 },
    { color: EXPLOSION_YELLOW, share: 0.25, speed: [0.35, 1.0],  life: [0.25, 0.55], end: 0.35, alpha: 1,    drag: 2.2, g: -40 },
  ];
  for (const k of kinds) {
    const n = Math.round(EXPLOSION_PIXELS * k.share);
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, sp = EXPLOSION_SPEED * rnd(k.speed[0], k.speed[1]);
      const size = rnd(EXPLOSION_SIZE_MIN, EXPLOSION_SIZE_MAX), life = rnd(k.life[0], k.life[1]);
      particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: k.g, drag: k.drag, life, max: life,
                       size, size2: size * k.end, alpha: k.alpha, hold: EXPLOSION_HOLD, color: k.color });
    }
  }
  // core flash, on top of everything: three big squares that swell and vanish almost at once
  for (let i = 0; i < 3; i++) {
    particles.push({ x: x + rnd(-3, 3), y: y + rnd(-3, 3), vx: 0, vy: 0, g: 0, life: 0.22, max: 0.22,
                     size: EXPLOSION_SIZE_MAX * 1.2, size2: EXPLOSION_SIZE_MAX * 2.6, alpha: 1, hold: EXPLOSION_HOLD,
                     color: i === 0 ? EXPLOSION_YELLOW : EXPLOSION_ORANGE });
  }
  spawnDebris(x, y);
}

// THE explosion: every missile, whoever fired it and whatever it hit (ground, air, enemy, you), ends here, and so does
// your helicopter crashing (see crash). Same look, same sound, same radius (MISSILE_BLAST).
// It kills any person standing inside it. A blast from your missile also hurts enemies; one from an enemy missile hurts you.
function explode(x, y, owner) {
  const hurtsHeli = owner === "enemy" && !heli.dead && heli.invuln <= 0 && heliWithin(x, y, MISSILE_BLAST);
  const wrecked = hurtsHeli && hitHeli();      // a fatal hit already made the crash explosion, so do not make two
  if (!wrecked) {
    spawnExplosion(x, y);
    playSound("explosion", x);
  }
  if (owner === "player") {
    for (const e of enemies) {
      if (!e.alive) continue;
      const [ex, ey] = enemyPos(e);
      if (Math.hypot(x - ex, y - ey) < MISSILE_BLAST + e.radius) damageEnemy(e);
    }
  }
  for (const s of survivors) {
    if ((s.mode === "wait" || s.mode === "climb") && Math.hypot(x - s.x, y - (s.y - 12)) < MISSILE_BLAST) killSurvivor(s);
  }
}

// One hit on an enemy. The explosion that did it is already on screen.
function damageEnemy(e) {
  e.hp -= 1;
  if (e.hp <= 0) {
    e.alive = false;
    if (e.type === "gunner") spawnDeathSquares(...enemyPos(e));
  }
}

// The dash of red in an explosion that killed a person, starting at (x, y), the middle of their body.
// Call it after spawnExplosion so it is drawn on top. The squares fly up and out, then fall. Only for looks (Math.random).
function spawnDeathSquares(x, y) {
  for (let i = 0; i < DEATH_PIXELS; i++) {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = DEATH_SPEED * (0.3 + Math.random() * 0.7);
    const size = DEATH_SIZE_MIN + Math.random() * (DEATH_SIZE_MAX - DEATH_SIZE_MIN), life = 0.9 + Math.random() * 0.6;
    particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 300, drag: 0.8, life, max: life,
                     size, size2: size * 0.5, alpha: 1, hold: EXPLOSION_HOLD, color: DEATH_RED });
  }
}

function killSurvivor(s) {
  spawnDeathSquares(s.x, s.y - 12);   // before s.y changes: someone on the rope dies up there, not on the ground
  s.mode = "dead";
  s.y = groundY(s.x);
}

// One hit on you: lose a point of armor and blink (no more hits while blinking). Returns true if that destroyed you.
function hitHeli() {
  heli.hp -= 1;
  heli.invuln = HIT_INVULN;
  if (heli.hp > 0) return false;
  crash();
  return true;
}

function updateParticles(dt) {
  const trail = [];   // new bits of trail this step: little squares left where a chunk of debris just was
  for (const p of particles) {
    p.vy += (p.g === undefined ? 300 : p.g) * dt;
    if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; } // air drag slows the drift
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.trail) {
      // one bit of trail every DEBRIS_TRAIL_GAP px of travel, placed back along the path
      const speed = Math.hypot(p.vx, p.vy) || 1;
      p.trailDist = (p.trailDist || 0) + speed * dt;
      while (p.trailDist >= DEBRIS_TRAIL_GAP) {
        p.trailDist -= DEBRIS_TRAIL_GAP;
        const back = p.trailDist / speed;
        trail.push({ x: p.x - p.vx * back, y: p.y - p.vy * back, vx: 0, vy: 0, g: 0, life: DEBRIS_TRAIL_LIFE, max: DEBRIS_TRAIL_LIFE,
                     size: p.size, size2: 0, alpha: 1, hold: 0.5, color: p.color });
      }
    }
  }
  // the trail goes first in the list so it is drawn underneath the chunk that made it
  particles = trail.concat(particles.filter(p => p.life > 0));
}

function updateStreaks(dt) {
  const wind = level.wind || 0;
  for (let i = 0; i < streaks.length; i++) {
    const st = streaks[i];
    st.x -= wind * st.spd * 2.5 * dt;
    if (st.x + st.len < 0) streaks[i] = newStreak(false);
  }
}

function updateCamera(dt) {
  const [wx, wy] = cameraTarget();
  camX += (wx - camX) * Math.min(1, 4 * dt);
  camY += (wy - camY) * Math.min(1, 4 * dt);
  shake = Math.max(0, shake - dt / SHAKE_TIME);
}

// Where the shaken camera is right now. Only for drawing: camX and camY themselves never shake.
// Two fast waves per direction look like a rattle; shake * shake makes it start hard and settle softly.
function shakenCamera() {
  const amount = SHAKE_SIZE * shake * shake, t = shake * SHAKE_TIME;   // t: seconds of shaking left
  const x = camX + amount * (0.6 * Math.sin(t * 95) + 0.4 * Math.sin(t * 61 + 1));
  const y = camY + amount * (0.6 * Math.sin(t * 83 + 2) + 0.4 * Math.sin(t * 53));
  return [clamp(x, 0, level.width - VIEW_W / effZoom()), y];   // never look past the ends of the level
}

// ---------------------------------------------------------------- 7. DRAWING
// Background hills made from two waves. "par" is the parallax: smaller = further away = moves slower.
function drawHills(par, base, amp, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  for (let sx = 0; sx <= VIEW_W; sx += 16) {
    const wx = sx + camX * par;
    const y = base + amp * Math.sin(wx * 0.004) + amp * 0.6 * Math.sin(wx * 0.011 + 1.3);
    ctx.lineTo(sx, y);
  }
  ctx.lineTo(VIEW_W, VIEW_H);
  ctx.closePath();
  ctx.fill();
}

function drawPerson(s, t) {
  const x = s.x, y = s.y;
  ctx.strokeStyle = "#8be28b";
  ctx.fillStyle = "#8be28b";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y - 21, 4, 0, Math.PI * 2); ctx.fill();               // head
  ctx.beginPath(); ctx.moveTo(x, y - 17); ctx.lineTo(x, y - 7); ctx.stroke();        // body
  ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x - 4, y); ctx.moveTo(x, y - 7); ctx.lineTo(x + 4, y); ctx.stroke(); // legs
  const wave = s.mode === "wait" ? Math.sin(t * 8 + s.x) * 3 : 0;                    // arms wave while waiting
  ctx.beginPath(); ctx.moveTo(x, y - 15); ctx.lineTo(x - 6, y - 23 + wave); ctx.moveTo(x, y - 15); ctx.lineTo(x + 6, y - 23 - wave); ctx.stroke();
}

// Fills a closed shape from a list of [x, y] points (straight edges only).
function poly(points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

// The helicopter's shape, drawn around (0, 0) with the nose pointing right. Used for you and for enemy choppers.
function chopperShape(rotor, color) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  // tail boom and tail fin
  poly([[-12, -8], [-46, -7], [-46, -1], [-12, 0]]);
  poly([[-46, -3], [-50, -15], [-39, -6]]);
  // body: a chunky six-sided shape, nose to the right
  poly([[-20, -2], [-10, -13], [12, -13], [26, 0], [14, 12], [-12, 12]]);
  // mast
  ctx.fillRect(-2, -19, 4, 7);
  // skids and struts
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-20, 16); ctx.lineTo(20, 16);
  ctx.moveTo(-10, 11); ctx.lineTo(-12, 16);
  ctx.moveTo(10, 11); ctx.lineTo(12, 16);
  ctx.stroke();
  // tail rotor: seen face-on like a fan, four square-ended blades turning around a hub
  ctx.save();
  ctx.translate(-46, -11);
  ctx.rotate(rotor * 1.2);
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(0, -1.5, TAIL_ROTOR_SIZE, 3);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fillRect(-2.5, -2.5, 5, 5);
  ctx.restore();
  // main rotor, same trick
  const rl = 40 * Math.abs(Math.cos(rotor));
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-rl, -19); ctx.lineTo(rl, -19); ctx.stroke();
}

function drawHeli() {
  const h = heli;
  if (h.invuln > 0 && Math.floor(h.invuln * 14) % 2 === 0) return; // blink after a hit
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(h.a);
  chopperShape(h.rotor, CHOPPER_COLOR);
  ctx.restore();
}

function drawEnemy(e) {
  if (e.type === "chopper") {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.face, 1);
    chopperShape(e.rotor, CHOPPER_COLOR);
    ctx.restore();
    return;
  }
  // gunner: a square head, a tapered body and a gun that points at the helicopter
  const x = e.x, y = e.y;
  ctx.fillStyle = ENEMY_COLOR;
  ctx.strokeStyle = ENEMY_COLOR;
  poly([[x - 5, y], [x + 5, y], [x + 4, y - 14], [x - 4, y - 14]]);
  ctx.fillRect(x - 4, y - 23, 8, 8);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y - 12);
  ctx.lineTo(x + Math.cos(e.aim) * 16, y - 12 + Math.sin(e.aim) * 16);
  ctx.stroke();
}

function drawFallen(s) {
  ctx.strokeStyle = "#6b7a6b";
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.x - 7, s.y - 2); ctx.lineTo(s.x + 7, s.y - 2); ctx.stroke();
}

function drawMissiles() {
  ctx.fillStyle = MISSILE_COLOR;
  for (const m of missiles) ctx.fillRect(m.x - MISSILE_SIZE / 2, m.y - MISSILE_SIZE / 2, MISSILE_SIZE, MISSILE_SIZE);
}

// Lock-on brackets: four square corners that close in on the target. White while locking, red when locked.
function drawLock() {
  const e = lock.target;
  if (!e || !e.alive || heli.dead) return;
  const p = clamp(lock.time / LOCK_TIME, 0, 1);
  const [ex, ey] = enemyPos(e);
  const R = e.radius + 8 + (1 - p) * 14, c = 7;
  ctx.strokeStyle = p >= 1 ? "#ff3b30" : "#ffffff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const cx = ex + sx * R, cy = ey + sy * R;
    ctx.moveTo(cx - sx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - sy * c);
  }
  ctx.stroke();
}

function draw() {
  if (state === "menu") return;      // the menu is HTML, the canvas is hidden behind it
  ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
  const t = levelTime;

  // sky and sun
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (level.night) { sky.addColorStop(0, "#04060d"); sky.addColorStop(1, "#1a2547"); }
  else { sky.addColorStop(0, "#27365e"); sky.addColorStop(0.6, "#c4656b"); sky.addColorStop(1, "#f2a65a"); }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (level.night) {
    ctx.fillStyle = "#cfd8f5";                       // a few fixed stars (square, like everything else)
    for (let i = 0; i < 40; i++) {
      const sx = (i * 7919) % 997 / 997 * VIEW_W, sy = (i * 104729) % 991 / 991 * VIEW_H * 0.6;
      ctx.globalAlpha = rain.length ? 0.25 : 0.7; ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
    drawHills(0.2, 230, 40, "#10162b");
    drawHills(0.45, 280, 32, "#0b101f");
  } else {
    ctx.fillStyle = "#ffe08a";
    ctx.beginPath(); ctx.arc(600, 150, 34, 0, Math.PI * 2); ctx.fill();
    drawHills(0.2, 230, 40, "#6b4a6e");
    drawHills(0.45, 280, 32, "#47355a");
  }

  // Everything below is drawn in world coordinates, scaled by the zoom
  ctx.save();
  ctx.scale(effZoom(), effZoom());
  const [viewX, viewY] = shakenCamera();
  ctx.translate(-viewX, -viewY);

  // terrain: solid black, straight edges only (and the ceiling, if the level has one)
  ctx.fillStyle = "#000";
  ctx.beginPath();
  traceTerrain();
  if (level.ceiling) traceCeiling();
  ctx.fill();

  // pads: a stripe whose top edge is the ground line; the start pad also has an H
  for (const [name, color] of [["start", PAD_START_COLOR], ["finish", PAD_FINISH_COLOR]]) {
    const [x1, x2] = level[name], y = groundY(x1);
    ctx.fillStyle = color;
    ctx.fillRect(x1, y - 4, x2 - x1, PAD_THICKNESS);
    if (name === "start") {
      ctx.strokeStyle = color; ctx.lineWidth = 3;
      const cx = (x1 + x2) / 2;
      ctx.beginPath(); ctx.moveTo(cx - 8, y - 22); ctx.lineTo(cx - 8, y - 8); ctx.moveTo(cx + 8, y - 22); ctx.lineTo(cx + 8, y - 8);
      ctx.moveTo(cx - 8, y - 15); ctx.lineTo(cx + 8, y - 15); ctx.stroke();
    }
  }

  ctx.fillStyle = "#000";                           // floating ledges
  for (const l of level.ledges || []) ctx.fillRect(l.x1, l.y, l.x2 - l.x1, LEDGE_THICK);

  for (const e of enemies) if (e.alive) drawEnemy(e);

  // people waiting on the ground and climbers on the rope
  for (const s of survivors) {
    if (s.mode === "dead") drawFallen(s);
    else if (s.mode !== "aboard") drawPerson(s, t);
  }

  // rope
  if (!heli.dead && heli.rope > 1) {
    const tip = ropeTip();
    ctx.strokeStyle = "#e8e0c8"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.topY); ctx.lineTo(tip.x, tip.y); ctx.stroke();
  }

  if (!heli.dead) drawHeli();
  drawMissiles();
  drawLock();

  // Particles (explosions, smoke, sparks) only show in open air. We clip to "everything except the terrain":
  // a huge rectangle with the terrain outline cut out of it (the "evenodd" rule makes the overlap a hole).
  ctx.save();
  ctx.beginPath();
  ctx.rect(-1e5, -1e5, 2e5, 2e5);
  traceTerrain();
  if (level.ceiling) traceCeiling();
  for (const l of level.ledges || []) ctx.rect(l.x1, l.y, l.x2 - l.x1, LEDGE_THICK);
  ctx.clip("evenodd");
  if (level.night) drawLights();
  // Particles are squares. "left" goes from 1 (new) to 0 (gone). Some particles grow (size -> size2).
  for (const p of particles) {
    const left = clamp(p.life / p.max, 0, 1);
    const size = p.size2 === undefined ? p.size : p.size + (p.size2 - p.size) * (1 - left);
    const fade = p.hold ? clamp(left / (1 - p.hold), 0, 1) : left;   // "hold": stays fully solid for that share of its life
    ctx.globalAlpha = (p.alpha === undefined ? 1 : p.alpha) * fade;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
  }
  ctx.globalAlpha = 1;
  ctx.restore(); // ends the clip

  drawWater(viewX);   // last, so the water is in front of everything in the world (land, pads, people, helicopter, explosions)

  ctx.restore();

  drawRain();
  drawWindStreaks();
  drawHud();
}

// Adds the outline of the ground (everything below the terrain line) to the current path.
// Used to fill the terrain, and to cut it out of the area where particles may be drawn.
// The water: solid blue from WATER_Y down, with a zigzag wave (a light line) along its top. Land is drawn over it.
function drawWater(viewX) {
  const first = Math.floor(viewX / WAVE_LENGTH) * WAVE_LENGTH - 2 * WAVE_LENGTH + ((levelTime * WAVE_SPEED) % WAVE_LENGTH);
  const last = viewX + VIEW_W / effZoom() + 2 * WAVE_LENGTH;
  const zigzag = () => {
    ctx.beginPath();
    for (let x = first, i = 0; x <= last; x += WAVE_LENGTH / 2, i++) {
      const y = WATER_Y + (i % 2) * WAVE_HEIGHT;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  };
  zigzag();                                                    // the body: the zigzag, then straight down and back
  ctx.lineTo(last, WORLD_H + 3000); ctx.lineTo(first, WORLD_H + 3000); ctx.closePath();
  ctx.fillStyle = WATER_COLOR; ctx.fill();
  zigzag();                                                    // the wave line on top
  ctx.strokeStyle = WAVE_COLOR; ctx.lineWidth = WAVE_THICK; ctx.lineJoin = "miter";
  ctx.stroke();
}

// Night: a soft glow round every live gunner and waiting survivor, and a searchlight on every helicopter.
// Drawn with 'lighter' (adds light), inside the open-air clip, so beams stop at the rock.
function drawLights() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const glow = (x, y, color) => {
    ctx.fillStyle = color;
    for (let k = 1; k <= 3; k++) {
      const r = GLOW_SIZE * k / 3;
      ctx.globalAlpha = 0.10;
      ctx.fillRect(x - r / 2, y - r / 2, r, r);
    }
  };
  for (const e of enemies) if (e.alive && e.type === "gunner") glow(e.x, e.y - 12, "#ff4a3a");
  for (const s of survivors) if (s.mode === "wait") glow(s.x, s.y - 12, "#8be28b");
  const beam = (x, y, ang) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, LIGHT_RADIUS);
    g.addColorStop(0, "rgba(" + LIGHT_COLOR + "," + LIGHT_STRENGTH + ")");
    g.addColorStop(1, "rgba(" + LIGHT_COLOR + ",0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, LIGHT_RADIUS, ang - LIGHT_ANGLE / 2, ang + LIGHT_ANGLE / 2);
    ctx.closePath();
    ctx.fill();
  };
  if (!heli.dead) {
    const h = heli, c = Math.cos(h.a), sn = Math.sin(h.a);
    beam(h.x + 22 * c - 6 * sn, h.y + 22 * sn + 6 * c, h.a + LIGHT_TILT);          // the lamp sits under the nose
  }
  for (const e of enemies) {
    if (e.alive && e.type === "chopper") beam(e.x + e.face * 22, e.y + 6, e.face > 0 ? LIGHT_TILT : Math.PI - LIGHT_TILT);
  }
  ctx.restore();
}

function drawRain() {
  if (!rain.length) return;
  ctx.strokeStyle = RAIN_COLOR; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.45;
  ctx.beginPath();
  for (const d of rain) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - RAIN_SLANT * RAIN_LENGTH, d.y - RAIN_LENGTH); }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// The ceiling's outline: along its lower edge, then straight up to far above the screen and back.
function traceCeiling() {
  const c = level.ceiling;
  ctx.moveTo(c[0][0], CEILING_TOP);
  for (const [x, y] of c) ctx.lineTo(x, y);
  ctx.lineTo(c[c.length - 1][0], CEILING_TOP);
  ctx.closePath();
}

function traceTerrain() {
  const tr = level.terrain;
  ctx.moveTo(tr[0][0], WORLD_H + 3000); // fill far below, so the camera never shows a gap
  for (const [x, y] of tr) ctx.lineTo(x, y);
  ctx.lineTo(tr[tr.length - 1][0], WORLD_H + 3000);
  ctx.closePath();
}

function drawWindStreaks() {
  const wind = level.wind || 0;
  if (wind <= 0) return;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = clamp(wind / 120, 0.12, 0.4);
  ctx.beginPath();
  for (const st of streaks) { ctx.moveTo(st.x, st.y); ctx.lineTo(st.x + st.len, st.y); }
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function text(str, x, y, size, color, align) {
  ctx.font = "bold " + size + "px system-ui, sans-serif";
  ctx.textAlign = align || "left";
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.fillText(str, x + 1.5, y + 1.5);
  ctx.fillStyle = color || "#fff";
  ctx.fillText(str, x, y);
}

function drawHud() {
  const SL = 14 + safe.l, SR = 14 + safe.r, ST = safe.t;   // margins that keep the writing clear of the notch
  text("Level " + (levelIndex + 1) + "/" + LEVELS.length + ": " + level.name, SL, 26 + ST, 16);
  if (survivors.length) text("Aboard " + aboardCount() + "/" + survivors.length + (lostCount() ? "   Lost " + lostCount() : ""), SL, 48 + ST, 16, "#8be28b");
  text("Armor", SL, 70 + ST, 16);
  for (let i = 0; i < HELI_HP; i++) {
    ctx.fillStyle = i < heli.hp ? "#fff" : "rgba(255,255,255,0.25)";
    ctx.fillRect(SL + 62 + i * 16, 58 + ST, 12, 12);
  }
  // Wind readout: a left-pointing arrow that gets longer with the wind
  const wind = level.wind || 0;
  if (wind > 0) {
    const L = clamp(wind * 0.8, 12, 80), x0 = VIEW_W - SR - L, y0 = 22 + ST;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    [[x0, y0], [x0 + 9, y0 - 6], [x0 + 9, y0 - 2], [x0 + L, y0 - 2], [x0 + L, y0 + 2], [x0 + 9, y0 + 2], [x0 + 9, y0 + 6]]
      .forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath(); ctx.fill();
    text("Wind " + wind, x0 - 8, y0 + 5, 14, "#fff", "right");
  } else {
    text("Wind calm", VIEW_W - SR, 27 + ST, 14, "#fff", "right");
  }

  // The small MENU button (tap it, or press Esc)
  const pill = menuPill();
  ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 1.5; ctx.strokeRect(pill.x, pill.y, pill.w, pill.h);
  text("MENU", pill.x + pill.w / 2, pill.y + 16, 12, "#fff", "center");

  // Tips for this level, fading out after the first 12 seconds
  const tips = HINTS[level.hint];
  if (tips && levelTime < 12 && state === "play") {
    ctx.globalAlpha = clamp(12 - levelTime, 0, 1);
    const hintY = VIEW_H - 62 - buttonStrip;   // above the buttons on a touch screen
    (TOUCH ? tips.touch : tips.desktop).forEach((line, i) => text(line, VIEW_W / 2, hintY + i * 22, 15, "#fff", "center"));
    ctx.globalAlpha = 1;
  }

  if (state === "crashed") {
    text("Crashed", VIEW_W / 2, VIEW_H / 2 - 10, 40, "#ff8a6b", "center");
    text(TOUCH ? "Tap to retry" : "Press R to retry", VIEW_W / 2, VIEW_H / 2 + 24, 18, "#fff", "center");
  } else if (state === "failed") {
    text("A survivor was lost", VIEW_W / 2, VIEW_H / 2 - 10, 40, "#ff8a6b", "center");
    text(TOUCH ? "Tap to retry" : "Press R to retry", VIEW_W / 2, VIEW_H / 2 + 24, 18, "#fff", "center");
  } else if (state === "won") {
    text("Level complete!", VIEW_W / 2, VIEW_H / 2 - 10, 40, "#ffe08a", "center");
    text(TOUCH ? "Tap for the next level" : "Press Enter for the next level", VIEW_W / 2, VIEW_H / 2 + 24, 18, "#fff", "center");
  } else if (state === "end") {
    text("All levels complete!", VIEW_W / 2, VIEW_H / 2 - 10, 40, "#ffe08a", "center");
    text(TOUCH ? "Tap for the menu" : "Press Enter for the menu", VIEW_W / 2, VIEW_H / 2 + 24, 18, "#fff", "center");
  }
}

// ---------------------------------------------------------------- 8. MAIN LOOP
// Physics runs in fixed 1/60 s steps no matter how fast the screen refreshes,
// so the game feels the same on a 60 Hz and a 144 Hz monitor.
let lastTime = performance.now();
let accumulator = 0;
function frame(now) {
  if (syncPause()) { lastTime = now; requestAnimationFrame(frame); return; }
  accumulator += Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  while (accumulator >= DT) { update(DT); accumulator -= DT; }
  draw();
  requestAnimationFrame(frame);
}

resizeCanvas();
// Open the game on any level for testing: add ?level=3 to the address (levels count from 1).
const startLevel = (() => { const m = /[?&]level=(\d+)/.exec(location.search); const n = m ? parseInt(m[1], 10) - 1 : 0; return n >= 0 && n < LEVELS.length ? n : 0; })();
if (/[?&]level=/.test(location.search)) loadLevel(startLevel); else showMenu();   // ?level=N skips the menu
requestAnimationFrame(frame);

// Test hook: lets an automated test step the game and read its state. Does nothing for players.
window.__kopter = {
  keys, update, draw, loadLevel, groundY, ropeTip, padAt, DT, seedRandom, soundLog, soundBuffers, toggleMute, rotorSpeed, rotorSoundParams, createRotorSound,
  view: () => ({ camX, camY, Z: effZoom(), VIEW_W, VIEW_H, buttonStrip }),
  get: () => ({ state, levelIndex, heli, survivors, level, aboard: aboardCount(), enemies, missiles, lock, particles }),
};
