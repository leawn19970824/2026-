const motion = matchMedia('(prefers-reduced-motion: reduce)');
const targets = document.querySelectorAll([
  '.about-name strong',
  '.about-name .about-roles',
  '.about-role-heading > *',
  '.about-role ol',
  '.about-role li',
  '.project-info h3',
  '.project-info p'
].join(', '));
const clamp = value => Math.min(1, Math.max(0, value));

const piecesByTarget = new Map();
const nearby = new Set();
let frame = 0;

function prepare(target) {
  if (target.matches('.about-roles, .about-role ol')) return [target];

  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode);
  const pieces = [];
  for (const node of textNodes) {
    const tokens = node.data.match(/\s+|[\p{Script=Latin}\d]+(?:[.’'-][\p{Script=Latin}\d]+)*|[^\s]/gu);
    if (!tokens?.some(token => token.trim())) continue;
    const fragment = document.createDocumentFragment();
    for (const token of tokens) {
      if (!token.trim()) {
        fragment.append(token);
        continue;
      }
      const piece = document.createElement('span');
      piece.textContent = token;
      fragment.append(piece);
      pieces.push(piece);
    }
    node.replaceWith(fragment);
  }
  return pieces;
}

function render() {
  frame = 0;
  if (motion.matches) return;

  const height = document.documentElement.clientHeight;
  const readings = [...nearby].map(target => ({
    target,
    rect: target.getBoundingClientRect()
  }));
  for (const { target, rect } of readings) {
    if (target.matches('.about-role ol')) {
      const opacity = clamp((rect.top - height * .07) / (height * .12));
      target.style.setProperty('--scroll-text-opacity', opacity.toFixed(3));
      continue;
    }
    const pieces = piecesByTarget.get(target);
    const enter = clamp((height * .91 - rect.top) / (height * .27));
    const exit = target.matches('.about-role li') ? 1 : clamp((rect.bottom - height * .035) / (height * .15));
    pieces.forEach((piece, index) => {
      const position = index / Math.max(1, pieces.length - 1);
      const fill = clamp((enter - position * .7) / .3);
      const fade = clamp((exit - (1 - position) * .55) / .45);
      piece.style.setProperty('--scroll-text-opacity', (Math.min(fill, fade) ** .65).toFixed(3));
    });
  }
}

function schedule() {
  if (!frame && !motion.matches) frame = requestAnimationFrame(render);
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) nearby.add(target);
      else nearby.delete(target);
    }
    schedule();
  }, { rootMargin: '20% 0px' });

  for (const target of targets) {
    const pieces = prepare(target);
    piecesByTarget.set(target, pieces);
    for (const piece of pieces) piece.classList.add('scroll-text-piece');
    observer.observe(target);
  }

  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', schedule);
  addEventListener('pageshow', schedule);
  motion.addEventListener('change', schedule);
}
