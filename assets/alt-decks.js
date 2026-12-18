/* Ancestor Protocol — Alt decks (classic script, load after data.js).
   The Fluxana-style restyle of all 10 decks, added as separate selectable
   Alt decks alongside the originals: same cards, stats, rules and faction
   mechanic (the faction id is kept, so every engine check still matches),
   only the artwork differs. Alt card art lives in assets/alt-cards/ and
   assets/alt-thumbs/, mirroring cards/ and thumbs/ file for file. */
(function () {
  "use strict";
  if (!window.FACTIONS || window.FACTIONS.some(function (f) { return f.alt; })) return;

  function altPath(p) {
    return String(p).split("?")[0]
      .replace("assets/cards/", "assets/alt-cards/")
      .replace("assets/thumbs/", "assets/alt-thumbs/") + "?v=alt1";
  }

  var originals = window.FACTIONS.slice();
  originals.forEach(function (f) {
    window.FACTIONS.push({
      id: f.id,               /* same id: same faction mechanic everywhere */
      key: f.id + "-alt",
      name: f.name + " (Alt)",
      baseName: f.name,
      alt: true,
      accent: f.accent,
      identity: f.identity + " — Alt deck: same cards, Fluxana-style art",
      comp: f.comp,
      cards: f.cards.map(function (c) {
        var n = {};
        for (var k in c) n[k] = c[k];
        n.img = altPath(c.img);
        n.thumb = altPath(c.thumb);
        n.alt = true;
        return n;
      })
    });
  });
})();
