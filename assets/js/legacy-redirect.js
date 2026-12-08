/*
 * Backwards compatibility for retired DokuWiki addresses.
 *
 * The apps still link through the old DokuWiki host, whose IIS rule turns
 *   doku.php?id=alarm_analysis.reports.stalealarms:stale_alarms
 * into
 *   /wiki/alarm_analysis.reports.stalealarms/stale_alarms.html
 * by replacing `:` with `/` in the id — a blind string transform that knows
 * nothing about our permalinks. DokuWiki namespaces are dot separated, but the
 * converter flattened them into directories, so that address names a path that
 * does not exist here and GitHub Pages answers with the site's 404 page. This
 * script runs there and repairs the address.
 *
 * The rule: in the DIRECTORY part of the path, dots become slashes.
 *
 * Only the directory part is rewritten. `aspentech_ip.21.html` and
 * `connect_to_ip.21.rest_api_via_app_store_connect.html` are real pages with a
 * genuine dot in the name, and some folders under assets/media legitimately
 * have dots; rewriting those would break addresses that already work.
 *
 * The candidate is checked with a HEAD request before redirecting, so a wrong
 * guess ends on an honest 404 instead of bouncing to another dead end. Nothing
 * needs regenerating when pages are added or moved: the rule is applied at
 * request time, so it cannot drift from the content.
 *
 * Lives in a .js file rather than inline in 404.html because the page body goes
 * through kramdown, and a blank line inside a <script> block ends the raw-HTML
 * region and lets the Markdown parser at the JavaScript.
 */
(function () {
  'use strict';

  // The site baseurl (/wiki), taken from this script's own URL so it cannot
  // disagree with _config.yml.
  var BASE = (function () {
    var el = document.currentScript;
    if (!el || !el.src) return '';
    try {
      var p = new URL(el.src, location.href).pathname;
      var i = p.indexOf('/assets/js/');
      return i === -1 ? '' : p.slice(0, i);
    } catch (e) {
      return '';
    }
  })();

  function report(which, asked) {
    var detail = document.getElementById('detail');
    if (detail && asked) {
      detail.hidden = false;
      detail.textContent = asked;
    }
    var note = document.getElementById(which);
    if (note) note.hidden = false;
  }

  // Settle on the plain "not found" message, undoing any "looking for …" hint.
  function giveUp(asked) {
    var legacy = document.getElementById('legacyNote');
    if (legacy) legacy.hidden = true;
    report('plainNote', asked);
  }

  var path = location.pathname;
  if (BASE && path.indexOf(BASE + '/') !== 0) return giveUp(path);

  var rest = path.slice(BASE.length) || '/';
  var cut = rest.lastIndexOf('/');
  var dir = rest.slice(0, cut);
  var leaf = rest.slice(cut);

  // No dots in the directory: there is nothing to infer, leave the 404 alone.
  if (dir.indexOf('.') === -1) return giveUp(path);

  var fixed = dir.replace(/\./g, '/') + leaf;
  if (fixed === rest) return giveUp(path);

  report('legacyNote', BASE + fixed);

  var target = BASE + fixed + location.hash;
  fetch(BASE + fixed, { method: 'HEAD' }).then(
    function (res) {
      if (!res.ok) return giveUp(path);
      // replace(), not assign(): this page never enters history, so Back returns
      // to wherever the link was rather than to another 404.
      location.replace(target);
    },
    function () { giveUp(path); }
  );
})();
