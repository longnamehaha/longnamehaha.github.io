'use strict';

(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const enabled = () => !reduced.matches && root.dataset.motion !== 'off';

  // Only one row is lit. The highlight follows the mouse without moving its hit area.
  const list = document.querySelector('main');
  list.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !enabled()) return;
    const row = event.target.closest('.row');
    if (!row) return;
    const x = event.clientX - row.getBoundingClientRect().left;
    row.style.setProperty('--spot', x + 'px');
  });
  list.addEventListener('pointerout', event => {
    const row = event.target.closest('.row');
    if (row && !row.contains(event.relatedTarget)) row.style.removeProperty('--spot');
  });

  const cover = document.querySelector('.cover');
  if (!cover) return;

  // A small wheel step alone would snap back to the current screen.
  let destination = null;
  let lastStep = -Infinity;
  function turnPage(top) {
    destination = top;
    window.scrollTo({top, behavior:enabled() ? 'smooth' : 'instant'});
  }
  window.addEventListener('wheel', event => {
    if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey ||
        event.shiftKey || event.altKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX) ||
        document.querySelector('dialog[open]')) return;

    const edge = list.offsetTop;
    // Allow normal scrolling in the notes and within an oversized cover.
    if (scrollY > edge + 1 || scrollY < edge - innerHeight - 1) return;

    const target = event.deltaY > 0 ? edge : 0;
    const now = performance.now();
    const between = scrollY > 1 && scrollY < edge - 1;
    // Absorb the rest of this gesture, including trackpad momentum.
    if (destination === target && (now - lastStep < 120 || between)) {
      event.preventDefault();
      lastStep = now;
      return;
    }
    if (Math.abs(scrollY - target) <= 1) return;
    event.preventDefault();
    lastStep = now;
    turnPage(target);
  }, {passive:false});

  const jump = cover.querySelector('.descend');
  jump.addEventListener('click', event => {
    if (!enabled() || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    list.focus({preventScroll:true});
    turnPage(list.offsetTop);
  });

  const toggle = cover.querySelector('.motion-switch');
  const forest = cover.querySelector('.forest');
  const canvas = cover.querySelector('.snow');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let width, height, flakes = [];
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(160, Math.round(width * height / 8000));
    flakes = Array.from({length:count}, () => {
      const depth = Math.random() ** 2;
      return {
        x:Math.random()*width, y:Math.random()*height,
        radius:.65 + depth*2.15, speed:12 + depth*34,
        phase:Math.random()*Math.PI*2, depth
      };
    });
  }

  let frame = 0, last = 0, breeze = 0, wind = 0;
  let inView = true;
  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < 32) return;
    const dt = Math.min(.075, (now-last)/1000);
    last = now;
    breeze += (wind-breeze)*dt*1.6;
    ctx.clearRect(0,0,width,height);
    ctx.fillStyle = '#fff';
    const dark = root.dataset.theme === 'dark';
    for (const f of flakes) {
      f.phase += dt * (.48 + f.depth*.4);
      f.y += f.speed*dt;
      f.x += (6 + breeze + Math.sin(f.phase)*10) * (.6+f.depth) * dt;
      if (f.y > height+4) { f.y = -4; f.x = Math.random()*width; }
      if (f.x > width+4) f.x = -4;
      if (f.x < -4) f.x = width+4;
      ctx.globalAlpha = (dark ? .29 : .56) + .18*Math.sin(f.phase) + .14*f.depth;
      ctx.beginPath();
      ctx.arc(f.x,f.y,f.radius,0,Math.PI*2);
      ctx.fill();
    }
  }

  function parallax() {
    forest.style.setProperty('--drift', enabled() ? Math.max(0,Math.min(scrollY,height))*.2 + 'px' : '0px');
  }
  function sync() {
    const active = enabled() && inView && !document.hidden;
    if (!enabled()) cover.classList.add('settled');
    toggle.title = enabled() ? '暂停动效' : '开启动效';
    toggle.setAttribute('aria-label',toggle.title);
    if (active && !frame) {
      if (!flakes.length) resize();
      frame = requestAnimationFrame(draw);
      window.addEventListener('scroll',parallax,{passive:true});
    } else if (!active && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      ctx.clearRect(0,0,width,height);
      window.removeEventListener('scroll',parallax);
    }
    parallax();
  }
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    root.dataset.motion = enabled() ? 'off' : 'on';
    try { localStorage.setItem('wusong-motion',root.dataset.motion); } catch {}
    sync();
  });
  cover.addEventListener('pointermove', e => {
    if (frame && e.pointerType==='mouse') wind = (e.clientX / width - .5)*36;
  });
  cover.addEventListener('pointerleave', () => { wind = 0; });
  reduced.addEventListener('change',sync);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize', () => {
    if (!frame) { flakes = []; return; }
    resize();
    parallax();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }).observe(cover);
  }
  sync();
})();
