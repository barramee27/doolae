# Doolae · Doi Suthep and Chiang Mai University

## Map data

[OpenFreeMap](https://openfreemap.org/) · [© OpenMapTiles](https://www.openmaptiles.org/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

The [land.json](./land.json) geographic database is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep the map data credits visible in the map view. These terms apply to the geographic database independently of the application's source code.

This local extract uses [OpenFreeMap planet vector tiles](https://tiles.openfreemap.org/planet) from the 20261122_124456_pt build at zoom 14, x 12692–12696 and y 7318–7321. Its WGS 84 bounds are 98.893–98.984° E and 18.773–18.841° N. The layer contains a selection of building footprints, roads, paths, water bodies, land cover and landmarks. Polygons were joined by category or selected by tile ownership. Road centerlines were clipped to tile bounds. Nearby matching ends at tile edges were snapped together. Coordinates use integer offsets from the southwest corner in millionths of a degree.

Building heights in metres come from the [OpenMapTiles building layer](https://openmaptiles.org/schema/#building). Its render heights include defaults and estimates. Small footprints were filtered more heavily beyond the campus and temple areas. The scene uses artistic models and scale adjustments. Coordinates and heights are illustrative and unsuitable for surveying or navigation.

## Terrain

The doi.bin and basin.bin elevation grids were resampled from [Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) using the Terrarium encoding. Global GMTED2010 and SRTM elevation data courtesy of the U.S. Geological Survey. See the [terrain providers and terms](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

## Landmarks

The Ang Kaew Reservoir, lakeside pavilion, CMU entrances and temple grounds use mapped local features. The central temple model uses a square footprint within the courtyard. The clock tower location is approximated from the campus roundabout north of the Engineering Entrance. [Chiang Mai University describes the clock tower and its history](https://www.cmu.ac.th/th/article/71ba1d44-2fb4-4fac-a813-00e4229d8902).

The ground.webp surface is a rendered illustration derived from the local land cover, roads, buildings and water polygons. The grove.bin file places procedural vegetation for visual scale. Tree positions are simulated. Neither file represents satellite imagery or a field survey.
