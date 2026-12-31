export function mountSlides(deck) {
  const slides = [...deck.querySelectorAll('.slide')];
  const controller = new AbortController();
  const { signal } = controller;
  let index = -1;
  let touch;
  let lastWheel = 0;
  let delta = 0;
  let switchedAt = -Infinity;

  function show(next) {
    if (!slides[next] || index === next) return;
    const previous = index;
    index = next;
    slides.forEach((slide, i) => {
      slide.inert = i !== index;
      slide.classList.toggle('before', i < index);
      slide.classList.toggle('active', i === index);
    });
    const current = slides[index];
    current.scrollTop = previous === index + 1 ? current.scrollHeight : 0;
    current.tabIndex = -1;
    if (previous !== -1) current.focus({ preventScroll: true });
  }

  function sync() {
    show(Math.max(0, slides.findIndex(slide => slide.id === location.hash.slice(1))));
  }

  function move(direction) {
    if (!slides[index + direction]) return;
    show(index + direction);
    history.replaceState(history.state, '', '#' + slides[index].id);
  }

  // Длинный слайд сначала прокручиваем до края.
  function atEdge(direction) {
    const slide = slides[index];
    return direction < 0 ? slide.scrollTop <= 1 : slide.scrollTop + slide.clientHeight >= slide.scrollHeight - 1;
  }

  deck.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const now = performance.now();
    const direction = Math.sign(event.deltaY);
    const gap = now - lastWheel;
    const reversed = Math.sign(delta) !== direction;
    lastWheel = now;
    const amount = event.deltaY * (event.deltaMode ? 16 : 1);
    // Инерция тачпада не должна продлевать блокировку до конца жеста.
    if (!reversed && gap < 190 && (now - switchedAt < 380 || (now - switchedAt < 700 && Math.abs(amount) < 4))) {
      event.preventDefault();
      return;
    }
    if (reversed || gap >= 190) {
      delta = 0;
      switchedAt = -Infinity;
    }
    delta += amount;
    if (!atEdge(direction)) {
      if (!slides[index].contains(event.target)) {
        event.preventDefault();
        slides[index].scrollBy(0, amount);
      }
      return;
    }
    event.preventDefault();
    if (Math.abs(delta) < 4) return;
    switchedAt = now;
    delta = direction;
    move(direction);
  }, { passive: false });

  deck.addEventListener('touchstart', event => {
    const point = event.touches[0];
    touch = event.touches.length === 1 && {
      x: point.clientX, y: point.clientY, up: atEdge(-1), down: atEdge(1)
    };
  }, { passive: true });

  deck.addEventListener('touchend', event => {
    if (!touch) return;
    const point = event.changedTouches[0];
    const dy = touch.y - point.clientY;
    if (Math.abs(dy) > 24 && Math.abs(dy) > Math.abs(touch.x - point.clientX)
        && (dy > 0 ? touch.down : touch.up)) move(Math.sign(dy));
    touch = null;
  });

  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey ||
        document.querySelector('dialog[open]') || event.target.closest('input, textarea, select')) return;
    if (event.key === ' ' && event.target.closest('button, summary, a')) return;
    const direction = { ArrowDown: 1, ArrowUp: -1, PageDown: 1, PageUp: -1, ' ': event.shiftKey ? -1 : 1 }[event.key];
    if (!direction || !atEdge(direction)) return;
    event.preventDefault();
    if (!event.repeat) move(direction);
  }, { signal });

  sync();
  requestAnimationFrame(() => deck.querySelector('.slide-stage').classList.add('ready'));
  return { sync, destroy: () => controller.abort() };
}
