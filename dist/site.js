const dialog = document.querySelector('#case-dialog');
const caseTitle = document.querySelector('#case-title');
const caseBody = document.querySelector('#case-body');

for (const button of document.querySelectorAll('[data-case]')) {
  button.addEventListener('click', () => {
    const template = document.getElementById('case-' + button.dataset.case);
    const heading = button.closest('.project-info').querySelector('h3');
    caseTitle.textContent = (heading.querySelector('.fold-readable') ?? heading).textContent;
    caseBody.replaceChildren(template.content.cloneNode(true));
    dialog.showModal();
    dialog.scrollTop = 0;
  });
}

dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) {
    dialog.close();
  }
});

const projectTrack = document.querySelector('.project-track');
const projectStage = projectTrack.querySelector('.project-grid');
const projects = [...projectStage.querySelectorAll('.project')];
const projectNav = projectTrack.querySelector('.project-nav');
const projectLinks = [...projectNav.querySelectorAll('a')];
const projectInfo = projects.map(project => project.querySelector('.project-info'));
const projectVisuals = projects.map(project => project.querySelector('.project-visual'));

const projectIntervals = projects.length - 1;
projectTrack.style.setProperty('--project-intervals', projectIntervals);
const motionQuery = matchMedia('(min-width: 850px) and (min-height: 620px) and (prefers-reduced-motion: no-preference)');
let projectFrame = 0;
let activeProject = -1;
let cardPosition = null;
let lastFrameTime = 0;
let lastOffset = null;
let scrollSpeed = 0;
let wheelDrag = null;
let suppressDragClick = false;
let wheelSpacing = 52;
let wheelEdgeAdjustment = 0;
let wheelPosition = null;

function scheduleProjects() {
  if (motionQuery.matches && !projectFrame) projectFrame = requestAnimationFrame(updateProjects);
}

function updateProjects(now) {
  projectFrame = 0;
  if (!motionQuery.matches) return;
  const travel = projectTrack.offsetHeight - projectStage.offsetHeight;
  const offset = Math.max(0, Math.min(travel, -projectTrack.getBoundingClientRect().top));
  const target = offset / Math.max(1, travel) * projectIntervals;
  const elapsed = lastFrameTime ? Math.max(1, Math.min(now - lastFrameTime, 50)) : 1000 / 60;
  if (cardPosition === null) cardPosition = target;
  const speed = Math.abs(offset - (lastOffset ?? offset)) * 1000 / elapsed;
  scrollSpeed = Math.max(Math.min(2400, speed), scrollSpeed * Math.exp(-elapsed / 90));
  lastOffset = offset;
  const responseTime = 72 - 48 * scrollSpeed / 2400;
  cardPosition += (target - cardPosition) * (1 - Math.exp(-elapsed / responseTime));
  const settled = Math.abs(target - cardPosition) < 0.001;
  if (settled) cardPosition = target;
  lastFrameTime = settled ? 0 : now;
  if (settled) scrollSpeed = 0;

  const current = Math.round(cardPosition);
  // Tilt foreshortens adjacent cards, so a full card height leaves excess space.
  const cardSpacing = projectVisuals[0].offsetHeight * 0.88;
  projectVisuals.forEach((visual, i) => {
    const distance = i - cardPosition;
    const tilt = Math.max(-1, Math.min(1, distance));
    const fade = Math.max(0, Math.min(1, (1.2 - Math.abs(distance)) / 0.3));
    visual.style.setProperty('--project-y', distance * cardSpacing + 'px');
    visual.style.setProperty('--project-tilt', tilt * 60 + 'deg');
    visual.style.setProperty('--project-opacity', fade * fade * (3 - 2 * fade));
    const progress = Math.max(0, Math.min(1, (Math.abs(distance) - .12) / .88));
    const shade = progress * progress * (3 - 2 * progress);
    visual.style.setProperty('--project-shade', shade);
    visual.style.setProperty('--project-blur', Math.max(0, Math.abs(distance) - .8) * .7 + 'px');
    visual.style.visibility = fade > 0 ? '' : 'hidden';
    visual.style.zIndex = i === current ? 2 : 1;
  });

  // Settle the wheel toward the same position with its own softer response.
  wheelPosition ??= cardPosition;
  wheelPosition += (cardPosition - wheelPosition) * (1 - Math.exp(-elapsed / 100));
  const wheelSettled = Math.abs(cardPosition - wheelPosition) < 0.001;
  if (wheelSettled) wheelPosition = cardPosition;
  // Center the description between the outer edges of the first and last links.
  const wheelCenter = (projectIntervals / 2 - wheelPosition) * wheelSpacing + wheelEdgeAdjustment;
  projectTrack.style.setProperty('--project-nav-center-offset', wheelCenter + 'px');
  projectLinks.forEach((link, i) => {
    const distance = i - wheelPosition;
    const offset = Math.abs(distance);
    link.style.setProperty('--wheel-y', distance * wheelSpacing + 'px');
    link.style.setProperty('--wheel-opacity', Math.max(.35, 1 - offset * .3));
    link.style.setProperty('--wheel-blur', Math.min(5.25, offset * 2.1) + 'px');
  });

  if (current !== activeProject) {
    projectInfo.forEach((info, i) => {
      if (i !== current && info.contains(document.activeElement)) projectLinks[current].focus({ preventScroll: true });
      info.hidden = i !== current;
      info.inert = i !== current;
      const visual = projectVisuals[i];
      if (i !== current && visual.contains(document.activeElement)) projectLinks[current].focus({ preventScroll: true });
      visual.querySelector('.project-cover-frame').inert = i !== current;
      if (i === current) projectLinks[i].setAttribute('aria-current', 'true');
      else projectLinks[i].removeAttribute('aria-current');
    });
    activeProject = current;
  }
  if (!settled || !wheelSettled) scheduleProjects();
}

function measureProjectWheel() {
  if (!motionQuery.matches) return;
  const linkHeights = projectLinks.map(link => link.offsetHeight);
  wheelSpacing = Math.max(60, Math.max(...linkHeights) + 12);
  wheelEdgeAdjustment = (linkHeights.at(-1) - linkHeights[0]) / 4;
  scheduleProjects();
}

function syncProjectMode() {
  projectTrack.toggleAttribute('data-motion', motionQuery.matches);
  projectNav.hidden = !motionQuery.matches;
  if (motionQuery.matches) {
    measureProjectWheel();
    return;
  }
  cancelAnimationFrame(projectFrame);
  projectFrame = 0;
  activeProject = -1;
  wheelDrag = null;
  projectNav.removeAttribute('data-dragging');
  cardPosition = lastOffset = wheelPosition = null;
  lastFrameTime = scrollSpeed = 0;
  projectInfo.forEach(info => {
    info.hidden = false;
    info.inert = false;
  });
  projectVisuals.forEach(visual => {
    visual.removeAttribute('style');
    visual.querySelector('.project-cover-frame').inert = false;
  });
  projectLinks.forEach(link => {
    link.removeAttribute('aria-current');
    link.removeAttribute('style');
  });
}

function scrollToProject(position, behavior) {
  const travel = projectTrack.offsetHeight - projectStage.offsetHeight;
  const index = Math.max(0, Math.min(projectIntervals, position));
  const top = scrollY + projectTrack.getBoundingClientRect().top + travel * index / Math.max(1, projectIntervals);
  scrollTo({ top, behavior });
}

projectVisuals.forEach((visual, index) => {
  visual.addEventListener('click', () => {
    if (!motionQuery.matches || activeProject < 0 || index === activeProject) return;
    scrollToProject(index, 'instant');
    scheduleProjects();
  });
});

projectLinks.forEach((link, i) => link.addEventListener('click', event => {
  if (!motionQuery.matches || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  if (event.detail && suppressDragClick) return;
  scrollToProject(i, 'smooth');
}));

projectNav.addEventListener('keydown', event => {
  const index = projectLinks.indexOf(event.target);
  const next = {
    ArrowUp: index - 1, ArrowLeft: index - 1,
    ArrowDown: index + 1, ArrowRight: index + 1,
    Home: 0, End: projects.length - 1,
  }[event.key];
  if (!motionQuery.matches || index < 0 || next === undefined) return;
  event.preventDefault();
  const destination = Math.max(0, Math.min(projects.length - 1, next));
  projectLinks[destination].focus({ preventScroll: true });
  scrollToProject(destination, 'smooth');
});
projectNav.addEventListener('pointerdown', event => {
  if (!motionQuery.matches || event.button !== 0 || !event.isPrimary) return;
  suppressDragClick = false;
  wheelDrag = { id: event.pointerId, y: event.clientY, start: cardPosition, position: cardPosition };
});
projectNav.addEventListener('pointermove', event => {
  if (wheelDrag?.id !== event.pointerId) return;
  const delta = wheelDrag.y - event.clientY;
  if (!suppressDragClick && Math.abs(delta) < 5) return;
  if (!suppressDragClick) {
    projectNav.setPointerCapture(event.pointerId);
    projectNav.setAttribute('data-dragging', '');
    suppressDragClick = true;
  }
  wheelDrag.position = wheelDrag.start + delta / wheelSpacing;
  scrollToProject(wheelDrag.position, 'instant');
});
function endWheelDrag(event) {
  if (wheelDrag?.id !== event.pointerId) return;
  if (suppressDragClick) scrollToProject(Math.round(wheelDrag.position), 'smooth');
  wheelDrag = null;
  projectNav.removeAttribute('data-dragging');
}
projectNav.addEventListener('pointerup', endWheelDrag);
projectNav.addEventListener('pointercancel', endWheelDrag);
projectNav.addEventListener('pointerleave', event => {
  if (!projectNav.hasPointerCapture(event.pointerId)) endWheelDrag(event);
});
addEventListener('scroll', scheduleProjects, { passive: true });
addEventListener('resize', measureProjectWheel);
document.fonts?.ready.then(measureProjectWheel);
motionQuery.addEventListener('change', syncProjectMode);
syncProjectMode();

const wheelEasing = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
let pageFrame = 0;
let pageTarget = 0;
let pagePosition = 0;
let pageLastApplied = 0;
let pageLastTime = 0;

function stopPageEasing() {
  cancelAnimationFrame(pageFrame);
  pageFrame = 0;
}

function easePage(now) {
  pageFrame = 0;
  // Yield to native or programmatic scrolling, including the project wheel.
  if (!wheelEasing.matches || dialog.open || Math.abs(scrollY - pageLastApplied) > 1) return;
  const elapsed = Math.min(40, Math.max(1, now - pageLastTime));
  pageLastTime = now;
  pageTarget = Math.min(pageTarget, document.scrollingElement.scrollHeight - document.scrollingElement.clientHeight);
  pagePosition += (pageTarget - pagePosition) * (1 - Math.exp(-elapsed / 82));
  const settled = Math.abs(pageTarget - pagePosition) < 0.75;
  if (settled) pagePosition = pageTarget;
  scrollTo({ top: pagePosition, behavior: 'instant' });
  pageLastApplied = scrollY;
  if (!settled) pageFrame = requestAnimationFrame(easePage);
}

function handlePageWheel(event) {
  if (!wheelEasing.matches || dialog.open || !event.cancelable ||
      event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
      Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

  const { clientHeight, scrollHeight } = document.scrollingElement;
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
    event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? clientHeight : 1;
  const delta = event.deltaY * unit;
  const current = scrollY;
  const continuing = pageFrame && Math.abs(current - pageLastApplied) <= 1;
  const sameDirection = (pageTarget - current) * delta > 0;
  const target = Math.max(0, Math.min(scrollHeight - clientHeight,
    (continuing && sameDirection ? pageTarget : current) + delta));
  if (Math.abs(target - current) < 0.75) {
    stopPageEasing();
    return;
  }

  event.preventDefault();
  pageTarget = target;
  if (!continuing) {
    stopPageEasing();
    pagePosition = pageLastApplied = current;
    pageLastTime = performance.now();
    pageFrame = requestAnimationFrame(easePage);
  }
}

let projectSnapTimer = 0;
let lastProjectScroll = scrollY;
let projectScrollStart = scrollY;

function snapProjectAfterScroll() {
  if (pageFrame) {
    projectSnapTimer = setTimeout(snapProjectAfterScroll, 160);
    return;
  }
  projectSnapTimer = 0;
  if (!motionQuery.matches || wheelDrag || dialog.open || projectIntervals < 1) return;

  const travel = projectTrack.offsetHeight - projectStage.offsetHeight;
  const offset = -projectTrack.getBoundingClientRect().top;
  // Keep the page free to scroll once it leaves the pinned project area.
  if (offset <= 0 || offset >= travel) return;

  const step = travel / projectIntervals;
  const position = offset / step;
  let index = Math.round(position);
  if (Math.abs(offset - index * step) <= 1) return;

  const delta = scrollY - projectScrollStart;
  const startOffset = offset - delta;
  // A short wheel gesture from a centered card still advances one card.
  if (Math.abs(delta) >= 12 && Math.abs(startOffset - index * step) <= 2) {
    index += Math.sign(delta);
  }
  scrollToProject(index, 'smooth');
}

addEventListener('scroll', () => {
  if (!projectSnapTimer) projectScrollStart = lastProjectScroll;
  lastProjectScroll = scrollY;
  clearTimeout(projectSnapTimer);
  projectSnapTimer = motionQuery.matches ? setTimeout(snapProjectAfterScroll, 160) : 0;
}, { passive: true });

addEventListener('wheel', handlePageWheel, { passive: false });
addEventListener('pointerdown', stopPageEasing, { passive: true });
addEventListener('keydown', stopPageEasing);
wheelEasing.addEventListener('change', stopPageEasing);

const contactPhrases = document.querySelector('.contact-keyword-phrases');
if (contactPhrases) {
  const phrases = [...contactPhrases.children];
  let currentPhrase = phrases[0];

  function syncKeywordWidth() {
    const width = currentPhrase.offsetWidth;
    if (width) contactPhrases.style.setProperty('--keyword-width', width + 'px');
  }

  phrases.forEach((phrase, index) => {
    const characters = Array.from(phrase.textContent);
    phrase.replaceChildren(...characters.map((character, letterIndex) => {
      const letter = document.createElement('span');
      letter.className = 'contact-keyword-letter';
      letter.style.setProperty('--keyword-delay', (index * 2 + (characters.length - 1 - letterIndex) * .025) + 's');
      letter.textContent = character;
      if (letterIndex === characters.length - 1) {
        const activate = () => { currentPhrase = phrase; syncKeywordWidth(); };
        letter.addEventListener('animationstart', activate);
        letter.addEventListener('animationiteration', activate);
      }
      return letter;
    }));
  });
  contactPhrases.dataset.rotating = '';
  syncKeywordWidth();
  const keywordResize = new ResizeObserver(syncKeywordWidth);
  phrases.forEach(phrase => keywordResize.observe(phrase));
}

if (navigator.clipboard?.writeText) {
  for (const button of document.querySelectorAll('.contact-copy[data-copy]')) {
    const value = document.getElementById(button.dataset.copy);
    const status = button.parentElement.querySelector('.contact-copy-status');
    const label = button.dataset.copyLabel;
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(value.textContent.trim());
        status.textContent = label + '已复制';
      } catch {
        status.textContent = '请手动复制' + label;
      }
    });
  }
}
