/* Fanga School — administration */
(function () {
  'use strict';
  var burger = document.querySelector('.admin-burger');
  var side = document.getElementById('admin-side');
  if (burger && side) {
    burger.addEventListener('click', function () {
      var open = side.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Confirmation des actions sensibles
  document.querySelectorAll('[data-confirm]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      if (!window.confirm(el.getAttribute('data-confirm'))) {
        e.preventDefault();
        return false;
      }
    });
  });

  // Compteur des textarea
  document.querySelectorAll('textarea[maxlength]').forEach(function (t) {
    var hint = document.createElement('small');
    hint.style.color = '#6F8079';
    hint.style.fontSize = '.75rem';
    function upd() { hint.textContent = t.value.length + ' / ' + t.maxLength + ' caractères'; }
    t.addEventListener('input', upd); upd();
    t.parentNode.appendChild(hint);
  });

  // Aperçu instantané des images choisies
  document.querySelectorAll('input[type=file][data-preview]').forEach(function (input) {
    input.addEventListener('change', function () {
      var target = document.querySelector(input.dataset.preview);
      var f = input.files[0];
      if (target && f && /^image\//.test(f.type)) {
        target.src = URL.createObjectURL(f);
        target.style.display = 'block';
      }
    });
  });

  // Aperçu de l'image de couverture filière
  var coverInput = document.getElementById('cover_image');
  if (coverInput) {
    coverInput.addEventListener('change', function () {
      var f = coverInput.files[0];
      var prev = document.getElementById('cover-preview');
      if (prev && f) { prev.src = URL.createObjectURL(f); prev.hidden = false; }
    });
  }

  // Impression
  document.querySelectorAll('[data-print]').forEach(function (b) {
    b.addEventListener('click', function () { window.print(); });
  });
})();
