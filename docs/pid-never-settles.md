# When a PID step never settles

## Scope and assumptions

`pidStepRead` calls `pidNeverSettles` only for a step that would otherwise
read `much`. A true result establishes that samples outside the band occur
without end. False leaves the question open. At zero Rate the engine first
tries `pidNeverByProof`. If that fails, or at any other Rate, it tries
`pidNeverByCycle`.

This argument concerns the default `createPidLoop` in
`html/scripts/pid-engine.js`, starting from rest with no noise or load,
a fixed setpoint and fixed tunings on the PID pages' slider grids.
It assumes ECMAScript Number arithmetic, binary64 round-to-nearest with
ties to even at each operation, ordinary built-ins, and no reassociation
or fused multiply-add across operations. The sample counter can eventually
stop incrementing as a double. It never feeds the dynamics.

The band is the double `0.02 * Math.abs(sp - bias)`. A sample is outside
when `Math.abs(pv - sp) > band`. The step in `simulatePid` supplies this
same difference. Its integral accumulator differs from that of the stepping
loop, so the transition used here is specifically `createPidLoop.step`.
The conclusion does not extend to a physical process, a continuous-time
model or a live loop after controller changes.

## Exact recurrence

1. Just before a step, the data needed for the next step are PV, previous
   measurement, integral output and the ordered pending commands. With noise
   off, the measurement taken at the step equals PV. The load queue stays
   zero. The other fields are constants, unused (`pvPrev`), or records of
   past results, including the two counters.
2. `pidNeverByCycle` starts these data exactly as the engine does. It
   evaluates the error, P, D, clamp, both gates, integral increment and
   plant in the engine's order, including the parentheses around rate times
   60 and repeats divided by 60. It returns false for a rounded delay below
   one sample. With a positive delay the circular queue reads its oldest
   entry, replaces it with the new command and advances the head. This
   implements push followed by shift with the same doubles. Induction gives
   the same PV and command at every searched index. The engine spec uses
   the optional probe to compare both with `createPidLoop` sample by sample.
3. The saved state initially represents sample zero, outside the band for
   each of the process steps. At powers of two a new checkpoint replaces it
   **after** comparison. `Object.is` checks the three scalars and every queue
   entry in logical order, including the sign of zero. The search returns
   false on nonfinite PV, including at rest. For the current rows the
   clamped plant bound below applies at any Rate. Even an integral updated
   every step by the largest possible slider increment stays finite over
   this finite search. A repeated finite block stays finite forever.
4. Equality at indices S and N with N greater than S means the block
   repeats forever by determinism. The search requires the most recent
   outside sample to have index at least S. If it is N, the equal PV at S
   is outside too. Thus there is a strict excursion in every copy. A cycle
   wholly inside returns false, as does exhausting the budget. The
   checkpoint schedule affects which cycles are found without changing
   this implication.

## PI proof

`pidNeverSettles` requires Rate zero to use this proof. Before computing
coefficients, `pidNeverByProof` requires an exact match on `tau`, `dead`,
`win`, `sp`, `bias`, `range` and `kproc` with one frozen row in
`PID_PROOF_ROWS`. These are the fast, med, slow and vhigh rows on which
the offsets and rail coordinates below were recomputed and the rounding
allowances below were measured.
Display precision plays no role. A different row can still use recurrence.

The proof requires positive Gain and Reset. An output of exactly 0 or 100
counts as a rail hit, including equality before clamping. If the step
eventually stays inside, rail hits must cease. A bounded future free of
hits forces a particular complex linear combination of the state to be
small at its start. The proof excludes both possible starting points,
rest and the state immediately following a last hit.

### Coordinates and roundoff

Use real coordinates on the stored doubles. Write K for the stored process
gain and d for the rounded delay in samples.

    X = (pv - sp) / K
    Z = iOut - 62.5
    U = u - 62.5
    Q[1], ..., Q[d] = pending U values, oldest first

Use the computed doubles in `pidNeverByProof` as exact real coefficients
after the following operations.

    dt = win / 600
    d = Math.round(dead / dt)
    b = dt / tau
    a = 1 - b
    g = Kc * kproc * 100 / range
    h = g * (rep / 60) * dt

The function returns false unless all these inequalities hold, even for
a slider position allowed by the lesson.

    0.016 < b < 0.026
    0 < g < 12
    0 < h < 2.5
    h < 0.26 * g
    1 <= d <= 20

Set epsilon to 1e-9. A prime denotes the next sample. With separate errors
of magnitude at most epsilon in each line, the transitions satisfy

    X' = a X + b Q[1] + error
    raw - 62.5 = Z - g X + error
    Z' = Z - h E + error

Here raw is the double just before clamping. E is X on integration and
zero on a pause. With zero Rate the derivative is signed zero and braking
is false. A pause occurs only on a rail pushed by the error. The queue
shifts exactly and appends U. Off the rails U equals raw minus 62.5.

Epsilon and the other rounding allowances in this document are stated, not
derived line by line; the sentences that bound them are sketches. Computed
exactly on the four rows, the error in each of the three lines was more
than a thousand times smaller than epsilon at every sample checked.

The following bounds justify using these equations indefinitely.

* At rest X differs from -62.5 by less than 1e-11. Substituting the frozen
  gains gives |62.5 K - (sp - bias)| < 1e-13, with K > 0.023.
  Assume |X| <= 64. Then |pv| < 90, |pv - bias| < 32 and the clamped
  plant input has magnitude at most 25 in process units. In the plant
  expression all intermediates have magnitude below 256. Each elementary
  rounding costs at most 3e-14 absolutely at that scale. The errors in the
  bias subtraction, product and sum pass through dt/tau < 0.026, the
  multiplication by dt through division by tau >= 8, and the division
  and final addition have unit weight. Even allowing 1e-12 in process
  units including the offset mismatch, division by K costs less than
  5e-11 in X. Rounding b and a costs less than 1e-13 more on these
  operands. The exact convex combination with |Q[1]| <= 62.5 stays below
  64 by at least 1.5b in magnitude, closing induction. Either the a X
  form or X + b(Q[1] - X) has error below epsilon. Inside the double
  band implies |X| <= R = 1.251 by the same offset bound and subtraction
  rounding.
* Exactly 0 <= iOut <= 100 by induction. For nonzero error the computed
  integral increment before addition has the sign of P and magnitude
  less than 0.27 times |P|. Indeed the checked h < 0.26 times g
  bounds the factor rep times dt divided by 60, with ample room for
  rounding in both product paths as bounded below.
  A positive increment is allowed only when the rounded P + iOut is
  below 100, hence the real sum of those stored operands is below 100
  by monotonicity. The smaller increment keeps the sum below 100 before
  rounding, and rounding cannot take it above 100. The lower bound follows
  with negative P and the zero rail. Zero error changes nothing. Thus Z
  and every U are in [-62.5, 37.5].
* For the controller products, nonzero differences from the setpoint
  are at least 2^-52 for these setpoints. All nonzero factors and
  products in the error, P, increment and coefficient calculations
  are normal on this grid. Each rounded operation contributes relative
  error at most 2^-53. Comparing either product path with its real
  expression, even 20 factors of 1 ± 2^-53 give relative error below
  3e-15. The real magnitudes g|X| and h|X| are below 768 and 160.
  Combining both paths and allowing 2e-13 absolute for the final
  addition gives less than epsilon. Zero differences are exact.
  In particular the sign used by the gate agrees with that of -X.

### Why a settled tail becomes rail-free

Suppose all sufficiently late samples are inside. Consider a hit at time
0, relabeling a sample sufficiently far into that tail that the previous
16 samples are inside too. Write A for the signed rail (37.5 or -62.5),
L = |A| and S = sign(A). The hit requires

    S Z[0] >= L - g R - epsilon.

There cannot be a hit on the opposite rail in those preceding 16 samples.
Two opposite hits require a Z change of at least 100 - 2gR - 2 epsilon,
whereas 16 updates change Z by at most 16(hR + epsilon), strictly less
using the checked bounds.

For any preceding sample i in this block,

    S U[i] >= S (Z[i] - g E[i]) - epsilon.

Off the rails this follows from the raw equation. On a same-side pause
E is zero and S Z cannot exceed L. On a same-side hit without a pause
S X is nonnegative, so S (Z - g X) cannot exceed L either.

Take the preceding j commands, 1 <= j <= 16. Express each Z[i] backwards
from Z[0] by adding h times the E values from i through -1, up to j
errors. In the sum the chronological E values therefore have coefficients
h-g, 2h-g, ..., jh-g. Bound each by its worst sign using |E| <= R.
Including the hit itself, the signed sum of commands is at least

    (j+1)L - R (j g + sum_{l=1..j} |l h - g|) - 400 epsilon.

After the delay these consecutive commands act on consecutive in-band
plant samples. Sum X' - X = b(Q[1] - X) plus error. The signed displacement
is at least

    b ((j+1)(37.5 - R) - R (j g + sum |l h - g|)) - 1e-6.

The allowance covers 400b epsilon and 17 plant errors. The expression
before the allowance is `change` in `excludesRails`. Its floating evaluation
differs by less than 1e-8, including representing R (error below 1e-15).
There are at most 16 products and differences below 64, 16 additions
below 1024, and the final products and subtraction below 2048, each
rounding below 3e-13 and with propagation factors below 20. A computed
value above 2.51 contradicts the maximum displacement 2R = 2.502.
Thus successful `excludesRails` means only finitely many hits are possible
under the settling hypothesis.

### A necessary condition on any rail-free future

On that future the controller integrates every sample. Define

    lambda = x + i y
    M = m + i n
    B[j] = r[j] + i s[j],    B[0] = b
    W = X + M Z + sum_{j=1..d} B[j] Q[j].

Here i denotes the imaginary unit. Expanding W' - lambda W gives the
following coefficients of X, Z and Q[j] respectively, apart from the
three transition errors.

    a - g B[d] - h M - lambda
    B[d] - (lambda - 1) M
    B[j-1] - lambda B[j]

`weights` uses Newton iteration to suggest numbers only. It checks both
components of each residual (possibly negated), using the final equation
evaluation for the first pair. It checks |x|, |y| <= 2 and every real and
imaginary weight component <= 1 in absolute value. These checks fail closed
on NaN. With those bounds each residual evaluation involves at most ten
operations on magnitudes below 32, with any intermediate error amplified
by at most 12. Thus a computed magnitude below 1e-10 implies a real
component below 2e-10. The squared modulus test above 1.001 has rounding
error below 1e-13, so |lambda| > 1.0004.

There are at most 22 state entries bounded by 64. Consequently

    |W' - lambda W| <= 22 * 64 * sqrt(2) * 2e-10
                       + (1 + 2 sqrt(2)) epsilon < 4.2e-7.

Iterate backwards N steps along the rail-free future. The last W divided
by lambda^N tends to zero because W is bounded. The accumulated errors
are bounded by the geometric sum 4.2e-7 / (|lambda| - 1). Hence at the
start of any such future **|W| <= 0.00105**. This argument allows fresh,
adversarial rounding errors at every step.

### Excluding both ways to start that future

At rest Z and all Q are -62.5, and X is within 1e-11 of that number.
`pidNeverByProof` requires |1 + m + sum r[j]| > 0.01. The at most 21
additions of bounded components incur less than 1e-12 total error, so
already |Re W| exceeds 0.6. A wholly rail-free run is impossible.

Otherwise let the last hit have command A and let W' be the combination
one sample later. Its future is rail-free. The hit requires

    S (Z' - g X) >= L - 4 epsilon.

Indeed, if paused, Z' = Z and the raw equation suffices. Otherwise
S X >= 0 and S Z <= L, so the hit forces g |X| <= epsilon. The integral
update then changes Z by at most 2 epsilon.

Write V[0] for the old queue head and V[1..d] for the new queue, so
V[d] = A. For k between zero and one, `excludesLast` tries real doubles
C and F satisfying, to within 2e-10,

    C a = g
    k - C m + F n = 1.

The checked ranges give C = g/a > 0. The helper requires C <= 12,
|F| <= 100 and residual magnitudes below 1e-10. These checks involve
fewer than ten operations below 128 in magnitude, with rounding well
below the extra 1e-10. Expand the following expression using
X' = a X + b V[0] plus error.

    k Z' - C Re W' + F Im W' + sum_{j=0..d} (C r[j] - F s[j]) V[j]

The V terms cancel. The result differs from Z' - g X by at most
128 times 2e-10 + 12 epsilon. After multiplication by S, the W' terms
contribute at most 112 times 0.00105. The rest is bounded above by
`bound` in the code. It uses k L, maximizes each free command term over
both endpoints and keeps the newest command exactly A. The floating
evaluation costs less than 1e-7 absolute. Each coefficient has error
below 1e-12 from two products and a subtraction, the endpoint factor
is below 64, and at most 22 additions have partial sums below 160000
in magnitude. Taking the maximum cannot amplify the endpoint errors.

Thus a computed upper bound below L - 0.2 contradicts the necessary hit
inequality even after all allowances. The check must succeed separately
for each rail. This eliminates the last hit and completes the contradiction.
Failure of any proof check sends the tuning to the exact cycle search.

## What a change to the engine must re-check

* A change to `createPidLoop`'s step invalidates the transition argument.
  Re-check the state, operation order, gates, delay and rounding bounds,
  and compare every probed PV and command with the engine.
* A changed process row loses the PI proof. Re-derive the offset, rail,
  coefficient and roundoff bounds before changing the frozen list.
  Check the initial excursion and queue assumptions for recurrence too.
* A change to the band or its comparison invalidates the excursion test
  and the in-band bound R. Re-check both paths against the read-out,
  including equality at the boundary.
