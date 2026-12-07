/* Auto-rotating showcase of published Ontario physios on the booking hero. */
(function () {
  var ROOT_ID = 'physio-swivel';
  var INTERVAL = 3000;
  var BOOK = 'https://www.scalehealth.ca/calmjoints/portal';
  var root = document.getElementById(ROOT_ID);
  if (!root) return;

  var reduced = false;
  try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  function el(tag, cls, attrs) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (attrs) for (var k in attrs) if (attrs[k] != null) node.setAttribute(k, attrs[k]);
    return node;
  }

  function render(list) {
    root.innerHTML = '';
    var kicker = el('p', 'ps-k');
    kicker.textContent = 'Physiotherapists you can book';
    var viewport = el('div', 'ps-viewport');
    viewport.setAttribute('tabindex', '0');
    viewport.setAttribute('aria-roledescription', 'carousel');
    viewport.setAttribute('aria-label', 'Physiotherapists you can book');
    var track = el('ul', 'ps-track');
    track.setAttribute('role', 'list');
    var dots = el('div', 'ps-dots');
    dots.setAttribute('role', 'tablist');
    dots.setAttribute('aria-label', 'Choose a physiotherapist');
    var rail = el('div', 'ps-rail');
    rail.setAttribute('aria-hidden', 'true');

    list.forEach(function (p, i) {
      var item = el('li', 'ps-card' + (i === 0 ? ' is-on' : ''));
      item.setAttribute('data-i', String(i));
      if (i !== 0) item.setAttribute('aria-hidden', 'true');
      // Clicking the person (photo or name) books too, same as the Book button.
      var photo = el('a', 'ps-photo', { href: BOOK, 'data-book': '', 'data-book-src': 'home-physio', tabindex: '-1', 'aria-hidden': 'true' });
      var img = el('img', '', {
        alt: p.alt || ('Portrait of ' + p.fullName),
        width: '640',
        height: '800',
        decoding: 'async',
        loading: i === 0 ? 'eager' : 'lazy',
      });
      if (i === 0) img.setAttribute('fetchpriority', 'low');
      if (p.photo2x && p.photo2x !== p.photo) {
        img.srcset = p.photo + ' 640w, ' + p.photo2x + ' 960w';
        img.sizes = '(min-width: 720px) 280px, 92vw';
      }
      img.src = p.photo;
      photo.appendChild(img);
      var meta = el('div', 'ps-meta');
      var name = el('strong', 'ps-name');
      var nameLink = el('a', 'ps-name-link', { href: BOOK, 'data-book': '', 'data-book-src': 'home-physio' });
      nameLink.textContent = p.name || p.fullName;
      name.appendChild(nameLink);
      var cred = el('span', 'ps-cred');
      cred.textContent = (p.title || 'Physiotherapist') + (p.region ? ' · ' + p.region : '');
      meta.appendChild(name);
      meta.appendChild(cred);
      if (p.tags && p.tags.length) {
        var tags = el('ul', 'ps-tags');
        p.tags.forEach(function (t) {
          var li = el('li');
          li.textContent = t;
          tags.appendChild(li);
        });
        meta.appendChild(tags);
      }
      var book = el('a', 'ps-book', {
        href: BOOK,
        'data-book': '',
        'data-book-src': 'home-physio',
      });
      book.textContent = 'Book a visit';
      book.setAttribute('aria-label', 'Book a visit with a registered Ontario physiotherapist');
      meta.appendChild(book);
      item.appendChild(photo);
      item.appendChild(meta);
      track.appendChild(item);

      var dot = el('button', 'ps-dot' + (i === 0 ? ' is-on' : ''), { type: 'button', 'aria-label': 'Show ' + (p.fullName || p.name) });
      if (i === 0) dot.setAttribute('aria-current', 'true');
      dot.setAttribute('data-i', String(i));
      dots.appendChild(dot);

      var face = el('button', 'ps-face' + (i === 0 ? ' is-on' : ''), { type: 'button', 'aria-label': p.fullName || p.name });
      face.setAttribute('data-i', String(i));
      var thumb = el('img', '', { alt: '', width: '44', height: '44', decoding: 'async', loading: i < 4 ? 'eager' : 'lazy' });
      thumb.src = p.photo;
      face.appendChild(thumb);
      rail.appendChild(face);
    });

    var note = el('p', 'ps-note');
    note.textContent = 'When you book, you’ll see an available registered Ontario physiotherapist — one of the people here, or another member of the team.';

    viewport.appendChild(track);
    root.appendChild(kicker);
    root.appendChild(viewport);
    root.appendChild(dots);
    root.appendChild(rail);
    root.appendChild(note);
    root.removeAttribute('hidden');
    root.setAttribute('data-ready', '1');

    if (window.CJBindBookLinks) window.CJBindBookLinks(root);
    wire(root, list.length);
  }

  function wire(root, n) {
    if (n < 1) return;
    var cards = root.querySelectorAll('.ps-card');
    var dots = root.querySelectorAll('.ps-dot');
    var faces = root.querySelectorAll('.ps-face');
    var viewport = root.querySelector('.ps-viewport');
    var i = 0;
    var timer = null;
    var hovering = false;

    function show(next) {
      if (!n) return;
      i = (next + n) % n;
      for (var k = 0; k < n; k++) {
        var on = k === i;
        cards[k].classList.toggle('is-on', on);
        if (on) cards[k].removeAttribute('aria-hidden');
        else cards[k].setAttribute('aria-hidden', 'true');
        dots[k].classList.toggle('is-on', on);
        if (on) dots[k].setAttribute('aria-current', 'true');
        else dots[k].removeAttribute('aria-current');
        faces[k].classList.toggle('is-on', on);
      }
      var rail = root.querySelector('.ps-rail');
      var face = faces[i];
      if (rail && face) {
        var mid = face.offsetLeft + face.offsetWidth / 2;
        var left = mid - rail.clientWidth / 2;
        try {
          rail.scrollTo({ left: Math.max(0, left), behavior: reduced ? 'auto' : 'smooth' });
        } catch (e) {
          rail.scrollLeft = Math.max(0, left);
        }
      }
    }

    function play() {
      stop();
      if (reduced || hovering || n < 2 || document.hidden) return;
      timer = setInterval(function () { show(i + 1); }, INTERVAL);
    }
    function stop() {
      if (timer) { clearInterval(timer); timer = null; }
    }

    function go(next) {
      show(next);
      play();
    }

    dots.forEach(function (btn) {
      btn.addEventListener('click', function () { go(parseInt(btn.getAttribute('data-i'), 10)); });
    });
    faces.forEach(function (btn) {
      btn.addEventListener('click', function () { go(parseInt(btn.getAttribute('data-i'), 10)); });
    });

    root.addEventListener('mouseenter', function () { hovering = true; stop(); });
    root.addEventListener('mouseleave', function () { hovering = false; play(); });
    root.addEventListener('focusin', function () { hovering = true; stop(); });
    root.addEventListener('focusout', function (e) {
      if (root.contains(e.relatedTarget)) return;
      hovering = false; play();
    });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else play(); });

    if (viewport) {
      viewport.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
      });
      var startX = 0, startY = 0, tracking = false;
      viewport.addEventListener('touchstart', function (e) {
        if (!e.changedTouches || !e.changedTouches[0]) return;
        tracking = true;
        startX = e.changedTouches[0].clientX;
        startY = e.changedTouches[0].clientY;
        stop();
      }, { passive: true });
      viewport.addEventListener('touchend', function (e) {
        if (!tracking || !e.changedTouches || !e.changedTouches[0]) return;
        tracking = false;
        var dx = e.changedTouches[0].clientX - startX;
        var dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(i + (dx < 0 ? 1 : -1));
        else play();
      }, { passive: true });
    }
    play();
  }

  function boot(data) {
    var list = data && Array.isArray(data.physios) ? data.physios.filter(function (p) {
      return p && (p.photo || p.photo2x) && (p.name || p.fullName);
    }) : [];
    if (!list.length) return;
    render(list);
  }

  fetch('/api/physio-roster', { credentials: 'same-origin' }).then(function (r) {
    if (!r.ok) throw new Error('roster');
    return r.json();
  }).then(boot).catch(function () {
    // Leave the hero as it is if the roster cannot be loaded.
  });
})();
