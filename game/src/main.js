// Boot and the one loop: build the world and its renderer, read input once a frame, advance the
// Kestrel in fixed 1/60 s steps (several in a slow frame, none in a fast one) while flying, and
// paint. The game moves between a title, play and a result screen.
//
// ?seed=N fixes the sector the game is laid out from. ?shot=cover|scan|log (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { STEP, STATUS, STORAGE_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(STORAGE_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__state = world.state;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = 'title';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  world.state.bestCores = best;

  // Screen readers hear the mission's changes: the launch, the scan result and the outcome.
  function announce(message) {
    statusEl.textContent = message;
  }

  function start() {
    world.reset();
    accumulator = 0;
    screen = 'play';
    world.state.bestCores = best;
    audio.resume();
    announce('Kestrel under way. Salvage three power cores, then reach the jump gate.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const confirm = input.takeConfirm();
    const scan = input.takeScan();
    if (confirm && (screen === 'title' || screen === 'over')) start();

    if (screen === 'play') {
      const controls = input.controls();
      controls.scan = scan;
      while (accumulator >= STEP) {
        world.step(STEP, controls);
        accumulator -= STEP;
        controls.scan = false;
        if (world.state.status !== STATUS.PLAY) break;
      }
      for (const sound of world.state.sounds) if (typeof audio[sound] === 'function') audio[sound]();
      world.state.sounds.length = 0;
      if (world.state.status === STATUS.WON || world.state.status === STATUS.LOST) {
        screen = 'over';
        if (world.state.cores > best) {
          best = world.state.cores;
          saveBest(best);
        }
        world.state.bestCores = best;
        announce(world.state.status === STATUS.WON ? 'Sector charted. Mission complete.' : 'Adrift, out of fuel. Mission over.');
      }
    } else {
      accumulator = 0;
      world.idle(1 / 60);
    }
    renderer.draw(world.state, screen);
  }

  announce('Kestrel Reach. Press Space to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
