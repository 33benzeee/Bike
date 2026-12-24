# Asset sources and licences

Everything in `assets/city/` is either made for this project or comes from the open-source packs below. Nothing here needs a fee,
and only the tree set asks for its licence text to be kept: `licenses/ez-tree_MIT_LICENSE.txt`.

| Part of the city | Where it comes from | Licence |
|---|---|---|
| Buildings, bridges, roads, street furniture, ships, aircraft, trains (`library/*` except `open_source`) | Built for this project with the three.js kit in `tools/city/` | Same as this repository |
| `library/downtown_kit` and ornaments on other buildings (cornices, windows, doors, brick trim) | Assembled from modules of the Quaternius Downtown City MegaKit, via `touhid-hz/shooter-asset-library` | CC0-1.0 |
| `library/open_source`: cars, buses, trucks, trees, shrubs, hydrants, signs, containers, boats | Packs in the next table | CC0-1.0, trees MIT |
| `textures/*.jpg` | Painted by `tools/city/make_textures.py`; `q_*.jpg` are Quaternius textures | Same as this repository; `q_*` CC0-1.0 |
| `textures/props/*` | From the packs in the next table | CC0-1.0, tree leaves MIT |
| Street grids, block sizes, building heights | Measured proportions of real American districts (no real map geometry is copied), see `tools/city/geo_notes.md` | Credit below |

## Open-source model packs in `library/open_source`

Counts include the low-detail versions. Each file also names its pack, author and licence in the `extras` of its glTF node.

| Pack | Author | Licence | Taken from | Page | Files (with LODs) |
|---|---|---|---|---|---|
| Quaternius LowPoly Cars | Quaternius | CC0-1.0 | `touhid-hz/shooter-asset-library` | https://quaternius.com | 34 |
| EZ-Tree textures | Geometry: this project; leaf image: Daniel Greenheck (ez-tree); bark: Poly Haven bark_willow_02 | MIT | `npm:@dgreenheck/ez-tree@1.1.0` | https://github.com/dgreenheck/ez-tree | 32 |
| 3D Vehicles Pack (OpenGameArt) | mehrasaur (Inborn Ninja) | CC0-1.0 | `zuujis-cc0/opengameart-3d-art-18` | https://github.com/zuujis-cc0/opengameart-3d-art-18 | 12 |
| EZ-Tree textures | Geometry: this project; leaf image: Daniel Greenheck (ez-tree) | MIT | `npm:@dgreenheck/ez-tree@1.1.0` | https://github.com/dgreenheck/ez-tree | 10 |
| Vehicles (OpenGameArt) | RayB2 | CC0-1.0 | `zuujis-cc0/opengameart-3d-art-18` | https://github.com/zuujis-cc0/opengameart-3d-art-18 | 10 |
| Quaternius LowPoly Modular Street | Quaternius | CC0-1.0 | `touhid-hz/shooter-asset-library` | https://quaternius.com | 7 |
| KayKit City Builder Bits 1.0 | Kay Lousberg (KayKit) | CC0-1.0 | `kaykit-game-assets/kaykit-city-builder-bits-1.0` | https://kaylousberg.itch.io/city-builder-bits | 6 |
| Kenney City Kit (Roads) / Car Kit | Kenney | CC0-1.0 | `touhid-hz/shooter-asset-library` | https://kenney.nl | 5 |
| Container (OpenGameArt) | rubberduck | CC0-1.0 | `zuujis-cc0/opengameart-3d-art-17` | https://github.com/zuujis-cc0/opengameart-3d-art-17 | 5 |
| Quaternius Downtown City MegaKit | Quaternius | CC0-1.0 | `touhid-hz/shooter-asset-library` | https://quaternius.com | 5 |
| Container ship empty (OpenGameArt) | Sketlux | CC0-1.0 | `zuujis-cc0/opengameart-3d-art-17` | https://github.com/zuujis-cc0/opengameart-3d-art-17 | 4 |
| Fire Hydrant (OpenGameArt) | kleenstudios | CC0-1.0 | `zuujis-cc0/opengameart-3d-art-17` | https://github.com/zuujis-cc0/opengameart-3d-art-17 | 3 |
| Patrol boat (OpenGameArt) | Sketlux | CC0-1.0 | `zuujis-cc0/opengameart-3d-art-17` | https://github.com/zuujis-cc0/opengameart-3d-art-17 | 2 |
| Icebreaker (OpenGameArt) | Sketlux | CC0-1.0 | `zuujis-cc0/opengameart-3d-art-17` | https://github.com/zuujis-cc0/opengameart-3d-art-17 | 2 |
| Poly Haven: exterior_aircon_unit | Monsta3D | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/exterior_aircon_unit | 2 |
| Poly Haven: modular_airduct_rectangular_01 | James Ray Cock | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/modular_airduct_rectangular_01 | 2 |
| 3D Bus (OpenGameArt) | ajanhallinta | CC0-1.0 | `zuujis-cc0/opengameart-3d-art-18` | https://github.com/zuujis-cc0/opengameart-3d-art-18 | 2 |
| Poly Haven: concrete_road_barrier_02 | Amal Kumar | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/concrete_road_barrier_02 | 1 |
| Poly Haven: concrete_road_barrier | Amal Kumar | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/concrete_road_barrier | 1 |
| Poly Haven: portable_generator | James Ray Cock | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/portable_generator | 1 |
| Poly Haven: modular_airduct_circular_01 | Riley Queen | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/modular_airduct_circular_01 | 1 |
| Poly Haven: outdoor_table_chair_set_01 | James Ray Cock | CC0-1.0 | `npm:fitout-assets@1.2.0` | https://polyhaven.com/a/outdoor_table_chair_set_01 | 1 |
| Poly Haven: water_manhole_cover | Raunox | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/water_manhole_cover | 1 |
| Poly Haven: planter_box_02 | James Ray Cock | CC0-1.0 | `npm:fitout-assets@1.2.0` | https://polyhaven.com/a/planter_box_02 | 1 |
| Poly Haven: security_camera_02 | Garrison Gager, Yann Kervran | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/security_camera_02 | 1 |
| Poly Haven: utility_box_01 | James Ray Cock | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/utility_box_01 | 1 |
| Poly Haven: utility_box_02 | James Ray Cock | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/utility_box_02 | 1 |
| Poly Haven: modular_electricity_poles | James Ray Cock | CC0-1.0 | `zuujis-cc0/polyhaven-models-industrial-and-infrastructure` | https://polyhaven.com/a/modular_electricity_poles | 1 |

Credits are given even where CC0 does not ask for them. CC0 status was read in the README or LICENSE of the mirror repositories; the
original web pages could not be opened from the build machine. The EZ-Tree package does not say where its leaf pictures first came from.

## Geographic reference

City proportions informed by Overture Maps Foundation data (overturemaps.org), release 2026-12-16.0. Contains information from
OpenStreetMap, (c) OpenStreetMap contributors, and Microsoft ML Buildings, available under the Open Database License (ODbL) 1.0.
Only statistics were used. New Meridian, its companies and its signs are fictional.

## Looked at and not used

Toy-style packs (KayKit furniture, Quaternius nature trees, most Kenney kits), models without a clear licence, GPL models and anything
with real brands were left out.
