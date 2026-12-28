# Shapes

Get size right first. Work in metres and place something of known size (a door is 2.1 m, a cup 9 cm). A wrong scale makes every later step look wrong.

## Terrain
- Start with broad noise, add ridges only where the hills are, then erode. Erosion turns noise into land because water links the slopes: ridges, gullies, fans of soil.
- Run it once and keep the height map. Drops per grid cell matter more than the total: about 0.7 to 1.
- Protect lakes and the banks people stand on. Washed-down soil fills lakes, more so on a coarse grid, so a scene can lose its water only on phones.
- Place grass, trees and rocks from the same height and slope values. Nothing should be placed by hand on a surface that can change.

## Trees
- Space colonization: scatter points in the crown, let each branch tip grow toward the nearest ones, remove points that are reached. Branch radius follows `r^n = sum of child r^n`, with n about 2.3.
- Leaves grow on thin twigs only. Point leaf normals outward from the crown centre and do not flip them on the back side, or the crown fills with black specks.
- Three or four tree shapes, with turn, size and tint varied, already read as a forest.
- Blossom: petals notched at the tip, five to a flower, flowers in clusters, colour nearly white with pink at the centre.

## Buildings
- Shape grammar: building into storeys, storey into bays, bay into door, window or wall. Proportions stay right when the size changes.
- Round every edge slightly (3 to 12 mm). Real edges catch a thin line of light, and razor edges are a sure sign of 3D.
- Roofs, beams and eaves give the outline. Spend detail there before the walls.

## Many copies
- Anything repeated more than about 50 times becomes one instanced mesh.
- Vary turn, scale, tint and lean, and cluster the copies: nature leaves gaps.
- Use a lighter shape beyond about 20 m. For leaves: one seventh as many, three times larger.
- Wave function collapse suits tiles with matching edges (streets, floors). It does not suit organic shapes.

## Rocks
A ball with noise on it looks like a potato, and flat triangles look like an old game. Cut a ball with about 15 random planes, soften the edges where they meet, then add a little roughness. Join the points first, so the light runs smoothly over each face.

## Far mountains
Fine bumps vanish at a distance, so mountains turn into smooth lumps. Give the rock large features of its own, 5 to 50 m: tilted layers and gullies. Drop only what is smaller than a pixel.
Do not take that relief from screen derivatives of the height. Those are shared by blocks of 2 x 2 pixels, and far rock shows small squares. Work out the height three times per pixel instead, only where the ground is steep.
One-cell gullies from the erosion step catch a low sun as bright scratches: smooth steep ground slightly after eroding.

## Dunes
Wind builds a long gentle slope and sand slides down the other side at about 33 degrees. Bend the crest lines with noise and let the height fade in and out along them. Put the points close together near the camera and far apart at the horizon, and round far crests more, or they show beads. Ripples of 10 to 15 cm lie across the wind and stop on the steep side.

## Models from a file
Set the scale from the size of the model, since files come in metres, centimetres or anything else. Most carry one even roughness and look like plastic: keep their colours and pictures, add smudges and a soft contact shadow. Bevel visible edges in the modelling program; a shader cannot do that well.

## A stepped cliff
Ground made from a height map cannot stand upright: one step of the grid becomes a smooth, stretched wall. Describe a wall the other way round, by how far it stands out from a line, for each place along it and each height:
- about four ledges, broken into pieces of 2 to 3 m that sit a little higher or lower and stand out more or less
- large blocks of 2 m and small ones of 0.7 m from cell noise. Each has its own depth and tilt, with a dark crack around it. Bend the coordinates a little, or it looks like tiles
- fine noise last, and rock worn smoother where water runs
- keep it in front of the old hillside at every height, and let it sink into the hill at both ends
- save how open each point is to the sky (its depth against the average around it) in the mesh, and darken cracks with it. This holds up from every distance and costs nothing
- plants only where a ledge is flat enough and dry

Sources: [erosion, Sebastian Lague](https://github.com/SebLague/Hydraulic-Erosion), [space colonization, Runions and others](http://algorithmicbotany.org/papers/colonization.egwnp2007.html), [shape grammar, Müller and others](https://peterwonka.net/Publications/pdfs/2006.SG.Mueller.ProceduralModelingOfBuildings.final.pdf), [wave function collapse](https://github.com/mxgmn/WaveFunctionCollapse), [instanced vegetation, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis).
