# Building kit: rules every asset follows

Generated assets are core glTF 2.0 (no extensions), metres, Y up. Sources live in `tools/city/lib/<category>.mjs`;
`node tools/city/build.mjs <category>` writes `assets/city/library/<category>/*.gltf + .bin` and `<category>.json`.
Read `kit.mjs` (every helper has a comment with its options) and `lib/_example.mjs` before writing anything.

## Frames
- Building: origin on the ground at the middle of the FRONT wall. Front faces +Z (the street). Body runs to -Z: x in [-w/2, w/2], z in [-d, 0].
  Only stoops, awnings, canopies, fire escapes, signs, bays (<= 1.2 m) and cornices may reach z > 0 (max 3 m; cornices 1.2 m).
- `attached: true`: party walls. Side walls plain and exactly at x = +-w/2, nothing beyond them (cornice `ends: 0`). Back wall has simple windows.
- `corner: true`: front AND both side walls are finished facades. Detached buildings and towers finish all four sides (treat them as corner too).
- Props (`kind: 'prop'`): origin at the base on the ground; +Z points at the roadway (lamp arm reaches +Z, bench and bus shelter face +Z). Vehicles face +Z.
- Linear pieces (`kind: 'module'`: track, viaduct, fence, pier, bridge) run along X, centred on the origin, unless the brief says otherwise.

## Materials
Slot names are the keys of `MATS`; `slot#name` makes a second tint of the same material (`brick#accent`). Tint per building with `ways: [{ slot: '#hex', ... }, ...]`:
each entry is one colourway of the same geometry, so give 3-5 to anything repeated a lot. `col` on a call is a per-face vertex colour that multiplies the tint (use it for paint/metal).
Colours are albedo: stay muted. Bricks that look right: #a4705c red, #8d5f4e deep red, #b98d6f tan, #cdb898 buff, #d8d3c8 white, #7d6a5f brown, #6f6a68 charcoal, #b7a07f sand.
Stone: #d9cfb8 limestone, #cfc8bb grey limestone, #7d5a48 brownstone, #96745c light brownstone, #b9b4aa granite. Glass tints: #cfe4f2 blue, #bfe0d2 green, #d8c7a4 bronze, #9fb0bd dark.
Use the open-source pieces too: `k.mod(name, x, y, z, {sx, sy, map, skip})` places CC0 Quaternius Downtown modules (names in modules.json; pictures in the contact sheet named in your brief).

## Level of detail
`build(k)` runs twice: `k.lod` 0 (full) and 1 (`k.far` true). The facade helpers switch by themselves; wrap your own small stuff in `if (!k.far)`.
Budget, triangles LOD0 / LOD1: rowhouse or shop 3500/120, house 2500/150, mid-rise 8000/200, tower 12000/300 (a few heroes 18000), prop 1200/150 unless the brief says otherwise.
For tall buildings use `gridwall`, `curtain` (about 6 triangles per window); keep `punched` with detail 2 for the lower floors people see and detail 0-1 above.
Never put a texture-only flat wall where the viewer can walk up to it: windows, doors, storefronts are geometry.

## Quality bar
No two assets may be the same building with another height: vary massing, bay rhythm, window type, base, entrance, top, roof clutter, materials. Write a few parametric generator functions, then
call them with hand-picked, varied parameters. Every ground floor needs a real entrance; every roof needs something on it. No floating parts, gaps, z-fighting (keep coplanar faces 2+ cm apart),
inside-out faces or holes to see through (look from az 210 too). Names: lower_case, unique across the project, prefixed as the brief says. Names and signs are fictional: no real brands or real building names.

## Look at your work
`node tools/city/preview.mjs out.jpg 'category/pattern*' --cols 4 --px 420` then Read the jpg. Options: `--lod 1`, `--az 210` (back), `--el 5` (street view), `--zoom 2`, `--look x,y,z`,
`--row` (side by side along a street; add `--at x,y,z --look x,y,z --px 1600`). Render at most ~12 assets per call: the machine has 4 cores shared by many agents.

## Tags (the layout places buildings by tag; use these words, add 1-3 per asset)
core_tower fin_tower chi_tower lux_tower | core_mid chi_mid loft hotel | core_low shop_row corner_store restaurant entertainment supermarket mall bigbox gas_station parking_garage |
brownstone townhouse tenement queens_row prewar_apt postwar_apt projects garden_apt waterfront_condo suburb_house |
civic monument museum library church school university hospital fire_station police_station | warehouse factory powerplant port airport station
Manifest fields: name, w, d (footprint), floors, tags, attached, corner, weight (0.2 rare .. 3 common), ways, build. Lots in the rows are 30 m deep, so d <= 24 for row types; towers up to 60 x 60.
