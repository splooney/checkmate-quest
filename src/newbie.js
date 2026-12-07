/* Beginner-style move choice for the earliest opponents.
   A true newbie doesn't calculate: they grab pieces, give checks because checks feel strong,
   shuffle pieces around, and often miss a mate in one. Classic script; also loads in Node. */
(function () {
  const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
  // g: a Chess instance (side to move = the newbie). Returns one of g.moves().
  function newbieMove(g, rnd) {
    rnd = rnd || Math.random;
    const ms = g.moves();
    if (!ms.length) return null;
    const mates = ms.filter((m) => m.flags.mate);
    if (mates.length && rnd() < 0.35) return pick(mates, rnd);       // usually misses mate in one
    const caps = ms.filter((m) => m.flags.capture);
    if (caps.length && rnd() < 0.5) return pick(caps, rnd);          // grabs anything, defended or not
    const checks = ms.filter((m) => m.flags.check);
    if (checks.length && rnd() < 0.25) return pick(checks, rnd);     // "check is always good!"
    // otherwise an aimless move; kings wander less, pawns and pieces move most
    const w = ms.map((m) => (m.piece === 'k' ? 0.25 : m.piece === 'p' ? 1.2 : 1));
    let t = rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ms.length; i++) { t -= w[i]; if (t <= 0) return ms[i]; }
    return ms[ms.length - 1];
  }
  // Rating -> how the opponent plays. Below ~900 a share of moves are beginner moves (above);
  // the rest come from the engine at a skill and think time that rise with rating.
  function eloStrength(elo) {
    const weak = Math.max(0, Math.min(0.9, (900 - elo) / 700));
    const skill = Math.max(0, Math.min(20, Math.round((elo - 200) / 120)));
    const timeMs = Math.round(Math.max(250, Math.min(4000, 250 + (elo - 800) * 1.2)));
    return { weak, skill, timeMs };
  }
  globalThis.newbieMove = newbieMove;
  globalThis.eloStrength = eloStrength;
  if (typeof module !== 'undefined') module.exports = { newbieMove, eloStrength };
})();
