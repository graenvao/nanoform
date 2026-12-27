# 3D navigation and voxel inspection

The module exposes `await createScene(container, manifest, base, colors, onPick, onProbe)`.
The existing fifth callback receives a layer ID. The sixth receives integer
voxel indices in **X, Y, Z** order. Supply the full visibility, cut, slice and heat
state to `scene.update`, including `cursor: [x, y, z]` to project that voxel
center, or `cursor: null` to hide it. The overlay is drawn in front of the
scene even when the location is behind a surface. The viewer leaves the
slice index under caller control.

## Controls

- Drag to orbit, scroll or pinch to zoom, and right-drag to pan.
- Click a visible mesh to select its class. Shift-click probes the frontmost
  visible surface. With `probing: true` an ordinary click probes instead.
- `scene.preset('xy')`, `scene.preset('xz')` and `scene.preset('yz')`
  align the orthographic camera to the full crop. A preset leaves the XY slice
  plane and cut direction unchanged. Orbit again to leave the axis view.
- `scene.reset()` returns to the specimen view. `scene.dispose()` removes
  the canvas, scale, marker and navigation controls.

| View | Screen right | Screen down | Camera side in index space |
|---|---|---|---|
| XY | +X | +Y | +Z |
| XZ | +X | +Z | −Y |
| YZ | +Y | +Z | +X |

## Geometric interpretation

Mesh coordinates are nanometers from the first voxel center. The manifest
stores shape and spacing as Z, Y, X. The scene reverses these metadata axes
for XYZ and reflects Y for display. A probe ray intersects the displayed
triangle mesh after hidden layers and clipped intersections are excluded.
The hit coordinates are converted back to local physical space, divided by
spacing, rounded and clamped to valid array bounds. This picks the nearest
grid center. It can lie just outside the mask because a mesh approximates
the boundary, and it can land on an artificial crop cap. A probe does not
establish an organelle identity at the sampled voxel.

The scale bar denotes projected length in the camera plane. CSS pixels per
nanometer equal the viewport width in CSS pixels times orthographic zoom
divided by the camera frustum width and the longest physical crop extent.
Its labeled length is selected from the 1, 2, 5 series. Off-axis lengths
are foreshortened. The scale is independent of the renderer's resolution.

## Standalone check

A Chromium Playwright check used the bundled **synthetic trefoil fixture**,
an 800 × 700 CSS pixel stage, device scale factor 1.5 and reduced motion.
Both WebGL2 through SwiftShader and the software renderer passed.

To repeat, display just the core with the marker at [90, 100, 110]. At the
initial preset zoom the scale was 0.671875 CSS pixels/nm. Expected marker
positions from the crop center and 4 nm pitch agreed within 0.08 CSS pixels.

| Preset | Observed CSS X | Observed CSS Y |
|---|---:|---:|
| XY | 428.21875 | 405.09375 |
| XZ | 428.21875 | 431.96875 |
| YZ | 455.09375 | 431.96875 |

In YZ after a wheel event of −240 at (400, 350), marker coordinates matched
the rescaled prediction within 0.1 CSS pixels. At that point an ordinary
center click returned the core class and Shift-click returned [95, 80, 79].
A probe-mode click at (402, 346) returned [95, 80, 78]. Reset and disposal
also ran, leaving no stage children. These are rendering and coordinate
checks on a fixture. They do not validate biological annotations.
