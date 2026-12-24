// ──────────────────────────────────────────────────────────────────────
// frameIcons.js — the v4 frame's drawings, and which row wears which.
//
// Every drawing sits on a 16 x 16 grid and is inlined as an <svg> by the
// `frameIcon` filter in .eleventy.js (the only reader of ICONS and
// GLYPHS; templates reach the lookup tables below as `frameIcons.*`).
//
// Classes inside a drawing, styled in /assets/frame/frame.css:
//   s1 / f1   stroke / fill in the icon's own ink (its `ink` below)
//   s2 / f2   stroke / fill in the second ink, structure grey
//   sc / fc   stroke / fill in the surface behind the icon (cut-outs)
//   t n w h   stroke width 1, 1.25, 2, 2.5 (1.5 with none of them)
//
// `ink` is one of green, blue, amber, teal, plum, red, heat, neutral.
// `tier` is plain (a flat mark, one ink) or rich (a small picture, its
// own ink plus structure grey).
//
// The lookup tables are keyed by the same keys the build already uses:
// the `nav` section name, and the category KEY from NAV_CATEGORIES in
// .eleventy.js (never the label). A category with no entry here makes
// `frameIcon` throw, so a new category cannot ship without a drawing.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const ICONS = {
    // the fold arrow
    'arrow': {   // points right when shut; CSS turns it down when open
        ink: 'neutral', tier: 'plain',
        svg: '<path class="f1" d="M5 3.5 L10.5 8 L5 12.5 Z"/>',
    },

    // the seven top-level rows, and the view strip on home
    'home-r': {   // a house with its chimney, door and a lit window
        ink: 'green', tier: 'rich',
        svg: '<rect class="f2" x="10.75" y="1.5" width="2.25" height="5"/><path class="s2 t" d="M11 0.5 H13.5"/><path class="f1" d="M8 1.5 L15.75 8.75 H0.25 Z"/><path class="s1" d="M2.75 8.5 V14.75 H13.25 V8.5"/><rect class="f2" x="4.75" y="10.25" width="2.75" height="4.5"/><rect class="f1" x="9.25" y="10.25" width="2.25" height="2.25"/>',
    },
    'guides-r': {   // a signpost, two boards pointing two ways
        ink: 'blue', tier: 'rich',
        svg: '<path class="s2 w" d="M8 0.5 V15"/><path class="s2 n" d="M5 15.25 H11"/><path class="f1" d="M3.5 1.75 H11.5 L14.25 4.25 L11.5 6.75 H3.5 Z"/><path class="f1" d="M12.5 8 H4.5 L1.75 10.5 L4.5 13 H12.5 Z"/><path class="sc" d="M5.25 4.25 H10.75 M5.5 10.5 H10.75"/>',
    },
    'tools-r': {   // a terminal screwdriver crossed over an open-end wrench
        ink: 'green', tier: 'rich',
        svg: '<g transform="rotate(-135 8 8)" class="f2"><rect x="0" y="6.75" width="11" height="2.5"/><path d="M10.5 4.5 H15.75 V6.6 H13 V9.4 H15.75 V11.5 H10.5 Z"/></g><g transform="rotate(-45 8 8)"><rect class="f1 sc" x="-1.5" y="5.25" width="7.75" height="5.5"/><path class="sc" d="M2.5 5.5 V10.5"/><rect class="f2 sc" x="6.25" y="6.75" width="6.5" height="2.5"/><path class="f2" d="M12.5 7 L13.5 6 H16 V10 H13.5 L12.5 9 Z"/></g>',
    },
    'sims-r': {   // a screen with a loop settling on its setpoint
        ink: 'teal', tier: 'rich',
        svg: '<rect class="s1" x="0.75" y="1.25" width="14.5" height="10.25"/><path class="s2 t" stroke-dasharray="1.5 1.5" d="M2.5 5.5 H13.5"/><path class="s1 n" d="M2.25 9.5 H4.5 C5.6 1.6 7.2 2 8.3 5.6 C9.2 7.6 10.2 5.2 13.75 5.5"/><path class="s2" d="M8 11.5 V14.25 M4.25 14.75 H11.75"/><rect class="f1" x="12.25" y="13" width="1.75" height="1.75"/>',
    },
    'edu-r': {   // an open book with its lines and a ribbon
        ink: 'plum', tier: 'rich',
        svg: '<path class="s1" d="M8 4 C6.5 2.7 4 2.5 1 3 V12.5 C4 12 6.5 12.2 8 13.5 C9.5 12.2 12 12 15 12.5 V3 C12 2.5 9.5 2.7 8 4 Z"/><path class="s1 n" d="M8 4 V13.5"/><path class="s2 t" d="M3 5.75 H6 M3 7.75 H6 M3 9.75 H6 M10 5.75 H13 M10 7.75 H11"/><path class="f1" d="M11.5 7 H13.75 V15.75 L12.6 14.5 L11.5 15.75 Z"/>',
    },
    'practice-r': {   // a target with an arrow in the bull
        ink: 'amber', tier: 'rich',
        svg: '<circle class="s1" cx="6.75" cy="9.25" r="6"/><circle class="s1 n" cx="6.75" cy="9.25" r="3.1"/><circle class="f1" cx="6.75" cy="9.25" r="1.2"/><path class="s2 w" d="M6.75 9.25 L13.5 2.5"/><path class="f2" d="M11.5 1.5 L13.25 0 V2.75 H16 L14.5 4.5 H11.5 Z"/>',
    },
    'contact-r': {   // a handheld radio, keyed up
        ink: 'heat', tier: 'rich',
        svg: '<path class="s1 w" d="M4.5 5.5 V0.5"/><path class="s2 t" d="M6.9 0.9 A3 3 0 0 1 6.9 4.1 M9.2 0.2 A5.2 5.2 0 0 1 9.2 4.8"/><rect class="s1" x="2.75" y="5.75" width="9" height="9.5"/><rect class="f1" x="4.75" y="7.5" width="5" height="2.25"/><path class="s2 t" d="M4.75 11.5 H9.75 M4.75 13.25 H9.75"/><rect class="f2" x="11.75" y="8" width="1.75" height="3"/>',
    },

    // frame chrome: the Home key and the Nav pane head
    'home-p': {   // a gable end
        ink: 'green', tier: 'plain',
        svg: '<path class="f1" d="M8 1.5 L15 8 H13 V14.5 H3 V8 H1 Z"/>',
    },
    'protocols-p': {   // two devices on one wire
        ink: 'green', tier: 'plain',
        svg: '<rect class="f1" x="0.25" y="4.5" width="4.75" height="7"/><rect class="f1" x="11" y="4.5" width="4.75" height="7"/><rect class="f1" x="5" y="7" width="6" height="2"/>',
    },

    // folders, by topic
    'hvac-p': {   // a thermometer, a stem and a bulb
        ink: 'heat', tier: 'plain',
        svg: '<rect class="f1" x="6.5" y="0.75" width="3" height="10"/><circle class="f1" cx="8" cy="11.5" r="3.75"/>',
    },
    'protocols-a': {   // bits on the wire, decoded below
        ink: 'green', tier: 'rich',
        svg: '<path class="s1 n" d="M0.5 5.75 H3 V1.25 H5.5 V5.75 H8 V1.25 H12 V5.75 H15.5"/><rect class="s2 n" x="1.125" y="9.625" width="13.75" height="5"/><rect class="f1" x="0.5" y="9" width="4.25" height="6.25"/><path class="s2 n" d="M11.5 9.625 V14.625"/><path class="f2" d="M6.4 11.5h1.25v1.25H6.4z M8.6 11.5h1.25v1.25H8.6z"/>',
    },
    'signals-p': {   // one wave
        ink: 'amber', tier: 'plain',
        svg: '<path class="s1 h" d="M1 8 C3 0.5 6 0.5 8 8 S13 15.5 15 8"/>',
    },
    'airflow-a': {   // two streams of air, curling away
        ink: 'teal', tier: 'plain',
        svg: '<path class="s1 w" d="M2.5 6 H10 A2.5 2.5 0 1 0 7.5 3.5"/><path class="s1 w" d="M0.75 10.5 H12 A2.25 2.25 0 1 1 9.75 12.75"/>',
    },
    'electrical-p': {   // a bolt
        ink: 'amber', tier: 'plain',
        svg: '<path class="f1" d="M9.75 0.75 L3.25 9 H7 L6 15.25 L12.75 7 H8.75 Z"/>',
    },
    'hydronics-p': {   // the valve bow-tie
        ink: 'blue', tier: 'plain',
        svg: '<path class="f1" d="M1 3 L8 8 L1 13 Z M15 3 L8 8 L15 13 Z"/>',
    },
    'controls-p': {   // the loop, an open ring and its arrowhead
        ink: 'plum', tier: 'plain',
        svg: '<path class="s1 h" d="M12.9 10 A5.25 5.25 0 1 1 10.6 3.45"/><path class="f1" d="M14.6 6.9 L13.6 0.9 L8.3 5.2 Z"/>',
    },
    'refrigerant-p': {   // three bars crossed, a frost star
        ink: 'blue', tier: 'plain',
        svg: '<path class="s1 w" d="M8 1 V15 M1.95 4.5 L14.05 11.5 M1.95 11.5 L14.05 4.5"/>',
    },
    'fan-p': {   // three blades
        ink: 'teal', tier: 'plain',
        svg: '<g class="f1"><ellipse cx="8" cy="4.9" rx="2.5" ry="3.9"/><ellipse cx="8" cy="4.9" rx="2.5" ry="3.9" transform="rotate(120 8 8.75)"/><ellipse cx="8" cy="4.9" rx="2.5" ry="3.9" transform="rotate(240 8 8.75)"/></g>',
    },
    'programming-p': {   // a block, one pin in high on the left and one out low on the right
        ink: 'plum', tier: 'plain',
        svg: '<rect class="f1" x="4.25" y="1.5" width="7.5" height="13"/><rect class="f1" x="0.25" y="3.75" width="4.5" height="2.25"/><rect class="f1" x="11.25" y="10" width="4.5" height="2.25"/>',
    },
    'psych-a': {   // the chart outline, one state point
        ink: 'teal', tier: 'plain',
        svg: '<path class="f1" d="M0.5 15.5 H15.5 V0.5 H13.25 C12.5 8 7.5 11.5 0.5 12 Z"/><circle class="fc" cx="11.1" cy="11.6" r="1.75"/>',
    },
    'bus': {   // a bus
        ink: 'green', tier: 'rich',
        svg: '<path class="f1" d="M0.75 2.5 H12.5 L15.25 6.5 V11.75 H0.75 Z"/><path class="fc" d="M2.25 4.25h2.5v2.75h-2.5z M5.75 4.25h2.5v2.75h-2.5z M9.25 4.25h2.6l1.9 2.75h-4.5z"/><path class="sc" d="M0.75 8.75 H12.5"/><rect class="fc" x="13.5" y="8.25" width="1.75" height="1.5"/><circle class="f2 sc" cx="4.25" cy="12" r="2.25"/><circle class="f2 sc" cx="11.5" cy="12" r="2.25"/>',
    },
    'net': {   // a net on its pole
        ink: 'green', tier: 'rich',
        svg: '<path class="s2 w" d="M6.2 5.4 L0.75 13.6"/><path class="s1 t" d="M8 6.5 L12.6 12.9 M11 6.5 L14.1 10.6 M6.6 8.4 L10 14 M13 6.5 L8.4 12.9 M10 6.5 L6.9 10.6 M14.4 8.4 L11 14"/><path class="s1 n" d="M6 4.5 C6 10 8 14.75 10.5 14.75 C13 14.75 15 10 15 4.5"/><ellipse class="s1" cx="10.5" cy="4.25" rx="4.6" ry="2.1"/>',
    },
    'drill': {   // a drill
        ink: 'red', tier: 'rich',
        svg: '<path class="s2 n" d="M12.5 5 H16"/><path class="f2" d="M10.5 3.25 L13 4.25 V5.75 L10.5 6.75 Z"/><path class="f1" d="M1 2.5 H10.5 V7.5 H7.75 L7.25 10.75 H8.75 V14.75 H2 V10.75 H3.5 L4 7.5 H1 Z"/><path class="sc" d="M2.5 4.25 H5.5 M2.5 5.75 H5.5"/><path class="fc" d="M7.6 7.5 H9.4 V8.25 L8 9.25 Z"/><path class="sc" d="M2 12.25 H8.75"/>',
    },

    // pages, by kind
    'tool-b': {   // the divide sign: bar, two dots
        ink: 'green', tier: 'plain',
        svg: '<rect class="f1" x="2" y="6.75" width="12" height="2.5"/><circle class="f1" cx="8" cy="3.25" r="1.9"/><circle class="f1" cx="8" cy="12.75" r="1.9"/>',
    },
    'kind-sim': {   // the logo's gear, running: its hub is cut as a play triangle (a real hole, so any row shows through)
        ink: 'teal', tier: 'plain',
        svg: '<path class="f1" fill-rule="evenodd" d="M6.7 2.6 L6.25 0.5 H9.75 L9.3 2.6 L10.9 3.26 L12.07 1.46 L14.54 3.93 L12.74 5.1 L13.4 6.7 L15.5 6.25 V9.75 L13.4 9.3 L12.74 10.9 L14.54 12.07 L12.07 14.54 L10.9 12.74 L9.3 13.4 L9.75 15.5 H6.25 L6.7 13.4 L5.1 12.74 L3.93 14.54 L1.46 12.07 L3.26 10.9 L2.6 9.3 L0.5 9.75 V6.25 L2.6 6.7 L3.26 5.1 L1.46 3.93 L3.93 1.46 L5.1 3.26 Z M6.5 4.5 V11.5 L12 8 Z"/>',
    },
    'kind-lesson': {   // a mortarboard, a diamond on a slab
        ink: 'plum', tier: 'plain',
        svg: '<rect class="f1" x="4" y="9.5" width="8" height="4.5"/><path class="f1 sc" d="M8 2 L15.5 6.25 L8 10.5 L0.5 6.25 Z"/>',
    },
    'kind-quiz': {   // a tick
        ink: 'amber', tier: 'plain',
        svg: '<path class="s1 h" d="M1.75 8.25 L6.25 12.75 L14.25 3.25"/>',
    },
    'kind-drill': {   // a hard hat, a dome on its brim
        ink: 'amber', tier: 'plain',
        svg: '<path class="f1" d="M2.75 10 A5.25 5.75 0 0 1 13.25 10 Z"/><rect class="f1" x="0.5" y="10" width="15" height="2.75"/>',
    },
};

// Frame glyphs: one ink, drawn for the frame's own keys and strips.
const GLYPHS = {
    search: '<circle class="s1" cx="6.75" cy="6.75" r="4.25"/><path class="s1 w" d="M10 10 L14.25 14.25"/>',
    up: '<path class="s1 w" d="M4 14 H11.5 V5"/><path class="f1" d="M11.5 1.5 L15 6.5 H8 Z"/>',
    print: '<rect class="f1" x="1.5" y="6" width="13" height="6"/><rect class="s1" x="4.25" y="1.75" width="7.5" height="4"/><rect class="fc" x="4.5" y="9.5" width="7" height="5"/><rect class="s1 t" x="4.5" y="9.5" width="7" height="5"/>',
    foldall: '<rect class="s1" x="2" y="2" width="12" height="12"/><path class="s1 w" d="M5 8 H11"/>',
    eol: '<path class="s1" d="M0 8 H2.5 L3.75 5 L6.25 11 L8.75 5 L11.25 11 L12.5 8 H16"/>',
    figure: '<rect class="s1" x="1.5" y="2.5" width="13" height="11"/><path class="s1 n" d="M3.5 11 L6.5 7.5 L9 9.5 L12.5 5"/>',
    list: '<rect class="f1" x="1.5" y="2.5" width="2.5" height="2.5"/><rect class="f1" x="1.5" y="6.75" width="2.5" height="2.5"/><rect class="f1" x="1.5" y="11" width="2.5" height="2.5"/><path class="s1" d="M6 3.75 H14.5 M6 8 H14.5 M6 12.25 H14.5"/>',
    next: '<path class="f1" d="M2 3 L8.5 8 L2 13 Z"/><rect class="f1" x="10" y="3" width="3" height="10"/>',
    prev: '<path class="f1" d="M14 3 L7.5 8 L14 13 Z"/><rect class="f1" x="3" y="3" width="3" height="10"/>',
    menu: '<path class="s1 w" d="M2 4 H14 M2 8 H14 M2 12 H14"/>',
    shut: '<path class="s1 w" d="M3 3 L13 13 M13 3 L3 13"/>',
    info: '<circle class="s1" cx="8" cy="8" r="6.25"/><rect class="f1" x="7" y="7" width="2" height="5"/><rect class="f1" x="7" y="3.75" width="2" height="2"/>',
};

// The seven top-level rows of the tree, the rail and the phone sheet.
const SECTION = {
    home: 'home-r',
    guides: 'guides-r',
    tools: 'tools-r',
    simulators: 'sims-r',
    education: 'edu-r',
    practice: 'practice-r',
    contact: 'contact-r',
};

// Folder rows: section, then category key.
const FOLDER = {
    tools: {
        hvac: 'hvac-p', protocols: 'protocols-a', signals: 'signals-p',
        airflow: 'airflow-a', electrical: 'electrical-p', hydronics: 'hydronics-p',
    },
    education: {
        fundamentals: 'controls-p', signals: 'signals-p', hydronics: 'hydronics-p',
        refrigerant: 'refrigerant-p', 'forced-air': 'fan-p', programming: 'programming-p',
        protocols: 'protocols-a',
    },
    practice: {
        modbus: 'bus', bacnet: 'net', hydronics: 'hydronics-p',
        refrigeration: 'refrigerant-p', signals: 'signals-p', controls: 'controls-p',
        programming: 'programming-p', psychrometrics: 'psych-a', 'forced-air': 'fan-p',
        field: 'drill',
    },
};

// Page rows: every page of a section wears its kind's mark.
const PAGE = {
    tools: 'tool-b',
    simulators: 'kind-sim',
    education: 'kind-lesson',
    practice: 'kind-quiz',
};

// The exceptions to PAGE. A practice page filed under `field` is a drill;
// each guide wears its own topic's mark (keyed by the page's URL).
const DRILL = 'kind-drill';
const GUIDE = {
    '/bacnet/': 'net',
    '/forced-air/': 'fan-p',
    '/hydronics/': 'hydronics-p',
    '/refrigeration/': 'refrigerant-p',
};

module.exports = {
    icons: ICONS,
    glyphs: GLYPHS,
    section: SECTION,
    folder: FOLDER,
    page: PAGE,
    drill: DRILL,
    guide: GUIDE,
};
