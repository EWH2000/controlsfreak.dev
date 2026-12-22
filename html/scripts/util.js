// ──────────────────────────────────────────────────────────────────────
// util.js — small pure number helpers that more than one page needs.
//
// Loaded as a *classic* script (same convention as ui.js and
// units.js). It adds one global, `Util`, and touches no DOM, so a spec
// can evaluate it in a vm context that supplies only an empty `window`
// object. Include it before any inline <script> that uses it:
//
//     <script src="/scripts/util.js"></script>
//     <script>
//       const tidy = Util.tidy;
//     </script>
//
// What lives here: pure, dependency-free number helpers that were
// being copied from page to page. What does NOT live here: anything
// that reads the DOM (ui.js), conversion to the visitor's chosen
// units (units.js), or a formula from the trade (an engine script).
//
//   Util.clamp(x, lo, hi)   x held inside [lo, hi].
//   Util.tidy(n, dp)        n rounded to dp decimals, as a string with
//                           trailing zeros dropped: tidy(1.5, 2) is
//                           '1.5' and tidy(2, 2) is '2'.
//   Util.snap(n, dp)        the same rounding, as a number.
//   Util.f2c(f)             °F to °C, always: no unit setting is read.
//   Util.c2f(c)             °C to °F, always.
//
// A page takes tidy or snap by name (`const tidy = Util.tidy;`) instead
// of keeping its own copy. tests/util.spec.js flags, in any .html, .njk
// or .js file under html/ but this one, a `const`/`let`/`var tidy =`
// that is not `Util.tidy;`, a `function tidy`, and any line carrying
// `parseFloat(tidy(n, dp))`.
// It also flags a `const`/`let`/`var clamp =` that is not
// `Util.clamp;` and a `function clamp`, except in the files its
// ALLOWED_CLAMP list names, each with a reason. And it flags a
// function or a `const`/`let`/`var` named F2C, C2F, f2c or c2f that
// neither is `Util.f2c;` / `Util.c2f;` nor calls one of them before
// the first semicolon after the name, except in the files its
// ALLOWED_F2C list names.
// ──────────────────────────────────────────────────────────────────────

(function () {
    'use strict';

    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
    const tidy = (n, dp) => parseFloat(n.toFixed(dp)).toString();
    const snap = (n, dp) => parseFloat(tidy(n, dp));
    const f2c = (f) => (f - 32) * 5 / 9;
    const c2f = (c) => c * 9 / 5 + 32;

    window.Util = { clamp, tidy, snap, f2c, c2f };
})();
