(() => {
  const rail = document.querySelector('#selected-projects');
  const tools = document.querySelector('.work-rail-tools');
  if (!rail || !tools || rail.children.length < 2) return;
  const prev = tools.querySelector('[data-work-prev]');
  const next = tools.querySelector('[data-work-next]');
  const position = tools.querySelector('.work-rail-position');
  const status = tools.querySelector('[data-work-status]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0, pending = null, timer = 0, announceTimer = 0, lastRange = '';
  const limit = () => Math.max(0, rail.scrollWidth - rail.clientWidth);
  function stops() {
    const first = rail.firstElementChild.getBoundingClientRect().left;
    return [...rail.children].map(card => Math.min(limit(), Math.max(0, card.getBoundingClientRect().left - first)));
  }
  function refresh() {
    frame = 0;
    const max = limit();
    const offset = rail.scrollLeft;
    prev.setAttribute('aria-disabled', String(offset <= 1));
    next.setAttribute('aria-disabled', String(offset >= max - 1));
    const edge = rail.getBoundingClientRect();
    const visible = [...rail.children].flatMap((card, index) => {
      const rect = card.getBoundingClientRect();
      const area = Math.min(edge.right, rect.right) - Math.max(edge.left, rect.left);
      return area >= rect.width * .6 ? [index + 1] : [];
    });
    if (visible.length) {
      const range = visible.length > 1 ? visible[0] + '–' + visible.at(-1) : visible[0];
      const label = visible.length === 1
        ? 'Project ' + range
        : 'Projects ' + visible[0] + ' to ' + visible.at(-1);
      const message = label + ' of ' + rail.children.length;
      if (message !== lastRange) {
        clearTimeout(announceTimer);
        const hadRange = Boolean(lastRange);
        lastRange = message;
        position.textContent = range + ' / ' + rail.children.length;
        if (hadRange && status) {
          announceTimer = setTimeout(() => {
            if (status.textContent !== message) status.textContent = message;
          }, 220);
        }
      }
    }
  }
  function queueRefresh() { if (!frame) frame = requestAnimationFrame(refresh); }
  function cancelPending() { pending = null; clearTimeout(timer); }
  function go(direction) {
    const max = limit();
    const current = pending ?? rail.scrollLeft;
    if (direction === 'start') pending = 0;
    else if (direction === 'end') pending = max;
    else {
      const points = stops();
      pending = direction > 0
        ? points.find(x => x > current + 2) ?? max
        : points.reverse().find(x => x < current - 2) ?? 0;
    }
    let paused = document.documentElement.classList.contains('motion-disabled') || reduced.matches;
    try { paused ||= sessionStorage.getItem('dustin-portfolio-motion-paused') === 'true'; } catch (_) { /* Motion still follows the system preference. */ }
    rail.scrollTo({left:pending, behavior:paused ? 'instant' : 'smooth'});
    clearTimeout(timer);
    timer = setTimeout(cancelPending, 500);
  }
  prev.addEventListener('click', () => { if (prev.getAttribute('aria-disabled') !== 'true') go(-1); });
  next.addEventListener('click', () => { if (next.getAttribute('aria-disabled') !== 'true') go(1); });
  rail.addEventListener('keydown', event => {
    if (event.target !== rail || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const direction = {ArrowLeft:-1, ArrowRight:1, Home:'start', End:'end'}[event.key];
    if (!direction) return;
    event.preventDefault();
    go(direction);
  });
  rail.addEventListener('scroll', queueRefresh, {passive:true});
  rail.addEventListener('pointerdown', cancelPending, {passive:true});
  rail.addEventListener('wheel', cancelPending, {passive:true});
  addEventListener('resize', () => { cancelPending(); queueRefresh(); }, {passive:true});
  const help = document.querySelector('#gallery-help');
  if (help) {
    help.hidden = false;
    rail.setAttribute('aria-describedby', help.id);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(queueRefresh).observe(rail);
  tools.hidden = false;
  refresh();
})();
