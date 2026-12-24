# Black-hole visualization: model and limits

This is an idealized Schwarzschild picture, not a complete astrophysical
simulation or a prediction for a particular black hole. The hole is
non-rotating, uncharged, and isolated.

Use G = c = R_s = 1, so M = 1/2. Radius is the Schwarzschild areal coordinate.
Playback advances 12 R_s/c each wall-clock second; this is a presentation speed,
not a claim about a specific physical mass.

## Light and appearance

The shader integrates the null-geodesic spatial projection in Schwarzschild
coordinates using an affine parameter λ and E_infinity = 1:

    d²x/dλ² = -(3/2) L² x/r⁵

The static camera's local initial direction is mapped to this coordinate
system using its gravitational lapse.

Spherical symmetry makes each path planar, so it depends only on the angle
between the viewing direction and the hole. Writing u = 1/r and φ for the angle
swept around the hole, the same equation becomes

    d²u/dφ² + u = (3/2) u²

`assets/js/lens.js` solves it once with RK4 when the page opens and stores u and
du/dφ in a 512 × 384 table, with columns crowded around the edge of the shadow.
The shader looks up where each ray crosses the disk plane, which happens every
half turn, instead of integrating every ray in every frame. The table reaches
one and a half turns. The first two crossings are looked up directly. The third
is thinner than a pixel, so it is drawn as an even hairline at its known angle.
Disk detail finer than a pixel is averaged out. The horizon, photon sphere, and
thin-disk inner edge use 1, 1.5, and 3 R_s, respectively. The apparent shadow
is not a solid sphere at the event horizon.

For gas with local velocity v, emitting towards the camera along the local unit
direction n, the frequency ratio is

    g = sqrt(f_em/f_obs) / [γ_em (1 - v_em · n)],  f(r) = 1 - 1/r

The camera is static at 19.16377 R_s. Bolometric specific intensity is weighted
by g^4 (from invariance of I_ν/ν³ and integration over frequency).
The gas uses the circular-orbit local speed sqrt[1/(2(r-1))] and coordinate
angular speed sqrt[1/(2r³)]. Orange hue, emissivity, soft glow,
and procedural turbulence are artistic choices. They are not a synthetic
observed spectrum or a fluid calculation.

Light-travel delays between different parts of the disk are not modeled.

## The page around it

The hole stays in its place in the hero and scrolls away with the page. Field
stars use the thin-lens image position, θ = (β + √(β² + 4θ_E²))/2. Their three
sizes, and nearby stars being bent like distant ones, are artistic choices.

## Verification

Run `node tests/lens.test.cjs` for light paths: capture inside the critical
angle, the conserved first integral, agreement with step-by-step integration in
space, and the weak-field turn of 2 R_s/b.

## Primary references

- [UC Berkeley Physics 139, Hartle chapter 9 solutions](https://bohr.physics.berkeley.edu/classes/139/s14/solutions/PS8sol.pdf):
  circular orbits, local velocity, ISCO.
- [University of Maryland, T. Jacobson, Physics 675](https://physics.umd.edu/grt/taj/675e/675bnotes.html):
  Schwarzschild timelike geodesics and effective potential.
- [NASA: Black hole anatomy](https://science.nasa.gov/universe/black-holes/anatomy/):
  horizon, photon sphere, accretion disk, redshift.
