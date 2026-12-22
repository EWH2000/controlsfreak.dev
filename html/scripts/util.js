// ──────────────────────────────────────────────────────────────────────
// util.js — small pure number helpers that more than one page needs.
//
// Loaded as a *classic* script (same convention as ui.js and
// units.js). It adds one global, `Util`, and touches no DOM, so a spec
// can evaluate it in a bare vm context. Include it before any inline
// <script> that uses it:
//
//     <script src="/scripts/util.js"></script>
//     <script>
//       const tidy = Util.tidy;
//     </script>
//
// What lives here: pure, dependency-free number helpers that were
// being copied from page to page. What does NOT live here: anything
// that reads the DOM (ui.js), unit conversion (units.js), or a formula
// from the trade (an engine script).
//
//   Util.clamp(x, lo, hi)   x held inside [lo, hi].
//   Util.tidy(n, dp)        n rounded to dp decimals, as a string with
//                           trailing zeros dropped: tidy(1.5, 2) is
//                           '1.5' and tidy(2, 2) is '2'.
//   Util.snap(n, dp)        the same rounding, as a number.
//
// A page takes a helper by name (`const tidy = Util.tidy;`) and does
// not define its own copy; tests/util.spec.js holds pages to that.
// ──────────────────────────────────────────────────────────────────────

(function () {
    'use strict';

    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
    const tidy = (n, dp) => parseFloat(n.toFixed(dp)).toString();
    const snap = (n, dp) => parseFloat(tidy(n, dp));

    window.Util = { clamp, tidy, snap };
})();
