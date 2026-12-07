// SENJA FC — input. One job: keyboard + mouse state, edge-triggered actions
// (pressed once) and held keys. No game logic here.
export function makeInput() {
  return {
    keys: new Set(),
    pressed: new Set(), // keys pressed since last consume
    mouse: { x: 0, y: 0, clicked: false, down: false },
  };
}

export function attachInput(input, canvas) {
  const down = (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!input.keys.has(k)) input.pressed.add(k);
    input.keys.add(k);
  };
  const up = (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    input.keys.delete(k);
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => { input.keys.clear(); });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    input.mouse.down = true;
    input.mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => { input.mouse.down = false; });
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

export function held(input, ...keys) {
  return keys.some((k) => input.keys.has(k));
}

export function wasPressed(input, ...keys) {
  return keys.some((k) => input.pressed.has(k));
}

export function consumePressed(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
}
