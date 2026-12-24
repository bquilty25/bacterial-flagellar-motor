# Bacterial flagellar motor

An interactive, real-time 3D model of the bacterial flagellar motor that runs in the browser. Orbit, pan and zoom from the whole basal body down to individual atoms.

Live site: https://bquilty25.github.io/bacterial-flagellar-motor/

## What it is

The model is procedural. Ring symmetries, dimensions and subunit counts follow published structures of the Salmonella-type motor, but each protein's fold is generated in code (packed helices and strands with real side-chain chemistry). These are not experimental PDB coordinates.

It holds about 70,000 molecules and 7 million addressable atoms, shown at three levels of detail that swap in around the focus as you zoom: domain beads, residues, then atoms.

## Controls

- Drag to orbit, scroll to zoom, right-drag or shift-drag to pan.
- Double-click to refocus on a point. Click a part for its name and role.
- The panels toggle components, cut the cell envelope away, reverse or pause the rotation, and switch rendering effects.

## Running locally

There is no build step. Serve the folder with any static server, for example:

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765/. It needs a browser with WebGL 2 and floating-point render targets.

## Files

- `index.html`: page, styles and interface.
- `js/model.js`: generates the structural model and the level-of-detail sets.
- `js/bvh.js`: builds the bounding-volume hierarchies used for ray tracing.
- `js/shaders.js`: GLSL for the deferred pipeline and the ray-tracing passes.
- `js/main.js`: renderer, camera, input and the frame loop.

## Rendering

Spheres are drawn as ray-cast impostors into a G-buffer, then lit in a deferred pass: an HDR environment, a shadow-mapped key light, ray-traced global illumination, ambient occlusion and reflections, followed by temporal anti-aliasing, depth of field, motion blur, bloom and filmic tone mapping. three.js is loaded from cdnjs.
