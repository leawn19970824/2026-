// CurvedLoop by React Bits, adapted to the portfolio's SVG and browser events.
const speed = 2 * 60;
const maxFling = 4000;

function mountCurvedLoop(loop) {
  const svg = loop.querySelector('svg');
  const measure = svg.querySelector('.curved-loop-measure');
  const path = svg.querySelector('#about-loop-path');
  const textPath = svg.querySelector('textPath');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let repeatWidth = 0;
  let viewportWidth = 0;
  let offset = 0;
  let velocity = 0;
  let direction = -1;
  let frame = 0;
  let last = 0;
  let visible = false;
  let drag;

  function paint() {
    offset = ((offset % repeatWidth) + repeatWidth) % repeatWidth - repeatWidth;
    textPath.setAttribute('startOffset', offset);
  }

  function wake() {
    if (!frame && visible && repeatWidth > 0 && !drag && !motion.matches && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }

  function tick(now) {
    frame = 0;
    const elapsed = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    velocity += (direction * speed - velocity) * (1 - Math.exp(-elapsed * 3));
    offset += velocity * elapsed;
    paint();
    wake();
  }

  function syncText() {
    const renderedWidth = svg.getBoundingClientRect().width;
    if (renderedWidth <= 0) return;
    const resized = renderedWidth !== viewportWidth;
    if (resized) {
      viewportWidth = renderedWidth;
      svg.setAttribute('viewBox', `0 20 ${viewportWidth} 50`);
      path.setAttribute('d', `M-100,40 H${viewportWidth + 100}`);
    }
    const width = measure.getComputedTextLength();
    if (width <= 0 || (!resized && width === repeatWidth)) return;
    repeatWidth = width;
    textPath.textContent = measure.textContent.repeat(Math.ceil(path.getTotalLength() / width) + 2);
    paint();
    wake();
  }

  loop.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0 || !repeatWidth) return;
    pause();
    velocity = 0;
    drag = { id: event.pointerId, x: event.clientX, time: performance.now(), velocity: 0 };
    loop.dataset.dragging = '';
    loop.setPointerCapture(event.pointerId);
  });

  loop.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const now = performance.now();
    const scale = svg.viewBox.baseVal.width / svg.getBoundingClientRect().width;
    const delta = (event.clientX - drag.x) * scale;
    const elapsed = Math.max(now - drag.time, 1) / 1000;
    drag.velocity = (drag.velocity + delta / elapsed) / 2;
    drag.x = event.clientX;
    drag.time = now;
    offset += delta;
    paint();
  });

  function endDrag(event) {
    if (event.pointerId !== drag?.id) return;
    if (event.type === 'pointerup' && !motion.matches && performance.now() - drag.time <= 100) {
      velocity = Math.max(-maxFling, Math.min(maxFling, drag.velocity));
      if (Math.abs(velocity) > 60) direction = Math.sign(velocity);
    }
    drag = undefined;
    delete loop.dataset.dragging;
    wake();
  }

  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    loop.addEventListener(event, endDrag);
  }
  function syncMotion() {
    pause();
    wake();
  }

  motion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  }).observe(loop);
  syncText();
  new ResizeObserver(syncText).observe(svg);
  document.fonts?.ready.then(syncText);
}

const loop = document.querySelector('.curved-loop');
if (loop) mountCurvedLoop(loop);
