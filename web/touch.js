// On-screen touch controls for phones and tablets.
//
// Like the game pad (web/gamepad.js), the touch controls press the same KeyboardEvent codes the
// keyboard sends, through the shell's key handler, so the port's default controls, the map screen
// and the game's menus work unchanged and the player's own key bindings still apply.
//
// What shows depends on where the player is (the shell's mode()):
//   play   a floating stick on the left, action buttons on the right, Map / Menu / Tools
//   menu   the game's own menus (front end, pause): arrows, OK, Back
//   map    the map screen: zoom, centre on me, clear the waypoint, close (drag and pinch on the map itself)
//   hidden a DOM screen with its own buttons is open (Saves, Controls, chat)

import { onLangChange, registerDict, t } from './strings.js';

registerDict({
  en: {
    'ui.touch.fire': 'Fire', 'ui.touch.jump': 'Jump', 'ui.touch.car': 'Car', 'ui.touch.horn': 'Horn',
    'ui.touch.prevWeapon': 'Previous weapon', 'ui.touch.nextWeapon': 'Next weapon',
    'ui.touch.map': 'Map', 'ui.touch.menu': 'Menu', 'ui.touch.tools': 'Tools', 'ui.touch.board': 'Scores',
    'ui.touch.ok': 'OK', 'ui.touch.back': 'Back', 'ui.touch.up': 'Up', 'ui.touch.down': 'Down',
    'ui.touch.left': 'Left', 'ui.touch.right': 'Right',
    'ui.touch.zoomIn': 'Zoom in', 'ui.touch.zoomOut': 'Zoom out', 'ui.touch.me': 'Me',
    'ui.touch.clear': 'Clear waypoint', 'ui.touch.close': 'Close the map',
    'ui.touch.rotate': 'Turn your phone sideways to play',
  },
  es: {
    'ui.touch.fire': 'Fuego', 'ui.touch.jump': 'Salto', 'ui.touch.car': 'Coche', 'ui.touch.horn': 'Claxon',
    'ui.touch.prevWeapon': 'Arma anterior', 'ui.touch.nextWeapon': 'Arma siguiente',
    'ui.touch.map': 'Mapa', 'ui.touch.menu': 'Menú', 'ui.touch.tools': 'Herramientas', 'ui.touch.board': 'Marcador',
    'ui.touch.ok': 'OK', 'ui.touch.back': 'Atrás', 'ui.touch.up': 'Arriba', 'ui.touch.down': 'Abajo',
    'ui.touch.left': 'Izquierda', 'ui.touch.right': 'Derecha',
    'ui.touch.zoomIn': 'Acercar', 'ui.touch.zoomOut': 'Alejar', 'ui.touch.me': 'Yo',
    'ui.touch.clear': 'Quitar el punto de ruta', 'ui.touch.close': 'Cerrar el mapa',
    'ui.touch.rotate': 'Gira el móvil en horizontal para jugar',
  },
  fr: {
    'ui.touch.fire': 'Tir', 'ui.touch.jump': 'Saut', 'ui.touch.car': 'Voiture', 'ui.touch.horn': 'Klaxon',
    'ui.touch.prevWeapon': 'Arme précédente', 'ui.touch.nextWeapon': 'Arme suivante',
    'ui.touch.map': 'Carte', 'ui.touch.menu': 'Menu', 'ui.touch.tools': 'Outils', 'ui.touch.board': 'Scores',
    'ui.touch.ok': 'OK', 'ui.touch.back': 'Retour', 'ui.touch.up': 'Haut', 'ui.touch.down': 'Bas',
    'ui.touch.left': 'Gauche', 'ui.touch.right': 'Droite',
    'ui.touch.zoomIn': 'Zoom avant', 'ui.touch.zoomOut': 'Zoom arrière', 'ui.touch.me': 'Moi',
    'ui.touch.clear': 'Effacer le point de passage', 'ui.touch.close': 'Fermer la carte',
    'ui.touch.rotate': 'Tournez votre téléphone en mode paysage pour jouer',
  },
});

/**
 * True on a phone or tablet whose main input is a finger. ?touch=1 turns the touch controls on
 * and ?touch=0 off, for a visit (a laptop with a touch screen counts as a computer by default).
 */
export function isTouchDevice() {
  try {
    const forced = new URLSearchParams(location.search).get('touch');
    if (forced === '1') return true;
    if (forced === '0') return false;
    if (window.matchMedia) {
      if (matchMedia('(pointer: coarse)').matches) return true;
      if (matchMedia('(hover: hover) and (pointer: fine)').matches) return false;
    }
    return navigator.maxTouchPoints > 0;
  } catch {
    return false;
  }
}

const el = (tag, attrs = {}, ...children) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const c of children) if (c !== null && c !== undefined) e.append(c);
  return e;
};

const buzz = (ms) => {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* not supported */ }
};

// The default keys (web/shell.js PORT_CONTROLS); the shell's sender turns them into the player's own keys.
const PLAY_BUTTONS = [
  { key: 'KeyL', label: 'ui.touch.fire', cls: 't-fire' },
  { key: 'Space', label: 'ui.touch.jump', cls: 't-jump' },
  { key: 'Enter', label: 'ui.touch.car', cls: 't-car' },
  { key: 'KeyI', label: 'ui.touch.horn', cls: 't-horn' },
  { key: 'KeyJ', glyph: '◀', aria: 'ui.touch.prevWeapon', cls: 't-prev' },
  { key: 'KeyK', glyph: '▶', aria: 'ui.touch.nextWeapon', cls: 't-next' },
];

export class TouchControls {
  /**
   * @param {object} opts
   * @param {(code: string, down: boolean) => void} opts.send presses or releases a key
   * @param {() => 'play'|'menu'|'map'|'hidden'} opts.mode where the player is
   * @param {boolean} [opts.coop] shows the scoreboard button
   * @param {HTMLElement} [opts.tools] the toolbar, shown as a sheet from the Tools button
   */
  constructor({ send, mode, coop = false, tools = null }) {
    this.send = send;
    this.mode = mode;
    this.coop = coop;
    this.tools = tools;
    this.current = '';
    this.pressed = new Set();
    this.stickKeys = new Set();
    this.labels = [];
    this.root = el('div', { class: 't-ui', 'data-mode': 'hidden' });
    this.build();
    this.wireStick();
    onLangChange(() => this.relabel());
  }

  start() {
    document.body.classList.add('touch');
    document.body.append(this.root, this.rotateHint);
    // Keep the page from zooming, scrolling or pulling to refresh under the player's thumbs.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    this.root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => this.releaseAll());
    window.addEventListener('pagehide', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.releaseAll();
      else this.keepAwake();
    });
    this.keepAwake();
    this.refresh();
    setInterval(() => this.refresh(), 100);
  }

  /** Stops the screen dimming while someone plays. */
  async keepAwake() {
    try {
      if (navigator.wakeLock && !document.hidden) this.wake = await navigator.wakeLock.request('screen');
    } catch { /* not allowed (battery saver) or not supported */ }
  }

  refresh() {
    const mode = this.mode();
    if (mode === this.current) return;
    this.releaseAll(); // nothing stays pressed across a change of screen
    this.current = mode;
    this.root.dataset.mode = mode;
    this.placeTools();
  }

  releaseAll() {
    this.steer(0, 0);
    if (this.endStick) this.endStick();
    for (const b of [...this.pressed]) b.release();
  }

  // ---- layout ---------------------------------------------------------------

  /** A button; `def` is { key, label | glyph, aria, cls, repeat } or { action, ... } for a local action. */
  button(def) {
    const b = el('button', { type: 'button', class: `t-btn ${def.cls || ''}` });
    this.labels.push([b, def]);
    this.paint(b, def);
    const press = (e) => {
      e.preventDefault();
      if (b.isOn) return;
      b.isOn = true;
      b.classList.add('on');
      this.pressed.add(b);
      try { b.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      buzz(8);
      if (def.action) { def.action(b); return; }
      this.send(def.key, true);
      if (def.repeat) b.timer = setInterval(() => this.send(def.key, true), 110);
    };
    b.release = () => {
      if (!b.isOn) return;
      b.isOn = false;
      b.classList.remove('on');
      this.pressed.delete(b);
      clearInterval(b.timer);
      if (!def.action) this.send(def.key, false);
    };
    b.addEventListener('pointerdown', press);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, () => b.release());
    return b;
  }

  paint(b, def) {
    b.textContent = def.glyph || t(def.label);
    b.setAttribute('aria-label', t(def.aria || def.label));
  }

  relabel() {
    for (const [b, def] of this.labels) this.paint(b, def);
    this.rotateHint.textContent = t('ui.touch.rotate');
  }

  build() {
    const group = (modes, cls, ...kids) => el('div', { class: `t-grp ${modes.map((m) => `m-${m}`).join(' ')} ${cls}` }, ...kids);

    // play: the stick (a floating one, in the left half), then the buttons
    this.zone = el('div', { class: 't-zone m-play' });
    this.knob = el('div', { class: 't-knob' });
    this.stick = el('div', { class: 't-stick idle m-play', 'aria-hidden': 'true' }, this.knob);
    const cluster = group(['play'], 't-cluster', ...PLAY_BUTTONS.map((d) => this.button(d)));
    const toolsButton = this.button({
      glyph: '⚙', aria: 'ui.touch.tools', cls: 't-small',
      action: () => {
        if (!this.tools) return;
        const open = !this.tools.classList.contains('open');
        this.tools.classList.toggle('open', open);
        this.toolsButton.setAttribute('aria-expanded', String(open));
      },
    });
    this.toolsButton = toolsButton;
    // the Tools button is one element, so it lives in whichever side stack shows
    const sidePlay = group(['play'], 't-side',
      this.button({ key: 'KeyM', label: 'ui.touch.map', cls: 't-small' }),
      this.button({ key: 'Escape', glyph: '☰', aria: 'ui.touch.menu', cls: 't-small' }),
      this.coop ? this.button({ key: 'Tab', label: 'ui.touch.board', cls: 't-small' }) : null,
      toolsButton);
    // menu: arrows, OK, Back
    const dpad = group(['menu'], 't-dpad',
      this.button({ key: 'ArrowUp', glyph: '▲', aria: 'ui.touch.up', cls: 't-d-up' }),
      this.button({ key: 'ArrowLeft', glyph: '◀', aria: 'ui.touch.left', cls: 't-d-left' }),
      this.button({ key: 'ArrowRight', glyph: '▶', aria: 'ui.touch.right', cls: 't-d-right' }),
      this.button({ key: 'ArrowDown', glyph: '▼', aria: 'ui.touch.down', cls: 't-d-down' }));
    const menuActions = group(['menu'], 't-menu-actions',
      this.button({ key: 'Enter', label: 'ui.touch.ok', cls: 't-ok' }),
      this.button({ key: 'Escape', label: 'ui.touch.back', cls: 't-back' }));
    // The Tools button is one element: it sits in this stack in menus, and in the play stack otherwise.
    this.menuTools = group(['menu'], 't-side t-side-menu');
    // map: zoom on the left; me, clear and close on the right
    const mapLeft = group(['map'], 't-map-zoom',
      this.button({ key: 'Equal', glyph: '+', aria: 'ui.touch.zoomIn', cls: 't-small', repeat: true }),
      this.button({ key: 'Minus', glyph: '−', aria: 'ui.touch.zoomOut', cls: 't-small', repeat: true }));
    const mapRight = group(['map'], 't-map-actions',
      this.button({ key: 'Space', label: 'ui.touch.me', cls: 't-small' }),
      this.button({ key: 'Backspace', glyph: '⌫', aria: 'ui.touch.clear', cls: 't-small' }));
    const mapClose = group(['map'], 't-map-close',
      this.button({ key: 'KeyM', glyph: '✕', aria: 'ui.touch.close', cls: 't-small' }));

    this.root.append(this.zone, this.stick, cluster, sidePlay, dpad, menuActions, this.menuTools, mapLeft, mapRight, mapClose);
    this.rotateHint = el('div', { id: 'rotate-hint', role: 'status' }, t('ui.touch.rotate'));
    this.sidePlay = sidePlay;
  }

  /** The Tools button sits with the play buttons, or on its own in the game's menus. */
  placeTools() {
    const host = this.current === 'menu' ? this.menuTools : this.sidePlay;
    if (this.toolsButton.parentElement !== host) host.append(this.toolsButton);
  }

  // ---- the stick ----------------------------------------------------------------

  wireStick() {
    const zone = this.zone;
    let active = null;
    const radius = () => Math.max(36, this.stick.offsetWidth * 0.45);
    zone.addEventListener('pointerdown', (e) => {
      if (active) return;
      e.preventDefault();
      try { zone.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      active = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.stick.classList.remove('idle');
      this.stick.style.left = `${e.clientX}px`;
      this.stick.style.top = `${e.clientY}px`;
      buzz(5);
    });
    zone.addEventListener('pointermove', (e) => {
      if (!active || e.pointerId !== active.id) return;
      let dx = e.clientX - active.x;
      let dy = e.clientY - active.y;
      const r = radius();
      const d = Math.hypot(dx, dy);
      if (d > r) { dx = (dx / d) * r; dy = (dy / d) * r; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.steer(dx / r, dy / r);
    });
    const end = (e) => {
      if (!active || (e && e.pointerId !== undefined && e.pointerId !== active.id)) return;
      active = null;
      this.knob.style.transform = '';
      this.stick.style.left = '';
      this.stick.style.top = '';
      this.stick.classList.add('idle');
      this.steer(0, 0);
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(type, end);
    this.endStick = () => end(null);
  }

  /**
   * The stick as keys: forward / back and turn left / right, together for a diagonal (the game
   * turns a car or the player while it moves). The arrow keys go with them, so the same stick
   * also moves through a menu the game opens over play; they do nothing in the city.
   */
  steer(nx, ny) {
    const want = new Set();
    if (Math.hypot(nx, ny) > 0.3) {
      if (ny < -0.4) want.add('KeyW').add('ArrowUp');
      if (ny > 0.4) want.add('KeyS').add('ArrowDown');
      if (nx < -0.4) want.add('KeyA').add('ArrowLeft');
      if (nx > 0.4) want.add('KeyD').add('ArrowRight');
    }
    for (const code of this.stickKeys) if (!want.has(code)) this.send(code, false);
    for (const code of want) if (!this.stickKeys.has(code)) this.send(code, true);
    this.stickKeys = want;
  }
}
