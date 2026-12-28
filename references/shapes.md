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

Sources: [erosion, Sebastian Lague](https://github.com/SebLague/Hydraulic-Erosion), [space colonization, Runions and others](http://algorithmicbotany.org/papers/colonization.egwnp2007.html), [shape grammar, Müller and others](https://peterwonka.net/Publications/pdfs/2006.SG.Mueller.ProceduralModelingOfBuildings.final.pdf), [wave function collapse](https://github.com/mxgmn/WaveFunctionCollapse), [instanced vegetation, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis).
