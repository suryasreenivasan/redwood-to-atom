# Comparison log

The first version comes first, then the [graphics upgrade](#graphics-upgrade) that followed it and the [second one](#second-graphics-upgrade).

## First version

Each level was rendered, set beside the references in [references.md](references.md), corrected, and rendered again.

| Level | Round 1: what was wrong, and the fix | Round 2: what was wrong, and the fix |
|---|---|---|
| Forest, tree | Foliage read as big round leaves with pale halos. Redrew it as long drooping boughs around each trunk, and corrected edge blending | Light shafts ended in hard edges in the sky; faded them. Ferns were up to 4 m tall and hid the person; made them smaller |
| Branch | Straight rows of twigs in front of an empty background. Varied length and bend, and kept the forest visible for longer | Sky behind the trees was too dark; matched it to the fog |
| Shoot, needle | Bands too green next to the silvery underside in the photo. Made them paler | The dark line beside the midrib was too strong; softened it |
| Pores | Black polka dots; in real needles the wax makes stomata look pale from a distance. They now darken only up close | Neighbouring stomata did not match the modelled one; gave them guard cells and open slits |
| Stoma | Wax looked blocky, and the guard cells looked like camouflage. New bump mapping and finer spots | The scale bar measured the cells behind the surface, about 1.6 times off. It now measures the surface in view |
| Cell | Walls hardly showed, colours were neon, and chloroplasts looked like leopard print. Clearer walls, calmer greens | Only the bottom of the cell was in view, and the nucleus was grey. Moved the skin further out, reframed, tinted the nucleus |
| Chloroplast | Bright sheets drowned the dark grana that stand out in micrographs. Darkened the sheets, added grana | Sheets sliced through a starch grain; cleared a space around it. Darkened the sheets again |
| Granum | The cut face looked like a barcode. Redrew it as membranes with proteins and lipids | Surfaces inside the narrow gaps glowed; shaded them |
| Membrane | Mostly fat, with little protein. Packed in more protein and brought it to the cut | Proteins looked like cut gems after being simplified for speed; gave them smooth shading |
| Chlorophyll | Neighbouring pigments crowded it, and a second copy showed through. Dimmed them and moved the fade | A side chain ran into the ester group (hydrogens 0.9 Å apart). Searched for angles without clashes, then compared the ring with the PDB |
| Magnesium | Too few dots to read as a cloud, and a visible dither pattern. More dots; the balls now shrink into the clouds | Nitrogen clouds are now clear, at the right distance from magnesium |

Still not right after this: twigs on the hero branch are too regular, and the grana are less crowded than in most micrographs. The upgrade below deals with both.

## Graphics upgrade

The same view before and after, at 1920 x 1080.

![Forest, before and after](before-after/forest.jpg)
![Tree, before and after](before-after/tree.jpg)
![Branch, before and after](before-after/branch.jpg)
![Needle, before and after](before-after/needle.jpg)
![Cell, before and after](before-after/cell.jpg)
![Chloroplast, before and after](before-after/chloroplast.jpg)
![Membrane, before and after](before-after/membrane.jpg)

### What looked fake, worst first

1. **Forest:** flat grey fog, thin trees that all looked like the same cone, bare ground, nothing to show the size.
2. **Tree:** painted stripes for bark, with sharp black lines. Boughs like banana leaves.
3. **Branch:** twigs as regular as a comb, big round leaves close to the camera, an empty teal background.
4. **Shoot and needle:** one flat green, like plastic, with no light coming through and nothing behind.
5. **Chloroplast:** few stacks and a lot of empty space.
6. **Cell:** washed out, spots like leopard print, walls hard to see.
7. **Pores and stoma:** guard cells like camouflage, smeared wax.
8. **Granum:** a barcode that shimmered.
9. **Membrane:** proteins like lumps of clay, with no shade where things touch.
10. **Chlorophyll and magnesium:** right, but flat and too dark around the molecule.

### Every level: light

Colours are now added up as light and then turned into a picture the way film does it. Each level has a sun with real shadows, soft shade in corners, light shining through leaves, and blur in front of and behind the subject. Mist lies in the valley, and beams of sun come through gaps in the canopy.

### Round by round

| Level | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Forest, tree | New trees: fluted trunks, bare for a long way up, whole boughs with hanging sprays. Shadows and mist | Bark was still striped: rebuilt as interlocking plates. Ferns, shrubs, fallen logs and a far tree line | Bark ridges made longer, crowns fuller, sunbeams added. The floor looked like a lawn: now clumps of sorrel over dark litter. The walker had become invisible: now in an orange cape |
| Branch | Twigs and shoots now grow with gaps, bends and uneven lengths. The forest shows behind, out of focus | Round leaves on nearby boughs replaced by real sprays | The limb now swells where it leaves the trunk. White specks were leaves shining like mirrors when seen edge-on: fixed |
| Shoot, needle | Light through the needles, brown tips, water drops, foliage behind | Less glare, and undersides of the right paleness | |
| Pores, stoma | Wax drawn as fine rods, guard cells you can see into | Pointed cells and shiny patches removed, the raised collar matched to its neighbours | |
| Cell | Deeper greens, clearer walls, blur with distance | Softer spots on the chloroplasts, purple nucleus, calmer hero chloroplast | |
| Chloroplast, granum | Stacks packed as tightly as in micrographs, starch, enzyme grains | Proteins on the cut face vary in size and spacing. The fine lines soften when they get too small to draw | |
| Membrane | Proteins built from beads, with shade where they touch | Smoother surfaces, clearer colours | |
| Chlorophyll, magnesium | Reflections and shadows on the atoms, a soft glow under the dots | The surroundings lifted out of black | |

On a phone, the cut through the granum and the electron clouds arrived too late, because they followed the height of the picture. They now follow its short side.

### Speed

Measured on a laptop with Intel UHD graphics at 1366 x 768, old and new in turn. Times are milliseconds per picture, averaged over the 13 stops.

| | Before | After |
|---|---|---|
| The running page, choosing its own quality level | 21.9 | 22.9 |
| Full quality, forced | 25.4 | 32.8 |
| First picture, first visit (seconds) | 1.6 | 4.2 to 4.9 |
| Every level ready, first visit (seconds) | 2.5 | 10 |

There are seven quality levels. The page times the forest to pick the first one, then moves up or down as it goes. Lower levels draw fewer pixels, and the last two also drop effects. When you stop, it draws one picture at full quality. `dev/bench.js`, `dev/live.html` and `dev/load.html` repeat these measurements.

### Still not right

- From far away, the tree crowns still look a little like stacked shelves.
- The bark plates are cleaner and more regular than real bark, which also has moss, scars and burns.
- The first visit takes about 3 seconds longer, while the browser prepares the new shaders.
- Granum and membrane are still the slowest stops, at about 25 to 35 pictures a second.

## Second graphics upgrade

Before is the version above. After is the new one, once the picture has been refined.

![Forest, before and after](before-after/2-forest.jpg)
![Tree, before and after](before-after/2-tree.jpg)
![Branch, before and after](before-after/2-branch.jpg)
![Granum, before and after](before-after/2-granum.jpg)

| What looked wrong | What changed |
|---|---|
| From far away each bough was one smooth brush stroke, like stacked shelves | The needles blur away at that distance, but the tufts they grow in should not. Tufts and the dark gaps between them are put back |
| Sky showed in slits beside the trunks | Shaded sprays now hang behind each trunk |
| Bark like painted stripes. A first try was worse: dark, with orange flecks | Narrow furrows with stringy edges, cinnamon under weathered grey, and single fibres close up. Some trees have old burns at the foot |
| Shade was only an estimate | When you stop, the page draws the view up to 64 more times and shows the average. Each pass moves the picture by part of a pixel and the eye by part of a lens, and every second pass lights the scene from a new point of the sky, with its own shadows |
| The granum looked ruled | Its discs vary in width, sit a little askew and bend together |

### Speed

Same laptop, with other programs running. Milliseconds per picture.

| | Before | After |
|---|---|---|
| The running page, choosing its own quality level | 25.8, mostly at its lowest level | 25.1, mostly at 60 to 72% sharpness with all effects |
| Fixed quality, all 13 stops, in turn | 59.6 | 58.1 |
| Forest only, fixed quality | 68.5 | 75.4 |
| Granum only, fixed quality | 104 | 91.2 |
| First picture, first visit (seconds) | 8.3 | 9.1 |

The laptop was busy, so compare the columns with each other and not with the earlier table. Shadow lookups are now written so that the graphics card can skip the ones it does not need. Computers that are fast enough now also get sharper levels, up to twice the screen's basic resolution; this laptop does not reach them, so they were not timed.

### Still not right

- A few boughs that face the sun still look pale and flat at 14 m.
- On this laptop a stopped picture takes several seconds to finish, though most of the change comes in the first two or three.
- The wind stops while a picture is refined.
- The forest view costs about 10% more than before.
