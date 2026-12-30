// Not a spec. The one measure of "two wires run together" on the
// controller wiring simulator. tests/cw-wire-router.spec.js asks it of the
// routes the router returns, and tests/controller-wiring.spec.js of the
// paths the page draws.
//
// It reads corner points only and shares nothing with the router, whose own
// price for a clash is private and is what chose the routes.
//
//     wiresTogether([{ id, points: [[x, y], …] }]) -> [[id, id], …]
//
// Two straight pieces of different wires run together when they are
// parallel, less than NEAR px apart, and overlap along their length by more
// than ALONG px.

const NEAR = 2.5;
const ALONG = 8;

// The straight pieces of one route: v (vertical), at (the coordinate that
// does not change), from..to (its extent).
function pieces(points) {
    const out = [];
    for (let k = 0; k < points.length - 1; k++) {
        const [x1, y1] = points[k];
        const [x2, y2] = points[k + 1];
        if (x1 === x2 && y1 === y2) continue;
        if (x1 !== x2 && y1 !== y2) throw new Error('a slanted piece: ' + JSON.stringify([points[k], points[k + 1]]));
        const v = x1 === x2;
        out.push({
            v,
            at: v ? x1 : y1,
            from: v ? Math.min(y1, y2) : Math.min(x1, x2),
            to: v ? Math.max(y1, y2) : Math.max(x1, x2),
        });
    }
    return out;
}

function wiresTogether(routes) {
    const cut = routes.map((r) => pieces(r.points));
    const found = [];
    for (let i = 0; i < routes.length; i++) {
        for (let j = i + 1; j < routes.length; j++) {
            const together = cut[i].some((p) => cut[j].some((q) => p.v === q.v &&
                Math.abs(p.at - q.at) < NEAR &&
                Math.min(p.to, q.to) - Math.max(p.from, q.from) > ALONG));
            if (together) found.push([routes[i].id, routes[j].id]);
        }
    }
    return found;
}

module.exports = { wiresTogether, NEAR, ALONG };
