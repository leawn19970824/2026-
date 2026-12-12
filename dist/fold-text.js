// The FoldText paper hinge and pointer falloff, adapted to the static portfolio.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const duration = 650;
const stagger = 45;
const radius = 140;
const crease = 0.55;
const enter = [
  { transform: 'rotateX(-92deg)', opacity: 0, filter: `brightness(${1 - crease})` },
  { transform: 'rotateX(0deg)', opacity: 1, filter: 'brightness(1)' }
];

function span(className, text) {
  const element = document.createElement('span');
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function prepare(element, index) {
  const textNode = [...element.childNodes].find(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
  if (!textNode) return [];
  const text = textNode.textContent.trim();
  const readable = span('fold-readable', text);
  const visual = span('fold-visual');
  visual.setAttribute('aria-hidden', 'true');
  const pieces = [];
  // Keep Latin words and closing Chinese punctuation together as the text wraps.
  const words = text.match(/\s+|[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*[，。！？、；：…）】》]*|[（【《]*[^\s][，。！？、；：…）】》]*/gu);
  for (const word of words ?? []) {
    if (!word.trim()) {
      visual.append(word);
      continue;
    }
    const token = span('fold-word');
    for (const char of word) {
      const segment = span('fold-segment');
      const hinge = span('fold-hinge');
      const panel = span('fold-panel', char);
      panel.dataset.foldText = char;
      hinge.append(panel);
      segment.append(hinge);
      token.append(segment);
      pieces.push({ segment, hinge, panel });
    }
    visual.append(token);
  }
  textNode.replaceWith(readable, visual);
  element.classList.add('has-fold-text');
  // Keep longer case descriptions readable with a shorter overall cascade.
  const step = Math.min(stagger, 450 / Math.max(1, pieces.length - 1));
  return pieces.map((piece, i) => ({ ...piece, delay: index * 60 + i * step }));
}

const scopes = new Map();
for (const link of document.querySelectorAll('.hero .cover-nav a')) {
  scopes.set(link, { pieces: prepare(link, 0), animations: [] });
}
const visible = new Set();
let pointer = null;
let frame = 0;

function reset(scope) {
  for (const piece of scope.pieces) {
    piece.hinge.style.removeProperty('--fold-tilt');
    piece.panel.style.removeProperty('--fold-shade');
  }
}

function aim() {
  frame = 0;
  const updates = [];
  for (const element of visible) {
    const scope = scopes.get(element);
    const box = element.getBoundingClientRect();
    const near = !element.closest('.fixed-nav') && pointer && pointer.x >= box.left - radius && pointer.x <= box.right + radius &&
      pointer.y >= box.top - radius && pointer.y <= box.bottom + radius;
    if (!near) {
      if (scope.hovered) updates.push([scope, []]);
      continue;
    }
    const amounts = scope.pieces.map(({ segment }) => {
      const rect = segment.getBoundingClientRect();
      const d = Math.min(1, Math.hypot(pointer.x - rect.left - rect.width / 2, pointer.y - rect.top - rect.height / 2) / radius);
      return 1 - d * d * (3 - 2 * d);
    });
    updates.push([scope, amounts]);
  }
  for (const [scope, amounts] of updates) {
    scope.hovered = amounts.length > 0;
    if (!scope.hovered) {
      reset(scope);
      continue;
    }
    scope.pieces.forEach(({ hinge, panel }, index) => {
      const amount = amounts[index];
      hinge.style.setProperty('--fold-tilt', (-amount * 45) + 'deg');
      panel.style.setProperty('--fold-shade', (amount * crease * 0.5).toFixed(3));
    });
  }
}

function scheduleAim() {
  if (!reducedMotion.matches && !frame && visible.size) frame = requestAnimationFrame(aim);
}

const observer = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    const scope = scopes.get(target);
    if (!isIntersecting) {
      visible.delete(target);
      scope.animations.forEach(animation => animation.cancel());
      scope.animations = [];
      scope.hovered = false;
      reset(scope);
      continue;
    }
    if (visible.has(target)) continue;
    visible.add(target);
    if (!reducedMotion.matches && !scope.played) {
      scope.played = true;
      scope.animations = scope.pieces.map(({ panel, delay }) => panel.animate(enter, {
        duration, delay, easing: 'cubic-bezier(.165,.84,.44,1)', fill: 'backwards'
      }));
    }
  }
  if (pointer) scheduleAim();
}, { rootMargin: '0px 0px -18% 0px' });

for (const element of scopes.keys()) observer.observe(element);
addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || reducedMotion.matches) return;
  pointer = { x: event.clientX, y: event.clientY };
  scheduleAim();
}, { passive: true });
addEventListener('scroll', () => { if (pointer) scheduleAim(); }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => {
  pointer = null;
  scheduleAim();
});
reducedMotion.addEventListener('change', () => {
  if (!reducedMotion.matches) return;
  cancelAnimationFrame(frame);
  frame = 0;
  pointer = null;
  for (const scope of scopes.values()) {
    scope.animations.forEach(animation => animation.cancel());
    scope.animations = [];
    scope.hovered = false;
    reset(scope);
  }
});
