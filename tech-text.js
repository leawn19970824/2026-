// TechText's letter reveal, type intro and spring interactions, adapted to
// the existing PORT/FOLIO SVG letter paths.
const SVG = 'http://www.w3.org/2000/svg';
const letterContours = [[5, 4], [0, 1], [3, 2], [6], [9], [10], [11], [8, 7]];
const viewWidth = 524;
const viewHeight = 436;
const origin = [464, 488];
const introDuration = 2000;
const bounce = 0.55;
const speckCount = 22;
const springStrength = 320;

function random(index, salt) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function node(tag, attributes = {}) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

async function mountTechText(title) {
  const image = title.querySelector('img');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const response = await fetch(image.currentSrc || image.src);
  if (!response.ok) return;
  const source = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
  const contours = source.querySelector('path')?.getAttribute('d').match(/M[^M]+/g);
  if (contours?.length !== 12) return;

  const wordmark = node('svg', {
    class: 'tech-text', 'aria-hidden': 'true',
    viewBox: [...origin, viewWidth, viewHeight].join(' ')
  });
  const defs = node('defs');
  const gradients = source.querySelectorAll('#cover-ink, #cover-outline');
  if (gradients.length !== 2) return;
  defs.append(...Array.from(gradients, gradient => document.importNode(gradient, true)));

  if (!motion.matches) {
    const centerX = origin[0] + viewWidth / 2;
    const centerY = origin[1] + viewHeight / 2;
    const shine = node('linearGradient', {
      id: 'tech-title-shine', gradientUnits: 'userSpaceOnUse',
      x1: centerX - 70, y1: centerY - 40, x2: centerX + 70, y2: centerY + 40
    });
    for (const [offset, opacity] of [[0, 0], [.24, .12], [.43, .86], [.57, .86], [.76, .12], [1, 0]]) {
      shine.append(node('stop', { offset, 'stop-color': '#fff', 'stop-opacity': opacity }));
    }
    shine.append(node('animateTransform', {
      attributeName: 'gradientTransform', type: 'translate', values: '520 0;-520 0;520 0',
      dur: '4s', repeatCount: 'indefinite', calcMode: 'spline',
      keyTimes: '0;.5;1', keySplines: '.42 0 .58 1;.42 0 .58 1'
    }));
    defs.append(shine);
  }

  const fills = node('g', { class: 'tech-fills' });
  const outlines = node('g', { 'pointer-events': 'none' });
  const echoes = node('g', { 'pointer-events': 'none' });
  const selection = node('g', { class: 'tech-selection', 'pointer-events': 'none' });
  const frame = node('rect', {
    class: 'tech-frame', fill: 'none', stroke: '#d2ebff',
    'stroke-width': '1', 'vector-effect': 'non-scaling-stroke'
  });
  const label = node('text', { class: 'tech-label', fill: '#e6f2ff' });
  const corners = Array.from({ length: 4 }, () => node('rect', { class: 'tech-corner', width: 3, height: 3, fill: '#e6f2ff' }));
  const particles = Array.from({ length: speckCount }, () => node('rect', { class: 'tech-speck', fill: '#dbeaff' }));
  selection.append(frame, label, ...corners, ...particles);
  const letters = letterContours.map((parts, index) => {
    const id = 'tech-letter-' + index;
    defs.append(node('path', { id, d: parts.map(part => contours[part]).join(' '), 'fill-rule': 'evenodd' }));
    const fill = node('g', { 'data-letter': index });
    fill.append(node('use', {
      href: '#' + id, fill: 'url(#cover-ink)', stroke: 'url(#cover-outline)',
      'stroke-width': '1.4', 'stroke-linejoin': 'round'
    }));
    if (!motion.matches) {
      fill.append(node('use', {
        href: '#' + id, fill: 'url(#tech-title-shine)', class: 'tech-title-shine',
        'pointer-events': 'none'
      }));
    }
    const stroke = {
      href: '#' + id, fill: 'none', stroke: '#f2f5ff', 'stroke-width': '1.5', 'stroke-dasharray': '6 2',
      'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke'
    };
    const outline = node('use', { ...stroke, class: 'tech-outline' });
    const echo = node('use', { ...stroke, opacity: '0' });
    fills.append(fill);
    outlines.append(outline);
    echoes.append(echo);
    return { fill, outline, echo, motion: [] };
  });
  wordmark.append(defs, echoes, fills, outlines, selection);
  title.append(wordmark);

  let selected = -1;
  let introPlayed = false;
  let introducing = false;
  let introAnimations = [];
  let drag;

  function local(event) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(wordmark.getScreenCTM().inverse());
  }

  function select(index = -1) {
    if (index === selected) return;
    if (selected >= 0) {
      delete letters[selected].fill.dataset.selected;
      delete letters[selected].outline.dataset.selected;
    }
    selected = index;
    selection.classList.toggle('is-visible', index >= 0);
    if (index < 0) return;
    const letter = letters[index];
    letter.fill.dataset.selected = letter.outline.dataset.selected = '';
    const { x, y, width, height } = letter.fill.getBBox();
    const left = x - 4;
    const top = y - 4;
    const right = x + width + 4;
    const bottom = y + height + 4;
    frame.setAttribute('x', left);
    frame.setAttribute('y', top);
    frame.setAttribute('width', right - left);
    frame.setAttribute('height', bottom - top);
    label.setAttribute('x', left);
    label.setAttribute('y', top - 5);
    label.textContent = `${'PORTFLIO'[index]}  ${Math.round(width)} × ${Math.round(height)}`;
    corners.forEach((corner, i) => {
      corner.setAttribute('x', (i % 2 ? right : left) - 1.5);
      corner.setAttribute('y', (i < 2 ? top : bottom) - 1.5);
    });

    particles.forEach((particle, i) => {
      const along = random(i + 22 * index, 1);
      const distance = 4 + random(i + 22 * index, 2) * 14;
      const size = 0.8 + random(i, index + 3) * 2.6;
      const [px, py] = [
        [left + (right - left) * along, top - distance],
        [right + distance, top + (bottom - top) * along],
        [left + (right - left) * along, bottom + distance],
        [left - distance, top + (bottom - top) * along]
      ][i % 4];
      particle.setAttribute('x', px - size / 2);
      particle.setAttribute('y', py - size / 2);
      particle.setAttribute('width', size);
      particle.setAttribute('height', size);
      particle.style.animationDuration = `${0.65 + random(i, 4) * 1.25}s`;
      particle.style.animationDelay = `-${random(i, 5) * 1.9}s`;
    });
  }

  function framesFor(x, y, lift) {
    const natural = Math.sqrt(springStrength);
    const damping = 1 - bounce * 0.96;
    const frequency = natural * Math.sqrt(1 - damping * damping);
    return Array.from({ length: 27 }, (_, index) => {
      const time = index / 26 * 0.72;
      const decay = Math.exp(-damping * natural * time);
      const settle = decay * (Math.cos(frequency * time) + damping * natural / frequency * Math.sin(frequency * time));
      const kick = decay * Math.sin(frequency * time) * lift;
      const dx = index === 26 ? 0 : x * settle;
      const dy = index === 26 ? 0 : y * settle - kick;
      return { transform: `translate(${dx}px, ${dy}px)` };
    });
  }

  function spring(letter, x, y, lift = 0, delay = 0) {
    letter.motion.forEach(animation => animation.cancel());
    const options = { duration: 720, delay, fill: 'backwards', easing: 'linear' };
    const frames = framesFor(x, y, lift);
    letter.motion = [letter.fill, letter.outline].map(view => view.animate(frames, options));
    letter.motion.push(letter.echo.animate([
      { opacity: 0 }, { opacity: 0.55, offset: 0.21 }, { opacity: 0 }
    ], options));
  }

  wordmark.addEventListener('pointermove', event => {
    if (motion.matches || introducing) return;
    if (drag) {
      if (event.pointerId !== drag.id) return;
      const position = local(event);
      const limit = (value, max) => Math.max(-max, Math.min(max, value));
      drag.x = limit(position.x - drag.start.x, 40);
      drag.y = limit(position.y - drag.start.y, 31);
      const letter = letters[drag.index];
      [letter.fill, letter.outline].forEach(view => {
        view.style.transform = `translate(${drag.x}px, ${drag.y}px)`;
      });
      letter.echo.style.opacity = Math.min(.55, Math.hypot(drag.x, drag.y) / 35);
      return;
    }
    if (event.pointerType === 'touch') return;
    const target = event.target.closest('[data-letter]');
    select(target ? Number(target.dataset.letter) : -1);
  }, { passive: true });

  wordmark.addEventListener('pointerleave', () => select());

  wordmark.addEventListener('pointerdown', event => {
    const target = event.target.closest('[data-letter]');
    if (!target || drag || introducing || motion.matches || !event.isPrimary || event.button !== 0) return;
    const index = Number(target.dataset.letter);
    letters[index].motion.forEach(animation => animation.cancel());
    drag = { index, id: event.pointerId, start: local(event), x: 0, y: 0 };
    wordmark.setPointerCapture(event.pointerId);
    wordmark.dataset.dragging = 'true';
    select();
  });

  function release(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const { index, x, y } = drag;
    const letter = letters[index];
    [letter.fill, letter.outline].forEach(view => { view.style.transform = ''; });
    letter.echo.style.opacity = '';
    drag = undefined;
    delete wordmark.dataset.dragging;
    if (motion.matches) return;
    if (event.type === 'pointerup' && Math.hypot(x, y) < 4) {
      letters.forEach((item, i) => {
        const distance = Math.abs(i - index);
        if (distance > 3) return;
        const jump = 17 * .62 ** distance;
        spring(item, 0, 0, jump * 1.85, distance * 55);
      });
    } else {
      spring(letter, x, y);
    }
  }

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) wordmark.addEventListener(type, release);

  function syncMotion() {
    wordmark.style.display = motion.matches ? 'none' : '';
    if (motion.matches) {
      delete title.dataset.techText;
      if (drag) release({ pointerId: drag.id, type: 'pointercancel' });
      [introAnimations, ...letters.map(letter => letter.motion)].flat().forEach(animation => animation.cancel());
      select();
    } else {
      title.dataset.techText = 'active';
    }
  }

  syncMotion();
  motion.addEventListener('change', syncMotion);
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || introPlayed || motion.matches) return;
    introPlayed = introducing = true;
    observer.disconnect();
    introAnimations = letters.flatMap(({ fill, echo }, index) => {
      const options = { duration: 350, delay: 150 + index * (introDuration - 350) / (letters.length - 1), fill: 'backwards', easing: 'ease-out' };
      return [fill.animate([{ opacity: 0 }, { opacity: 0, offset: .28 }, { opacity: 1 }], options),
        echo.animate([{ opacity: 0 }, { opacity: .92, offset: .25 }, { opacity: 0 }], options)];
    });
    Promise.allSettled(introAnimations.map(animation => animation.finished)).then(() => { introducing = false; });
  });
  observer.observe(title);
}

const title = document.querySelector('#hero-title');
if (title) mountTechText(title).catch(() => { /* The SVG image remains available. */ });
