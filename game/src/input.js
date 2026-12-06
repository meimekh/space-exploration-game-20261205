// Keyboard and pointer input for the Kestrel. Held keys steer and burn (read as a live direction
// each frame); one-shot presses (the scanner, launch and restart) are queued so a tap between two
// frames is never lost and never counted twice.

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);
const SCAN = new Set(['Space', 'KeyE']);
const CONFIRM = new Set(['Enter', 'KeyR']);

export function createInput(target) {
  let left = false;
  let right = false;
  let thrust = false;
  let boost = false;
  let scan = false;
  let confirm = false;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (THRUST.has(event.code)) thrust = true;
    else if (BOOST.has(event.code)) boost = true;
    else if (SCAN.has(event.code)) {
      if (!event.repeat) {
        scan = true;
        confirm = true;
      }
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) confirm = true;
    } else return;
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (THRUST.has(event.code)) thrust = false;
    else if (BOOST.has(event.code)) boost = false;
  });

  // A key released while the tab is hidden never sends a keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    thrust = false;
    boost = false;
  });
  target.addEventListener('pointerdown', () => {
    confirm = true;
  });

  return {
    /** The live flight controls this frame: turn -1/0/1, and whether the engines are lit. */
    controls() {
      return { turn: (right ? 1 : 0) - (left ? 1 : 0), thrust, boost, scan: false };
    },
    /** The scan presses since the last call, once each. */
    takeScan() {
      const taken = scan;
      scan = false;
      return taken;
    },
    /** The launch and restart presses since the last call, once each. */
    takeConfirm() {
      const taken = confirm;
      confirm = false;
      return taken;
    },
  };
}
