/* On-demand MedVibe "coming soon" panel. Loaded only after [data-cj-medvibe-open] is tapped. */
(function () {
  var SITE = 'https://www.medvibe.ca/';
  try {
    var C = window.CALM_JOINTS || {};
    if (C.md && C.md.siteUrl) SITE = C.md.siteUrl;
  } catch (e) {}

  var dlg = null;
  var opener = null;
  var styleAdded = false;
  var CSS = [
    '.cj-mvp{padding:0;border:0;background:transparent;max-width:min(28rem,calc(100vw - 24px));width:100%;}',
    '.cj-mvp::backdrop{background:rgba(11,37,69,.45);}',
    '.cj-mvp-card{background:#fff;border-radius:16px;border:1px solid #E6ECE8;box-shadow:0 16px 40px rgba(11,37,69,.18);padding:1.25rem 1.35rem 1.35rem;color:#0B1D16;font-family:"DM Sans",system-ui,sans-serif;}',
    '.cj-mvp-x{float:right;width:40px;height:40px;margin:-.4rem -.4rem 0 0;border:0;border-radius:50%;background:#f4f7f6;color:#0B2545;font-size:1.4rem;line-height:1;cursor:pointer;}',
    '.cj-mvp-x:focus-visible,.cj-mvp-go:focus-visible{outline:3px solid #0A7A70;outline-offset:2px;}',
    '.cj-mvp-k{font-size:.7rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#0A7A70;margin:0 0 .35rem;}',
    '.cj-mvp-card h2{font-family:Fraunces,Georgia,serif;font-size:1.35rem;font-weight:500;color:#0B2545;margin:0 0 .6rem;letter-spacing:-.02em;line-height:1.25;}',
    '.cj-mvp-card p{margin:0 0 1.1rem;color:#5B6E80;font-size:.95rem;line-height:1.45;}',
    '.cj-mvp-go{display:inline-block;background:#0B2545;color:#fff;font-weight:600;border-radius:10px;padding:.75rem 1.1rem;text-decoration:none;}',
    '.cj-mvp-go:hover{background:#081c33;}',
    '@media (max-width:640px){.cj-mvp{max-width:100vw;margin:auto 0 0;}.cj-mvp-card{border-radius:16px 16px 0 0;}}'
  ].join('');

  function build() {
    if (dlg) return dlg;
    if (!styleAdded) {
      var st = document.createElement('style');
      st.setAttribute('data-cj-mvp', '');
      st.textContent = CSS;
      document.head.appendChild(st);
      styleAdded = true;
    }
    dlg = document.createElement('dialog');
    dlg.id = 'cj-md-panel';
    dlg.className = 'cj-mvp';
    dlg.setAttribute('aria-labelledby', 'cj-md-panel-title');
    dlg.innerHTML =
      '<div class="cj-mvp-card">' +
        '<button class="cj-mvp-x" type="button" data-cj-mvp-close aria-label="Close">&times;</button>' +
        '<p class="cj-mvp-k">Doctor visit</p>' +
        '<h2 id="cj-md-panel-title">Coming soon, powered by MedVibe</h2>' +
        '<p>Doctor visits on Calm Joints are coming soon, powered by MedVibe. We\u2019ll share a booking path here when it\u2019s ready.</p>' +
        '<a class="cj-mvp-go" href="' + SITE + '" target="_blank" rel="noopener noreferrer" data-cj-event="medvibe-outbound" data-cj-medvibe-outbound>Visit MedVibe</a>' +
      '</div>';
    document.body.appendChild(dlg);
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) close();
    });
    dlg.addEventListener('close', function () {
      if (opener) {
        opener.setAttribute('aria-expanded', 'false');
        try { opener.focus(); } catch (err) {}
      }
    });
    dlg.querySelector('[data-cj-mvp-close]').addEventListener('click', close);
    return dlg;
  }

  function open(btn) {
    opener = btn || document.activeElement;
    build();
    syncExpanded(true);
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    var closeBtn = dlg.querySelector('[data-cj-mvp-close]');
    if (closeBtn) closeBtn.focus();
  }

  function syncExpanded(on) {
    if (opener && opener.setAttribute) opener.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  function close() {
    if (!dlg) return;
    syncExpanded(false);
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
  }

  window.__cjMedvibePanel = { open: open, close: close };
})();
