/* cangwu的小博客 · 交互脚本（无依赖） */
(function () {
  'use strict';

  var root = document.documentElement;
  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ---------- 主题切换 ---------- */
  var STORAGE_KEY = 'theme';
  function currentTheme() {
    if (root.dataset.theme === 'dark' || root.dataset.theme === 'light') return root.dataset.theme;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function applyTheme(theme) {
    root.dataset.theme = theme;
    try { localStorage.setItem(STORAGE_KEY, theme); } catch (e) {}
    syncGiscus(theme);
    syncBadges(theme);
    try { document.dispatchEvent(new CustomEvent('site:theme', { detail: theme })); } catch (e) {}
  }
  var themeBtn = $('#theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });
  }

  /* ---------- 页脚徽章跟随站点主题 ---------- */
  function syncBadges(theme) {
    var list = document.querySelectorAll('img[data-light][data-dark]');
    for (var i = 0; i < list.length; i++) {
      var next = theme === 'dark' ? list[i].getAttribute('data-dark') : list[i].getAttribute('data-light');
      if (next && list[i].getAttribute('src') !== next) list[i].setAttribute('src', next);
    }
  }
  syncBadges(currentTheme());

  /* ---------- 评论框跟随站点主题 ---------- */
  function syncGiscus(theme) {
    var frame = document.querySelector('iframe.giscus-frame');
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage(
      { giscus: { setConfig: { theme: theme === 'dark' ? 'dark' : 'light' } } },
      'https://giscus.app'
    );
  }
  var giscusFrame = document.querySelector('iframe.giscus-frame');
  if (giscusFrame) {
    giscusFrame.addEventListener('load', function () { syncGiscus(currentTheme()); });
  }

  /* ---------- 移动端菜单 ---------- */
  var menuBtn = $('#menu-toggle');
  var nav = $('#site-nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var open = nav.classList.toggle('is-open');
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        nav.classList.remove('is-open');
        menuBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------- 顶栏阴影 / 阅读进度 / 回到顶部 ---------- */
  var header = $('#site-header');
  var progress = $('#reading-progress');
  var toTop = $('#to-top');
  var post = $('.post-body');

  function onScroll() {
    var y = window.scrollY || document.documentElement.scrollTop;
    if (header) header.classList.toggle('is-stuck', y > 4);
    if (toTop) toTop.classList.toggle('is-visible', y > 520);
    if (progress && post) {
      var start = post.getBoundingClientRect().top + y - 120;
      var total = post.offsetHeight - window.innerHeight + 200;
      var pct = total > 0 ? ((y - start) / total) * 100 : 0;
      progress.style.width = Math.min(100, Math.max(0, pct)) + '%';
    }
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { onScroll(); ticking = false; });
  }, { passive: true });
  onScroll();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- 代码复制 ---------- */
  $$('.code-block').forEach(function (block) {
    var btn = $('.copy-btn', block);
    var code = $('pre code', block);
    if (!btn || !code) return;
    btn.addEventListener('click', function () {
      var text = code.textContent || '';
      var done = function () {
        btn.textContent = '已复制';
        btn.classList.add('is-done');
        setTimeout(function () {
          btn.textContent = '复制';
          btn.classList.remove('is-done');
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fallback);
      } else {
        fallback();
      }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(ta);
      }
    });
  });

  /* ---------- 目录高亮 ---------- */
  var tocLinks = $$('.toc a');
  if (tocLinks.length) {
    var map = {};
    tocLinks.forEach(function (a) {
      var id = decodeURIComponent(a.getAttribute('href').slice(1));
      map[id] = a;
    });
    var headings = $$('.post-body h2[id], .post-body h3[id]');
    var visible = null;
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) visible = entry.target.id;
      });
      var active = null;
      for (var i = headings.length - 1; i >= 0; i--) {
        if (headings[i].getBoundingClientRect().top < 140) { active = headings[i].id; break; }
      }
      if (!active) active = visible;
      tocLinks.forEach(function (a) { a.classList.remove('is-active'); });
      if (active && map[active]) map[active].classList.add('is-active');
    }, { rootMargin: '0px 0px -70% 0px', threshold: 0 });
    headings.forEach(function (h) { obs.observe(h); });
  }

  /* ---------- 搜索 ---------- */
  var modal = $('#search-modal');
  var input = $('#search-input');
  var results = $('#search-results');
  var hint = $('#search-hint');
  var openBtn = $('#search-open');
  var indexPromise = null;
  var focused = -1;

  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch('/search.json').then(function (r) { return r.json(); }).catch(function () { return []; });
    }
    return indexPromise;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function highlight(text, q) {
    var safe = escapeHtml(text);
    if (!q) return safe;
    try {
      return safe.replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>');
    } catch (e) { return safe; }
  }

  function openSearch() {
    if (!modal) return;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    input.value = '';
    results.innerHTML = '';
    hint.textContent = '输入关键词开始搜索，Esc 关闭';
    input.focus();
    loadIndex();
  }
  function closeSearch() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
    if (openBtn) openBtn.focus();
  }

  function renderResults(list, q) {
    focused = -1;
    results.innerHTML = list
      .map(function (p, i) {
        return '<li><a href="' + p.url + '" data-i="' + i + '">' +
          '<span class="r-title">' + highlight(p.title, q) + '</span>' +
          '<span class="r-meta">' + escapeHtml(p.date) + (p.tags && p.tags.length ? ' · ' + escapeHtml(p.tags.join(' / ')) : '') + '</span>' +
          '</a></li>';
      })
      .join('');
    hint.textContent = list.length ? '共 ' + list.length + ' 条结果 · ↑↓ 选择 · Enter 打开' : '没有找到相关文章，换个词试试';
  }

  function runSearch(q) {
    q = q.trim();
    if (!q) { results.innerHTML = ''; hint.textContent = '输入关键词开始搜索，Esc 关闭'; return; }
    loadIndex().then(function (data) {
      var lower = q.toLowerCase();
      var hits = data
        .map(function (p) {
          var hay = (p.title + ' ' + (p.tags || []).join(' ') + ' ' + p.excerpt + ' ' + p.text).toLowerCase();
          var score = 0;
          if (p.title.toLowerCase().indexOf(lower) > -1) score += 10;
          if ((p.tags || []).join(' ').toLowerCase().indexOf(lower) > -1) score += 4;
          if (hay.indexOf(lower) > -1) score += 1;
          return { p: p, score: score };
        })
        .filter(function (x) { return x.score > 0; })
        .sort(function (a, b) { return b.score - a.score || (a.p.date < b.p.date ? 1 : -1); })
        .slice(0, 20)
        .map(function (x) { return x.p; });
      renderResults(hits, q);
    });
  }

  if (openBtn) openBtn.addEventListener('click', openSearch);
  $$('[data-close-search]').forEach(function (el) { el.addEventListener('click', closeSearch); });
  if (input) {
    var timer;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      var v = input.value;
      timer = setTimeout(function () { runSearch(v); }, 90);
    });
    input.addEventListener('keydown', function (e) {
      var links = $$('.search-results a');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!links.length) return;
        focused = (focused + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
        links.forEach(function (a) { a.classList.remove('is-focused'); });
        links[focused].classList.add('is-focused');
        links[focused].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        var target = links[focused] || links[0];
        if (target) { e.preventDefault(); window.location.href = target.getAttribute('href'); }
      }
    });
  }

  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
    if (e.key === 'Escape' && modal && !modal.hidden) { closeSearch(); return; }
    if (e.key === '/' && !typing && modal && modal.hidden) {
      e.preventDefault();
      openSearch();
    }
  });

  /* ---------- 北京时间 ---------- */
  (function clock() {
    var el = document.getElementById('clock-time');
    if (!el) return;
    var fmt = null;
    try {
      fmt = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch (e) {}

    function pad(n) { return (n < 10 ? '0' : '') + n; }

    function tick() {
      if (fmt) {
        el.textContent = fmt.format(new Date());
      } else {
        // 环境不支持时区参数时退化成本地时间 + 时差补偿
        var d = new Date(Date.now() + (new Date().getTimezoneOffset() + 480) * 60000);
        el.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
      }
      setTimeout(tick, 1000 - (Date.now() % 1000));
    }
    tick();
  })();

  /* ---------- 鼠标拖尾 ---------- */
  (function mouseTrail() {
    var fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || reduce) return;

    var canvas = document.createElement('canvas');
    canvas.id = 'mouse-trail';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    // 拖尾只是装饰，分辨率压低一点，肉眼几乎看不出差别
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var dots = [];
    var color = [15, 118, 110];
    var lastSpawn = 0;
    var running = false;

    function readColor() {
      var v = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      var m = v.match(/^#?([0-9a-f]{6})$/i);
      if (m) {
        var n = parseInt(m[1], 16);
        color = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
    }
    readColor();
    document.addEventListener('site:theme', readColor);

    function resize() {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = window.innerWidth + 'px';
      canvas.style.height = window.innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    var prev = 0;
    function frame(now) {
      var dt = Math.min(50, now - prev);
      prev = now;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (var i = dots.length - 1; i >= 0; i--) {
        var d = dots[i];
        d.life -= dt / 700;
        if (d.life <= 0) { dots.splice(i, 1); continue; }
        d.x += d.vx * dt * 0.06;
        d.y += d.vy * dt * 0.06;
        var a = d.life * d.life;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * d.life, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + (a * 0.62).toFixed(3) + ')';
        ctx.fill();
      }
      // 没有粒子就停掉动画循环，别让空转占着 CPU
      if (dots.length) requestAnimationFrame(frame);
      else { running = false; ctx.clearRect(0, 0, window.innerWidth, window.innerHeight); }
    }

    function kick() {
      if (running) return;
      running = true;
      prev = performance.now();
      requestAnimationFrame(frame);
    }

    function spawn(x, y) {
      if (dots.length >= 60) return;
      dots.push({
        x: x,
        y: y,
        r: 1.8 + Math.random() * 2.4,
        life: 1,
        vx: (Math.random() - 0.5) * 0.22,
        vy: (Math.random() - 0.5) * 0.22 - 0.1
      });
    }

    document.addEventListener('mousemove', function (e) {
      var now = performance.now();
      if (now - lastSpawn < 22) return;
      lastSpawn = now;
      spawn(e.clientX, e.clientY);
      kick();
    }, { passive: true });
  })();

  /* ---------- 2D / 3D 视图切换 ---------- */
  (function viewMode() {
    var grid = document.querySelector('.post-grid');
    var toggle = document.getElementById('view-toggle');
    if (!grid || !toggle) return;

    var cards = Array.prototype.slice.call(grid.querySelectorAll('.post-card'));
    if (cards.length < 2) { toggle.hidden = true; return; }

    var KEY = 'view3d';
    var RING = 620;
    var STEP = 360 / cards.length;
    var current = 0;
    var on = false;

    var ring = document.createElement('div');
    ring.className = 'ring3d';
    ring.setAttribute('tabindex', '0');
    ring.setAttribute('role', 'group');
    ring.setAttribute('aria-label', '文章列表，可用左右方向键旋转');
    grid.appendChild(ring);
    cards.forEach(function (c) { ring.appendChild(c); });

    // 3D 模式下叠一层 HUD：四角框、扫描线、底部状态条
    var hud = document.createElement('div');
    hud.className = 'hud3d';
    hud.setAttribute('aria-hidden', 'true');
    hud.innerHTML =
      '<i class="hud-corner tl"></i><i class="hud-corner tr"></i>' +
      '<i class="hud-corner bl"></i><i class="hud-corner br"></i>' +
      '<i class="hud-scan"></i>' +
      '<div class="hud-bar">' +
      '<span class="hud-live">RING ACTIVE</span>' +
      '<span class="hud-count">' + cards.length + ' POSTS</span>' +
      '<span class="hud-tip">滚轮 / 拖动 / ← → 旋转，点正面那张打开</span>' +
      '<span class="hud-time">--:--:--</span>' +
      '</div>';
    hud.hidden = true;
    grid.parentNode.insertBefore(hud, grid.nextSibling);

    var hudTime = hud.querySelector('.hud-time');
    var hudTimer = null;
    function tickClock() {
      if (!hudTime) return;
      var d = new Date();
      hudTime.textContent = ('0' + d.getHours()).slice(-2) + ':' +
        ('0' + d.getMinutes()).slice(-2) + ':' + ('0' + d.getSeconds()).slice(-2);
    }

    function layout() {
      cards.forEach(function (card, i) {
        var a = (i - current) * STEP;
        var norm = ((a % 360) + 540) % 360 - 180;
        var back = Math.abs(norm) > 100;
        card.style.transform =
          'translateY(-50%) rotateY(' + a + 'deg) translateZ(' + RING + 'px) rotateY(' + -a + 'deg)';
        card.style.opacity = back ? '0.22' : (1 - Math.min(Math.abs(norm) / 140, 1) * 0.5).toFixed(2);
        card.style.filter = back ? 'saturate(0.35) brightness(0.8)' : 'none';
        card.style.zIndex = String(120 - Math.round(Math.abs(norm)));
        card.style.pointerEvents = back ? 'none' : 'auto';
      });
    }

    function step(dir) {
      current = (current + dir + cards.length) % cards.length;
      layout();
    }

    // 点侧面的卡片先把它转到正面，点正面的才进文章
    grid.addEventListener('click', function (e) {
      if (!on) return;
      var card = e.target && e.target.closest ? e.target.closest('.post-card') : null;
      if (!card) return;
      var idx = cards.indexOf(card);
      if (idx !== -1 && idx !== current) {
        e.preventDefault();
        current = idx;
        layout();
      }
    }, true);

    var wheelLock = 0;
    grid.addEventListener('wheel', function (e) {
      if (!on) return;
      var d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(d) < 12) return;
      e.preventDefault();
      var t = Date.now();
      if (t - wheelLock < 260) return;
      wheelLock = t;
      step(d > 0 ? 1 : -1);
    }, { passive: false });

    var dragX = 0;
    var dragging = false;
    grid.addEventListener('pointerdown', function (e) {
      if (!on || e.button !== 0) return;
      dragging = true;
      dragX = e.clientX;
    });
    window.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - dragX;
      if (Math.abs(dx) > 70) {
        step(dx < 0 ? 1 : -1);
        dragX = e.clientX;
      }
    });
    window.addEventListener('pointerup', function () { dragging = false; });

    grid.addEventListener('keydown', function (e) {
      if (!on) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });

    // 轻微的鼠标视差，让整面墙跟着动
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    grid.addEventListener('pointermove', function (e) {
      if (!on || reduceMotion) return;
      var r = grid.getBoundingClientRect();
      var rx = ((e.clientY - r.top) / r.height - 0.5) * -7;
      var ry = ((e.clientX - r.left) / r.width - 0.5) * 9;
      ring.style.transform =
        'translateZ(-' + RING + 'px) rotateX(' + rx.toFixed(2) + 'deg) rotateY(' + ry.toFixed(2) + 'deg)';
    }, { passive: true });

    grid.addEventListener('pointerleave', function () {
      if (!on) return;
      ring.style.transform = 'translateZ(-' + RING + 'px)';
    });

    function setView(want, persist) {
      on = want;
      document.documentElement.dataset.view = on ? '3d' : '2d';
      grid.classList.toggle('is-3d', on);
      hud.hidden = !on;
      if (on) {
        tickClock();
        if (!hudTimer) hudTimer = setInterval(tickClock, 1000);
      } else if (hudTimer) {
        clearInterval(hudTimer);
        hudTimer = null;
      }
      toggle.setAttribute('aria-pressed', on ? 'true' : 'false');
      toggle.setAttribute('aria-label', on ? '切换到 2D 视图' : '切换到 3D 视图');
      toggle.title = on ? '切回 2D' : '切换到 3D';
      var tag = toggle.querySelector('.view-tag');
      if (tag) tag.textContent = on ? '2D' : '3D';
      if (on) {
        ring.style.transform = 'translateZ(-' + RING + 'px)';
        layout();
      } else {
        ring.style.transform = '';
        cards.forEach(function (c) {
          c.style.transform = '';
          c.style.opacity = '';
          c.style.filter = '';
          c.style.zIndex = '';
          c.style.pointerEvents = '';
          c.style.marginTop = '';
        });
      }
      if (persist) {
        try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (err) {}
      }
    }

    toggle.addEventListener('click', function () { setView(!on, true); });

    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (err) {}
    if (saved === '1' && window.matchMedia('(min-width: 1024px)').matches) setView(true, false);
  })();

  /* ---------- 页面进出动画 ---------- */
  (function pageFx() {
    var rootEl = document.documentElement;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    requestAnimationFrame(function () {
      rootEl.classList.add('fx-enter');
      setTimeout(function () { rootEl.classList.remove('fx-enter'); }, 900);
    });

    var leaving = false;

    // 从 bfcache 回来时把残留状态清干净，否则整页会是透明的
    window.addEventListener('pageshow', function () {
      leaving = false;
      rootEl.classList.remove('fx-enter', 'fx-leave', 'fx-leave-3d');
      if (document.getAnimations) {
        document.getAnimations().forEach(function (a) { a.cancel(); });
      }
    });

    document.addEventListener('click', function (e) {
      if (leaving || e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      if (a.target && a.target !== '_self') return;
      if (a.origin !== location.origin) return;
      var href = a.getAttribute('href') || '';
      if (!href || href.charAt(0) === '#' || href.indexOf('mailto:') === 0) return;

      leaving = true;
      e.preventDefault();

      var isBack = a.hasAttribute('data-back');
      var go = function () {
        if (isBack && document.referrer && document.referrer.indexOf(location.origin) === 0 && history.length > 1) {
          history.back();
        } else {
          location.href = a.href;
        }
      };

      // 用 Web Animations 直接驱动，不依赖 class 与样式表时序，保证一定看得到
      var target = a.classList.contains('post-card')
        ? document.querySelector('.post-grid.is-3d')
        : document.getElementById('main');

      if (rootEl.dataset.view === '3d' && target && target.animate) {
        target.animate(
          [
            { opacity: 1, transform: 'none', filter: 'none' },
            { opacity: 0, transform: 'scale(1.12)', filter: 'blur(10px)' }
          ],
          { duration: 330, easing: 'ease-in', fill: 'forwards' }
        );
        setTimeout(go, 350);
        return;
      }

      if (target && target.animate) {
        target.animate(
          [
            { opacity: 1, transform: 'none', filter: 'none' },
            { opacity: 0, transform: 'translateY(-26px) scale(0.985)', filter: 'blur(3px)' }
          ],
          { duration: 320, easing: 'cubic-bezier(0.4,0,0.9,0.4)', fill: 'forwards' }
        );
        setTimeout(go, 340);
        return;
      }

      rootEl.classList.add('fx-leave');
      setTimeout(go, 380);
    });
  })();

  // 从 bfcache 回来时把残留的过渡状态清掉
  window.addEventListener('pageshow', function () {
    document.documentElement.classList.remove('fx-enter', 'fx-leave', 'fx-leave-3d');
  });
})();
