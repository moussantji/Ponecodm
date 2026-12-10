'use strict';
/**
 * Rendu avec gabarit explicite : le contenu est d'abord rendu, puis injecté
 * dans la coquille (`body`). Évite une dépendance à un middleware de layouts.
 */
function renderWith(res, layout, view, data = {}, statusCode) {
  if (statusCode) res.status(statusCode);
  res.render(view, data, (err, body) => {
    if (err) {
      console.error('[rendu]', err);
      return res.status(500).send('Erreur de rendu');
    }
    res.render(layout, { ...data, body }, (err2, html) => {
      if (err2) {
        console.error(err2);
        return res.status(500).send('Erreur de rendu');
      }
      res.send(html);
    });
  });
}

module.exports = { renderWith };
