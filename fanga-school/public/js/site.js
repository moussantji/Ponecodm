/* Fanga School — interactions du site public */
(function () {
  'use strict';

  // Menu replié (mobile / tablette)
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('nav-principal');
  if (toggle && nav) {
    var setOpen = function (open) {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    };
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      setOpen(!nav.classList.contains('is-open'));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') setOpen(false);
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !nav.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
    });
    // Retour au menu en ligne si la fenêtre est élargie
    if (window.matchMedia) {
      var mq = window.matchMedia('(min-width: 961px)');
      var onChange = function (ev) { if (ev.matches) setOpen(false); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  // En-tête au défilement
  var header = document.getElementById('site-header');
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Révélation douce au défilement
  var els = document.querySelectorAll('[data-reveal]');
  if ('IntersectionObserver' in window && els.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('reveal-in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
  } else {
    els.forEach(function (el) { el.classList.add('reveal-in'); });
  }

  // Visionneuse d'images
  document.addEventListener('click', function (e) {
    var link = e.target.closest ? e.target.closest('[data-lightbox]') : null;
    if (!link) return;
    e.preventDefault();
    var box = document.createElement('div');
    box.className = 'lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Aperçu de l’image');
    var img = document.createElement('img');
    img.src = link.getAttribute('href');
    var inner = link.querySelector('img');
    img.alt = inner ? inner.alt : '';
    box.appendChild(img);
    box.addEventListener('click', function () { box.remove(); });
    document.body.appendChild(box);
    document.addEventListener('keydown', function esc(ev) {
      if (ev.key === 'Escape') { box.remove(); document.removeEventListener('keydown', esc); }
    });
  });

  // Anti double soumission
  document.querySelectorAll('[data-submit-once]').forEach(function (form) {
    form.addEventListener('submit', function () {
      var btn = form.querySelector('button[type=submit]');
      if (btn) { btn.disabled = true; btn.textContent = 'Envoi en cours…'; }
    });
  });

  // Validation légère côté client (le serveur reste la référence)
  document.querySelectorAll('form[novalidate]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      var valid = true;
      form.querySelectorAll('input[required],select[required],textarea[required]').forEach(function (f) {
        if (f.type === 'file') {
          if (!f.files.length) { valid = false; f.setAttribute('aria-invalid', 'true'); }
          return;
        }
        var v = (f.value || '').trim();
        if (!v) { valid = false; f.setAttribute('aria-invalid', 'true'); }
        else { f.removeAttribute('aria-invalid'); }
        if (f.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(v)) { valid = false; f.setAttribute('aria-invalid', 'true'); }
        if (f.type === 'tel' && v && !/^\+?\d[\d\s.\-]{5,18}\d$/.test(v)) { valid = false; f.setAttribute('aria-invalid', 'true'); }
      });
      form.querySelectorAll('input[type=radio][required]').forEach(function (r) {
        var name = r.name;
        if (!form.querySelector('input[name="' + name + '"]:checked')) {
          valid = false;
          form.querySelectorAll('input[name="' + name + '"]').forEach(function (x) { x.setAttribute('aria-invalid', 'true'); });
        }
      });
      if (!valid) {
        e.preventDefault();
        var first = form.querySelector('[aria-invalid="true"]');
        if (first) first.focus();
      }
    });
  });

  // Vérification de taille avant envoi
  document.querySelectorAll('[data-size-check]').forEach(function (input) {
    input.addEventListener('change', function () {
      var f = input.files[0];
      if (f && f.size > 8 * 1024 * 1024) {
        window.alert('Ce fichier dépasse 8 Mo. Choisissez un fichier plus léger.');
        input.value = '';
      }
    });
  });

  // Copier le numéro de candidature
  document.querySelectorAll('[data-copy]').forEach(function (el) {
    el.style.cursor = 'pointer';
    el.title = 'Cliquer pour copier';
    el.addEventListener('click', function () {
      var text = el.textContent.trim();
      if (navigator.clipboard) navigator.clipboard.writeText(text);
      var old = el.textContent;
      el.textContent = 'Copié ✓';
      setTimeout(function () { el.textContent = old; }, 1200);
    });
  });
})();
