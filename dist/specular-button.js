const finePointer = matchMedia('(any-pointer: fine) and (prefers-reduced-motion: no-preference)');

function mountSpecularLight(element) {
  const proximity = 250;
  let tracking = false;

  function resetLight() {
    element.style.removeProperty('--specular-angle');
    element.style.removeProperty('--specular-light');
    tracking = false;
  }

  function followPointer(event) {
    if (event.pointerType !== 'mouse') return;

    const rect = element.getBoundingClientRect();
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(
      Math.max(Math.abs(x) - rect.width / 2, 0),
      Math.max(Math.abs(y) - rect.height / 2, 0)
    );
    if (distance >= proximity) {
      if (tracking) resetLight();
      return;
    }

    const near = 1 - distance / proximity;
    const brightness = .5 + .5 * near * near * (3 - 2 * near);
    const angle = Math.atan2(x, -y) * 180 / Math.PI;
    if (x || y) element.style.setProperty('--specular-angle', `${angle}deg`);
    element.style.setProperty('--specular-light', brightness.toFixed(3));
    tracking = true;
  }

  const observer = new IntersectionObserver(([entry]) => {
    window.removeEventListener('pointermove', followPointer);
    if (entry.isIntersecting && finePointer.matches) {
      window.addEventListener('pointermove', followPointer, { passive: true });
    } else {
      resetLight();
    }
  });
  function watchPreference() {
    window.removeEventListener('pointermove', followPointer);
    resetLight();
    observer.unobserve(element);
    observer.observe(element);
  }
  finePointer.addEventListener('change', watchPreference);
  document.documentElement.addEventListener('pointerleave', resetLight);
  observer.observe(element);
}

document.querySelectorAll('.specular-button').forEach(mountSpecularLight);
