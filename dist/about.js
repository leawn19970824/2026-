const slot = document.querySelector('.cover-nav-slot');
const header = document.querySelector('.fixed-nav');
const dock = header.querySelector('.fixed-nav-inner');
const navigation = slot.querySelector('.cover-nav');

let pendingFrame = 0;
function syncNavigation() {
  pendingFrame = 0;
  const fixed = slot.getBoundingClientRect().top <= 0;
  if (fixed === !header.hidden) return;

  const activeLink = navigation.contains(document.activeElement) ? document.activeElement : null;
  const destination = fixed ? dock : slot;
  if (fixed) header.hidden = false;
  if (destination.moveBefore) destination.moveBefore(navigation, null);
  else destination.append(navigation);
  if (!fixed) header.hidden = true;
  if (activeLink && document.activeElement !== activeLink) activeLink.focus({ preventScroll: true });
}

function scheduleNavigation() {
  if (!pendingFrame) pendingFrame = requestAnimationFrame(syncNavigation);
}

addEventListener('scroll', scheduleNavigation, { passive: true });
addEventListener('resize', scheduleNavigation, { passive: true });
addEventListener('pageshow', scheduleNavigation);
syncNavigation();

const aboutScroll = document.querySelector('.about-scroll');
const experience = aboutScroll.querySelector('.about-experience');
const marquee = aboutScroll.querySelector('.curved-loop');
const roles = [...experience.querySelectorAll('.about-role')];
const lastRole = roles.at(-1);
const [lastHeading, lastList] = lastRole.children;
let lastRowPadding = 0;
let rowBorder = 0;
let stackHold = 0;
const stackQuery = matchMedia('(min-width: 1024px) and (min-height: 720px) and (prefers-reduced-motion: no-preference)');
let stackFrame = 0;
let stackVisible = false;
let needsStackMeasure = true;

function measureStack() {
  needsStackMeasure = false;
  // Keep all pinned rows the same height so they release together.
  const sizes = roles.map(row => {
    const [heading, list] = row.children;
    const style = getComputedStyle(row);
    const headingStyle = getComputedStyle(heading);
    const headingPadding = parseFloat(headingStyle.paddingTop) + parseFloat(headingStyle.paddingBottom);
    return {
      heading: Math.max(...[...heading.children].map(item => item.offsetHeight)) + headingPadding,
      body: Math.ceil(list.offsetHeight + parseFloat(style.paddingBottom) + parseFloat(style.rowGap))
    };
  });
  const lastRowStyle = getComputedStyle(lastRole);
  rowBorder = parseFloat(lastRowStyle.borderTopWidth);
  const step = Math.max(...sizes.map(size => size.heading)) + rowBorder;
  lastRowPadding = parseFloat(lastRowStyle.paddingBottom);
  aboutScroll.style.setProperty('--about-row-border', rowBorder + 'px');
  stackHold = parseFloat(getComputedStyle(aboutScroll).getPropertyValue('--about-stack-hold'));
  aboutScroll.style.setProperty('--about-marquee-height', marquee.offsetHeight + 'px');
  aboutScroll.style.setProperty('--about-stack-heading-height', step + 'px');
  aboutScroll.style.setProperty('--about-stack-row-height', step + Math.max(...sizes.map(size => size.body)) + 'px');
}

function fadeRoleDetails(row, clearance, distance = 48) {
  const opacity = Math.max(0, Math.min(1, clearance / distance));
  row.style.setProperty('--about-fold-opacity', opacity);
  row.toggleAttribute('data-folded', opacity === 0);
}

function updateStack() {
  stackFrame = 0;
  if (needsStackMeasure) measureStack();

  const stackTop = parseFloat(getComputedStyle(lastRole).top);
  const bounds = roles.map(row => row.getBoundingClientRect());
  const lastBounds = bounds.at(-1);
  const listBottom = lastList.getBoundingClientRect().bottom;
  const headingBottom = lastHeading.getBoundingClientRect().bottom;
  const marqueeTop = listBottom + lastRowPadding;
  const releaseSpace = experience.getBoundingClientRect().bottom - stackTop - lastBounds.height;
  const travel = Math.max(0, marqueeTop - headingBottom);
  const shift = Math.min(travel, Math.max(0, travel + stackHold - releaseSpace));

  // An absolutely positioned child starts inside its row's top border.
  lastRole.style.setProperty('--about-marquee-top', marqueeTop - lastBounds.top - rowBorder + 'px');
  lastRole.style.setProperty('--about-marquee-shift', -shift + 'px');
  fadeRoleDetails(lastRole, lastRowPadding - shift, lastRowPadding);

  for (let index = 0; index < roles.length - 1; index++) {
    const next = bounds[index + 1];
    const covered = Math.max(0, bounds[index].bottom - next.top);
    const list = roles[index].querySelector('ol');
    roles[index].style.setProperty('--about-covered', covered + 'px');
    fadeRoleDetails(roles[index], next.top - list.getBoundingClientRect().bottom);
  }
}

function scheduleStack() {
  if ((stackVisible || needsStackMeasure) && stackQuery.matches && !stackFrame) {
    stackFrame = requestAnimationFrame(updateStack);
  }
}

function syncStack() {
  aboutScroll.toggleAttribute('data-stack', stackQuery.matches);
  if (stackQuery.matches) {
    needsStackMeasure = true;
    scheduleStack();
  } else {
    cancelAnimationFrame(stackFrame);
    stackFrame = 0;
  }
}

new IntersectionObserver(([entry]) => {
  stackVisible = entry.isIntersecting;
  scheduleStack();
}, { rootMargin: '150px 0px' }).observe(aboutScroll);
const resizeStack = new ResizeObserver(() => {
  needsStackMeasure = true;
  scheduleStack();
});
resizeStack.observe(aboutScroll);
resizeStack.observe(marquee);
roles.forEach(role => [...role.querySelectorAll('.about-role-heading > *, ol')].forEach(child => resizeStack.observe(child)));
stackQuery.addEventListener('change', syncStack);
addEventListener('scroll', scheduleStack, { passive: true });
syncStack();
