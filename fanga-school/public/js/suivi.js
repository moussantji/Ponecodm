/* Fanga School — formatage simple du formulaire de suivi */
(function () {
  'use strict';
  var ref = document.getElementById('reference');
  var code = document.getElementById('code');
  if (ref) ref.addEventListener('input', function () { ref.value = ref.value.toUpperCase(); });
  if (code) {
    code.addEventListener('input', function () {
      var v = code.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      code.value = v.length > 4 ? v.slice(0, 4) + '-' + v.slice(4) : v;
    });
  }
})();
