# New Meridian

A complete fictional American city as ready-made 3D models: about 11 x 9 km, over 100,000 buildings, streets, highways, bridges,
parks, port, airport and rail. New York is the main model, with a Chicago-style Loop and a Washington-style capital district, and
suburbs on two sides.

![New Meridian from the harbour](../../docs/new-meridian.jpg)

**Look at it:** open `city.html` from the repository root (`npm start`, then `http://localhost:8080/city.html`). It works on a phone:
stick to move, drag to look, arrows to go up and down, menu to jump between districts.

## Folders

| Folder | What is in it |
|---|---|
| `downtown/` | Midtown, The Loop, Loftside, Borough Center |
| `financial_district/` | Financial District |
| `residential/` | Rowhouses, tenements and apartment districts, nine of them |
| `commercial/` | Eastfield Center shopping strip and Eastfield Mall |
| `industrial/` | Red Harbor, Westworks, Port Meridian |
| `government/` | Capital District and the National Mall |
| `suburbs/` | Eastfield and Oakfield |
| `parks/` | Each park as its own model |
| `infrastructure/` | Airport, Grand Station, power station, rail and elevated subway, waterfront |
| `landmarks/` | University campus, ballpark, arena |
| `roads_highways/` | `streets/` (roads, pavements, crossings, signals, lights, signs, parked cars) and `highways.gltf` |
| `bridges/` | Each big bridge as its own model |
| `library/` | Every building, vehicle and prop as its own model, for reuse |
| `overview/new_meridian_overview.glb` | The whole city in one light file, for a map or a far backdrop |
| `textures/` | Shared pictures |
| `city_index.json` | List of every file with its district, position, size and triangle count |

Big districts are cut into sections of about 1 km: `midtown_01.gltf`, `midtown_02.gltf` and so on.

## Putting it in a game

- **Every file shares the same origin and scale.** Load any set of files at position 0, 0, 0 and they line up. Nothing has to be placed by hand.
- 1 unit = 1 metre, Y up, X east, Z south. Roads are at height 0, pavements at 0.15, water at -2.5, highway decks at 8.
- **Keep the folder structure.** Section files point at the shared models in `library/` and `textures/`, so copy all of `assets/city/`.
- Each building or prop is one named node. Equal pieces share one mesh, so they can be drawn as instances.
- `*_lod1.gltf` is the same section with simple buildings, for the distance. Load the full file nearby and the `_lod1` file far away.
- **Do not load the whole city at full detail at once.** It is about a billion triangles. Load sections around the player, as `city.html` does.
- Format: plain glTF 2.0 without extensions. Three.js, Blender, Unity (glTFast), Unreal and Godot read it.

In three.js:

```js
const index = await (await fetch('assets/city/city_index.json')).json();
const file = index.components.find((c) => c.name === 'midtown_01' && c.lod === 0).file;
scene.add((await new GLTFLoader().loadAsync('assets/city/' + file)).scene);
```

`min` and `max` in the index tell which sections are near the player.

## Library pieces

Buildings have their origin at the middle of the front wall, at pavement level, and face +Z. Vehicles face +Z; trains, ships and
aircraft lie along X. Names ending in `_c1`, `_c2` are colour versions. Low-detail versions end in `_lod1`.

## Rebuilding

Not needed to use the models. `node tools/city/build.mjs` makes the library and `python tools/city/assemble.py` lays out the city
(about two minutes; needs `pip install numpy shapely mapbox_earcut`). `tools/city/KIT.md` explains how to add a building.

Sources and licences: [ASSET_SOURCES.md](ASSET_SOURCES.md).
