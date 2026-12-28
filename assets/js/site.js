/*
 * Shared behaviour for every page: email links, header, videos, lightbox, scroll reveal.
 * Each block only acts on elements that exist on the current page.
 */
(() => {
  // Email: stored reversed and split so scrapers reading the HTML don't find an address;
  // the real mailto link is built only in the visitor's browser.
  const rev = str => str.split('').reverse().join('');
  document.querySelectorAll('.js-email').forEach(a => {
    const addr = rev(a.dataset.u) + String.fromCharCode(64) + rev(a.dataset.d);
    a.href = 'mai' + 'lto:' + addr;
    (a.querySelector('span') || a).textContent = addr;
  });

  // Footer documents: file names stored reversed, with no folder or extension, so the
  // PDF addresses never appear in the HTML; the link is built only in the browser.
  document.querySelectorAll('.js-doc').forEach(a => {
    a.href = 'assets/' + 'pdfs/' + rev(a.dataset.f) + '.' + 'pdf';
  });

  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Header: cream once scrolled; the section nav marks the section in view
  const header = document.getElementById('nav');
  if (header) {
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 80);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    const links = [...header.querySelectorAll('.secnav a[href^="#"]')];
    const targets = links.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
    if (targets.length) {
      const spy = new IntersectionObserver(entries => entries.forEach(e => {
        if (!e.isIntersecting) return;
        links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id));
      }), { rootMargin: '-45% 0px -50% 0px' });
      targets.forEach(t => spy.observe(t));
    }
  }

  // Videos: play muted while on screen. Click anywhere on a video to play it with sound,
  // turn the sound on, or pause it. Only one video plays with sound at a time.
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vids = [...document.querySelectorAll('.reel-card video, .svc-slide video, .phone-slide video, .quote-video video')];
  const labels = {
    paused: ['Play', 'Play video with sound'],
    muted: ['Unmute', 'Turn sound on'],
    playing: ['Pause', 'Pause video'],
  };
  const speeds = [1, 1.5, 2];
  const io = new IntersectionObserver(entries => entries.forEach(({ target: v, isIntersecting }) => {
    if (isIntersecting) { if (!v.dataset.userPaused && !reduce) v.play().catch(() => {}); }
    else { v.pause(); v.muted = true; }
  }), { threshold: 0.5 });
  vids.forEach(v => {
    const box = v.parentElement;
    box.classList.add('vid');
    let btn = box.querySelector('.reel-toggle');
    if (!btn) { btn = document.createElement('button'); btn.type = 'button'; btn.className = 'reel-toggle'; box.appendChild(btn); }
    // Speed button: cycles 1x → 1.5x → 2x
    const speed = document.createElement('button');
    speed.type = 'button'; speed.className = 'reel-toggle vid-speed';
    const setSpeed = r => {
      v.playbackRate = v.defaultPlaybackRate = r;
      speed.textContent = r + 'x';
      speed.setAttribute('aria-label', 'Playback speed ' + r + 'x. Change speed');
    };
    setSpeed(1);
    speed.addEventListener('click', e => {
      e.stopPropagation();
      setSpeed(speeds[(speeds.indexOf(v.playbackRate) + 1) % speeds.length]);
    });
    box.appendChild(speed);
    const icon = document.createElement('span');
    icon.className = 'vid-play'; icon.setAttribute('aria-hidden', 'true');
    box.appendChild(icon);
    const sync = () => {
      const state = v.paused ? 'paused' : v.muted ? 'muted' : 'playing';
      box.dataset.state = state;
      btn.textContent = labels[state][0];
      btn.setAttribute('aria-label', labels[state][1]);
    };
    ['play', 'pause', 'volumechange'].forEach(ev => v.addEventListener(ev, sync));
    // Reels play once: don't restart on scroll-back after they finish (click to replay).
    v.addEventListener('ended', () => { v.dataset.userPaused = '1'; });
    sync();
    box.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      if (v.paused || v.muted) {
        vids.forEach(o => { if (o !== v && !o.muted) { o.muted = true; o.pause(); o.dataset.userPaused = '1'; } });
        delete v.dataset.userPaused;
        v.muted = false;
        v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
      } else {
        v.dataset.userPaused = '1';
        v.pause();
      }
    });
    io.observe(v);
  });

  // Lightbox: click a photo to enlarge it
  const lb = document.getElementById('lightbox');
  const imgs = [...document.querySelectorAll('.shot img, .photo img, .plusone-photo img')];
  if (lb && imgs.length) {
    const lbImg = lb.querySelector('img');
    const lbCap = lb.querySelector('figcaption');
    let index = 0, lastFocus = null;
    const show = (i, dir = 1) => {
      index = (i + imgs.length) % imgs.length;
      // Skip photos hidden by a gallery filter
      for (let n = 0; n < imgs.length && imgs[index].closest('[hidden]'); n++) {
        index = (index + dir + imgs.length) % imgs.length;
      }
      const img = imgs[index];
      const full = img.getAttribute('src');
      lbImg.src = /\.avif$/.test(img.currentSrc || '') ? full.replace(/\.[^.]+$/, '.avif') : full;
      lbImg.alt = img.alt;
      const quote = img.closest('.shot, .grid-item')?.querySelector('.shot-caption, .overlay-caption');
      lbCap.textContent = quote ? quote.textContent : img.alt;
    };
    const open = i => {
      lastFocus = document.activeElement;
      show(i);
      lb.classList.add('open');
      lb.setAttribute('aria-hidden', 'false');
      document.body.classList.add('lb-lock');
      lb.querySelector('.lb-close').focus();
    };
    const close = () => {
      lb.classList.remove('open');
      lb.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('lb-lock');
      if (lastFocus) lastFocus.focus();
    };
    imgs.forEach((img, i) => {
      const target = img.closest('.shot, .grid-item, .plusone-photo');
      target.tabIndex = 0;
      target.setAttribute('role', 'button');
      target.setAttribute('aria-label', 'Enlarge photo: ' + img.alt);
      target.addEventListener('click', () => open(i));
      target.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i); }
      });
    });
    lb.addEventListener('click', e => {
      if (e.target.closest('.lb-prev')) return show(index - 1, -1);
      if (e.target.closest('.lb-next')) return show(index + 1);
      if (e.target !== lbImg) close();
    });
    document.addEventListener('keydown', e => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') show(index - 1, -1);
      else if (e.key === 'ArrowRight') show(index + 1);
    });
  }

  // Gallery filter: show only the photos in the chosen category
  const filters = document.querySelectorAll('.glance-filter');
  filters.forEach(btn => btn.addEventListener('click', () => {
    const cat = btn.dataset.filter;
    filters.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    document.querySelectorAll('.glance-item').forEach(item => {
      item.hidden = cat !== 'all' && !item.dataset.cat.split(' ').includes(cat);
    });
  }));

  // Scroll reveal: fade blocks up as they come into view
  const revealEls = document.querySelectorAll('.deliverable-item, .exchange-col, .step, .intro > *, .plusone-inner > *, .about-inner > *');
  if (revealEls.length) {
    const reveal = new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.style.opacity = '1';
      e.target.style.transform = 'translateY(0)';
      reveal.unobserve(e.target);
    }), { threshold: 0.12 });
    revealEls.forEach(el => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(24px)';
      el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
      reveal.observe(el);
    });
  }
})();
