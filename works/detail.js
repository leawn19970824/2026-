const chapterLinks = [...document.querySelectorAll('.case-toc a')];
const chapters = chapterLinks.map(link => document.getElementById(link.hash.slice(1)));
const sidebar = document.querySelector('.case-sidebar');
const caseHeader = document.querySelector('.case-header');
const caseToolbar = document.querySelector('.case-toolbar');
const stackedLayout = matchMedia('(max-width: 720px)');
let frame = 0;

function updateChapter() {
  frame = 0;
  const readingLine = caseHeader.offsetHeight + caseToolbar.offsetHeight +
    (stackedLayout.matches ? sidebar.offsetHeight : 0) + 31;
  const position = chapters.findLastIndex(chapter => chapter.getBoundingClientRect().top <= readingLine);
  const page = document.scrollingElement;
  const atEnd = page.scrollTop > 0 && page.scrollHeight - page.scrollTop <= page.clientHeight + 2;
  const active = atEnd ? chapters.length - 1 : Math.max(0, position);
  chapterLinks.forEach((link, index) => {
    if (index === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

function scheduleChapter() {
  if (!frame) frame = requestAnimationFrame(updateChapter);
}

addEventListener('scroll', scheduleChapter, { passive: true });
addEventListener('resize', scheduleChapter);
addEventListener('pageshow', scheduleChapter);
scheduleChapter();

for (const card of document.querySelectorAll('.case-switcher a')) {
  const thumbnail = card.querySelector('.case-thumbnail');
  thumbnail.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    const bounds = thumbnail.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * 2 - 1;
    const y = (event.clientY - bounds.top) / bounds.height * 2 - 1;
    const angle = Math.atan2(y, x) * 180 / Math.PI + 90;
    const edge = Math.min(1, Math.max(Math.abs(x), Math.abs(y)));
    thumbnail.style.setProperty('--case-glow-angle', angle + 'deg');
    thumbnail.style.setProperty('--case-glow-opacity', Math.max(0, (edge - .42) / .58));
  });
  thumbnail.addEventListener('pointerleave', () => thumbnail.style.removeProperty('--case-glow-opacity'));
}

const chapterNav = document.querySelector('.case-toc');
const lineMotion = matchMedia('(min-width: 721px) and (prefers-reduced-motion: no-preference)');
chapterNav.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || !lineMotion.matches) return;
  const effects = chapterLinks.map(link => {
    const row = link.getBoundingClientRect();
    const proximity = Math.max(0, 1 - Math.abs(event.clientY - row.top - row.height / 2) / 100);
    return proximity * proximity * (3 - 2 * proximity);
  });
  chapterLinks.forEach((link, index) => link.style.setProperty('--line-effect', effects[index]));
});

function resetChapterProximity() {
  chapterLinks.forEach(link => link.style.removeProperty('--line-effect'));
}
chapterNav.addEventListener('pointerleave', resetChapterProximity);
lineMotion.addEventListener('change', resetChapterProximity);

function updateCaseOffsets() {
  document.body.style.setProperty('--case-header-height', caseHeader.offsetHeight + 'px');
  document.body.style.setProperty('--case-toolbar-height', caseToolbar.offsetHeight + 'px');
  document.body.style.setProperty('--case-chapter-height', (stackedLayout.matches ? sidebar.offsetHeight : 0) + 'px');
  scheduleChapter();
}

const caseOffsetObserver = new ResizeObserver(updateCaseOffsets);
[caseHeader, caseToolbar, sidebar].forEach(element => caseOffsetObserver.observe(element));
stackedLayout.addEventListener('change', updateCaseOffsets);
updateCaseOffsets();

const projectMenu = document.querySelector('.case-project-menu');
const projectToggle = projectMenu.querySelector('.case-project-toggle');
const projectPanel = projectMenu.querySelector('.case-switcher');
let closeProjectMenuTimer;

function setProjectMenu(open) {
  clearTimeout(closeProjectMenuTimer);
  projectToggle.setAttribute('aria-expanded', String(open));
  projectPanel.inert = !open;
}

projectPanel.inert = true;
for (const area of [projectToggle, projectPanel]) {
  area.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse') setProjectMenu(true);
  });
}
projectMenu.addEventListener('pointerleave', event => {
  if (event.pointerType !== 'mouse') return;
  closeProjectMenuTimer = setTimeout(() => {
    if (!projectPanel.contains(document.activeElement)) setProjectMenu(false);
  }, 160);
});
projectToggle.addEventListener('click', event => {
  const open = projectToggle.getAttribute('aria-expanded') === 'true';
  setProjectMenu(event.pointerType === 'mouse' || !open);
});
projectMenu.addEventListener('focusout', event => {
  if (!projectMenu.contains(event.relatedTarget)) setProjectMenu(false);
});
projectMenu.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || projectPanel.inert) return;
  projectToggle.focus();
  setProjectMenu(false);
});
document.addEventListener('pointerdown', event => {
  if (!projectMenu.contains(event.target)) setProjectMenu(false);
});
