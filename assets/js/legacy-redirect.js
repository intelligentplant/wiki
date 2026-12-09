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
 * The candidate is checked with a HEAD request before redirecting, so a wrong
 * guess ends on an honest 404 instead of bouncing to another dead end.
 *
 * Only the directory part is rewritten. `aspentech_ip.21.html` and
 * `connect_to_ip.21.rest_api_via_app_store_connect.html` are real pages with a
 * genuine dot in the name, and some folders under assets/media legitimately
 * have dots; rewriting those would break addresses that already work. A dotted
 * page name therefore never reaches the 404 handler, and if one ever did the
 * address is left alone rather than guessed at.
 *
 * DokuWiki treated page names case-insensitively and this host does not, so an
 * address that merely differs in case is retried lowercased too, whether or not
 * it had dots to repair.
 *
 * Nothing needs regenerating when pages are added or moved: the rule is applied
 * at request time, so it cannot drift from the content.
 *
 * Lives in a .js file rather than inline in 404.html so no Markdown or HTML
 * minifier can get at the script body. Jekyll does not run the Markdown
 * converter over an .html page — 404.html gets Liquid only, like every other
 * .html file here — so the separation is about the minifier, not the converter.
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

  var asked = location.pathname;

  // One paragraph, three states, written by this script: neutral while the check
  // is in flight, then either the plain "no page here" or the DokuWiki
  // explanation. Staged in the page rather than as static text so the reader is
  // never shown a failure before the answer arrives.
  function writeNote(text) {
    var note = document.getElementById('note');
    if (note) {
      note.hidden = false;
      note.textContent = text;
    }
  }

  // Shown while the check is in flight. Deliberately neutral: on a slow
  // connection the reader should not see an error before the page they wanted
  // turns up.
  function searching() {
    writeNote('Looking for the new address…');
  }

  // Settle on a message once the answer is known. `legacy` picks the wording: the
  // DokuWiki explanation is the more informative of the two and is kept for a
  // failure that happened after the address had been worked out, so the reader
  // still learns the link came from the old wiki and the detail line says what
  // could not be resolved.
  function settle(legacy) {
    writeNote(legacy
      ? 'This address came from the old DokuWiki, and we could not work out which' +
        ' page it belongs to now. The page may have been renamed or removed.'
      : 'There is no page at this address. It may have been renamed or removed.');
    var d = document.getElementById('detail');
    if (d) {
      d.hidden = false;
      d.textContent = asked;
    }
  }

  var path = location.pathname;
  var outside = !!(BASE && path.indexOf(BASE + '/') !== 0);
  var rest = outside ? '' : path.slice(BASE.length) || '/';

  var cut = rest.lastIndexOf('/');
  var dir = rest.slice(0, cut);
  var leaf = rest.slice(cut);

  // Is this address one the converter could have produced, and if so what should
  // it have been? `legacy` also decides the wording if nothing resolves.
  var legacy = false;
  var fixed = '';

  if (!outside && dir.indexOf('.') !== -1) {
    // The folders are dotted: the id had `:` inside it. The last segment may be
    // dotted as well — the namespace's final part, with the real page name
    // appended as the directory — and those dots belong to the same flattened
    // namespace.
    legacy = true;
    fixed = dir.replace(/\./g, '/') + leaf;
  }

  // DokuWiki matched page names without regard to case and this host is case
  // sensitive, so a differently cased spelling of the same page is a plausible
  // answer. The IIS rule replaced every `:` with `/`, so an id whose only damage
  // was case — `General:Security` arrives as `/wiki/General/Security.html`, no
  // dots but the wrong case — has nothing to rewrite and used to be written off
  // before this retry could help. Not a legacy address, so a failure keeps the
  // plain wording.
  var retryCase = !legacy && !outside && /[A-Z]/.test(path);

  if (!legacy && !retryCase) return settle(false);

  searching();

  // What to send the browser to, once we know which candidate exists. The query
  // string rides along: the converter that produced these addresses ignored it,
  // but keeping it costs nothing and preserves anything that was in the URL.
  function go(candidate) {
    // replace(), not assign(): this page never enters history, so Back returns
    // to wherever the link was rather than to another 404.
    location.replace(BASE + candidate + location.search + location.hash);
  }

  // The file names here are all lowercase, so the lowercased guess is only ever a
  // rescue.
  function tryResolve(candidate) {
    fetch(BASE + candidate + location.search, { method: 'HEAD' }).then(
      function (res) {
        if (res.ok) return go(candidate);
        var lower = candidate.toLowerCase();
        if (lower !== candidate) return tryResolve(lower);
        settle(legacy);
      },
      function () { settle(legacy); }
    );
  }

  if (legacy) tryResolve(fixed);
  else tryResolve(rest.toLowerCase());
})();