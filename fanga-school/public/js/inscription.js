/* Fanga School — téléversement des documents (étape 3) */
(function () {
  'use strict';
  var MAX = 8 * 1024 * 1024;
  var OK_MIME = ['image/jpeg', 'image/png', 'application/pdf'];
  var OK_EXT = ['jpg', 'jpeg', 'png', 'pdf'];

  function humanSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(b / 1024)) + ' Ko'; }

  document.querySelectorAll('[data-doc-input]').forEach(function (input) {
    var card = input.closest('[data-doc-card]');
    var errEl = card.querySelector('[data-doc-error]');
    var stateEl = card.querySelector('[data-doc-state]');
    var labelEl = card.querySelector('[data-dz-label]');
    var sizeEl = card.querySelector('[data-doc-size]');
    var dz = card.querySelector('[data-dropzone]');

    // glisser-déposer
    ['dragenter', 'dragover'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('is-drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('is-drag'); }); });
    dz.addEventListener('drop', function (e) {
      if (e.dataTransfer.files && e.dataTransfer.files.length) {
        input.files = e.dataTransfer.files;
        handle();
      }
    });

    input.addEventListener('change', handle);

    function handle() {
      errEl.textContent = '';
      var f = input.files[0];
      if (!f) return;
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      if (OK_EXT.indexOf(ext) === -1) { errEl.textContent = 'Format non accepté. Utilisez JPG, JPEG, PNG ou PDF.'; input.value = ''; return; }
      if (f.size > MAX) { errEl.textContent = 'Fichier trop volumineux (' + humanSize(f.size) + '). Maximum 8 Mo.'; input.value = ''; return; }
      if (sizeEl) sizeEl.textContent = humanSize(f.size);
      upload(f);
    }

    function upload(file) {
      var body = new FormData();
      body.append('file', file);
      stateEl.textContent = 'Envoi…';
      stateEl.style.background = '#FFF6E2';
      card.classList.remove('is-uploaded');

      fetch(input.dataset.url, { method: 'POST', body: body, credentials: 'same-origin', headers: { 'X-Requested-With': 'fetch' } })
        .then(function (r) { return r.json().catch(function () { throw new Error('Réponse invalide du serveur.'); }); })
        .then(function (data) {
          if (!data.ok) throw new Error(data.error || 'Téléversement impossible.');
          card.classList.add('is-uploaded');
          stateEl.textContent = 'Envoyé';
          stateEl.style.background = '';
          if (labelEl) labelEl.textContent = data.name || file.name;
          // ajoute le bouton de prévisualisation si absent
          var actions = card.querySelector('.doc-actions');
          if (actions && !actions.querySelector('a[href^="/inscription/apercu"]')) {
            var old = actions.querySelector('span.muted');
            if (old && old.hasAttribute('data-doc-size')) old.remove();
            var a = document.createElement('a');
            a.className = 'btn btn-ghost btn-sm';
            a.target = '_blank'; a.rel = 'noopener';
            a.textContent = 'Prévisualiser';
            actions.insertBefore(a, actions.firstChild);
            a.href = '#';
            a.dataset.pending = '1';
          }
        })
        .catch(function (err) {
          stateEl.textContent = 'Échec';
          stateEl.style.background = '#FDECEA';
          errEl.textContent = err.message;
          input.value = '';
        });
    }
  });
})();
