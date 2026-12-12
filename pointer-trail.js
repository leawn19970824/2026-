const color = '#1677ff';
const strokeWidth = 4;
const trailFrames = 18;
const followDuration = 250;

function mountPointerTrail(cover) {
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'portfolio-pointer-trail';
  canvas.setAttribute('aria-hidden', 'true');

  const context = canvas.getContext('2d');
  if (!context) return;

  const trail = [];
  let target;
  let head;
  let frame = 0;
  let previousTime = 0;
  let enabled = false;
  let width = 0;
  let height = 0;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
    target = undefined;
    head = undefined;
    trail.length = 0;
    context.clearRect(0, 0, width, height);
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.strokeStyle = color;
    context.lineWidth = strokeWidth;
    reset();
  }

  function draw(now) {
    const elapsed = previousTime ? Math.min(now - previousTime, 34) : 16.67;
    previousTime = now;
    const blend = 1 - (1 - elapsed / followDuration) ** 2;
    head.x += (target.x - head.x) * blend;
    head.y += (target.y - head.y) * blend;
    trail.unshift({ ...head });
    if (trail.length > trailFrames) trail.pop();

    context.clearRect(0, 0, width, height);
    const tail = trail.at(-1);
    if (trail.length > 1) {
      context.beginPath();
      context.moveTo(head.x, head.y);
      for (let i = 1; i < trail.length - 1; i++) {
        const point = trail[i];
        const next = trail[i + 1];
        context.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
      }
      context.lineTo(tail.x, tail.y);
      context.stroke();
    }

    if (Math.hypot(target.x - head.x, target.y - head.y) < 0.08 &&
        Math.hypot(head.x - tail.x, head.y - tail.y) < 0.35) {
      context.clearRect(0, 0, width, height);
      trail.length = 0;
      frame = 0;
      previousTime = 0;
    } else {
      frame = requestAnimationFrame(draw);
    }
  }

  function overCover(x, y) {
    if (!cover) return false;
    const { left, top, right, bottom } = cover.getBoundingClientRect();
    return x >= left && x <= right && y >= top && y <= bottom;
  }

  function onMove({ clientX: x, clientY: y, pointerType }) {
    if (!enabled || document.hidden || pointerType === 'touch' || overCover(x, y)) {
      if (target) reset();
      return;
    }
    target = { x, y };
    head ??= { ...target };
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function onScroll() {
    if (target && overCover(target.x, target.y)) reset();
  }

  function sync() {
    enabled = finePointer.matches && !reducedMotion.matches;
    if (enabled && !canvas.isConnected) {
      document.body.append(canvas);
      resize();
    } else if (!enabled && canvas.isConnected) {
      reset();
      canvas.remove();
      canvas.width = canvas.height = 1;
    }
  }

  finePointer.addEventListener('change', sync);
  reducedMotion.addEventListener('change', sync);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    if (enabled) resize();
  }, { passive: true });
  document.addEventListener('mouseleave', reset);
  document.addEventListener('visibilitychange', reset);
  sync();
}

mountPointerTrail(document.querySelector('#home'));
