# Redwood to Atom

One continuous zoom, from a coast redwood forest to a single magnesium atom inside one of its needles. No cuts, and a scale bar that is right all the way down.

[![Trailer: zooming from the forest to the atom](docs/trailer-preview.webp)](https://suryasreenivasan.github.io/#trailer-redwood-to-atom)

[▶ Watch the trailer with sound](https://suryasreenivasan.github.io/#trailer-redwood-to-atom)

Forest → tree → branch → shoot → needle → stomata → through a pore → cell → chloroplast → granum → membrane → chlorophyll → magnesium. The view shrinks from 150 m to 0.46 nm, a factor of about 300 billion.

Everything is generated in code: no downloaded models, photos or textures.

## Run it

```
python dev/serve.py
```

Then open http://127.0.0.1:8851/. Any static file server works too. There is no build step.

| Input | What it does |
|---|---|
| Scroll, pinch or the slider | Zoom |
| ↑ ↓ or + − | Zoom |
| ← →, or a stop's name | Go to a stop |
| Space | Play or pause the whole journey (about 70 seconds) |
| Drag | Look around; double-click or Esc to straighten up |
| Home, End | Forest, atom |

With "reduce motion" turned on in your system, stops switch without the flight.

## How it works

- **One fixed point.** Nine scenes are nested around the same target atom, each in its own unit, from metres to ångströms. Zooming only changes each scene's scale around that point, so numbers stay small and nothing jitters.
- **Cross-fades between matching shapes.** The hero shoot, needle surface, chloroplast, granum, membrane and chlorophyll each appear in two neighbouring scenes at the same place and size.
- **An honest scale bar.** It is computed from the camera, at the surface you are looking at. This is a perspective view, so things nearer or farther than that surface look larger or smaller than the bar says.
- **Chemistry in code.** Chlorophyll is grown atom by atom from bond lengths and angles. The electron clouds are random draws from each atom's shells.
- **Light.** Every level has a sun with shadows, soft shade in corners, light through leaves and blur out of focus. In the forest, sunbeams are followed through the mist.
- **Loading in steps.** The forest is built in small steps, and its shaders compile in the background, so the page keeps responding and the bar counts work that is really finished. If the page cannot start, or the graphics card gives up, it says so.
- **Speed.** Atoms and lipids are flat squares shaded as spheres. The page picks a quality level that suits the computer and changes it as it goes. When you stop, it keeps refining the picture for a few seconds, with light from many points of the sky. `?q=0.4` forces a lighter version.

## How accurate is it?

Sizes, sources, guesses and simplifications are in [docs/references.md](docs/references.md). The stoma and leaf-cell sizes are my estimates, because I found no measurements for this species. Below the size of a chloroplast, colour is a convention. [docs/comparison-log.md](docs/comparison-log.md) records what looked wrong next to real pictures and what I changed, with before and after pictures.

## Checks

Open http://127.0.0.1:8851/dev/test.html. In about 30 seconds it runs 44 checks, including:

- the scale bar against objects of known size, on desktop and phone shapes
- the same picture after zooming in and back out, at every stop
- no sudden jump across 720 steps from forest to atom
- the formula and geometry of chlorophyll

## Licence

[MIT](LICENSE). Includes [three.js](https://threejs.org) r188, also [MIT](vendor/three/LICENSE).
