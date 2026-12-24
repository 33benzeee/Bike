# Layout recommendations from 20 measured areas

Numbers in `geo_stats.json` are measured from Overture Maps 2026-12-16.0, except the blocks marked general knowledge. All 20 areas were fetched. The recommendations below are rounded from them; right-of-way (ROW), lot depths, avenue-side storeys and the Federal setback are general knowledge; ROW was checked against measured building-to-building widths (e.g. 19.1 m measured on Midtown side streets vs 18.3 m legal). Metres throughout.

| District type (sample areas) | Block, lot line to lot line | ROW street / avenue | Lot w x d (building depth) | Storeys, share of buildings | Front setback | Net block coverage |
|---|---|---|---|---|---|---|
| Midtown core | 130-275 x 61 | 18 / 30 | 7.6 x 30 leftovers; merged 20-60 x 30 or 61 | <=6: 43%, 7-12: 20%, 13-20: 17%, 21-40: 14%, 41+: 6% | 0 | 80% |
| Old financial core | 70-200 x 35-110, irregular | 10-16 / 24 | 7-60 x 12-50 | <=6: 45%, 7-20: 30%, 21-40: 20%, 41+: 5% | 0 | 70% |
| Chicago-type core | 116 x 98, split by 5-6 m alley | 24 / 30 | 25-55 x 36 | <=6: 23%, 7-20: 39%, 21-40: 25%, 41+: 13% | 0 | 80% |
| Federal / monumental | 100-330 x 60-150 | 30 / 49 diagonal | 26-100 x 26-66 | 4-12, cornice cap 35-45 m | 0-6 | 55-60% |
| Brownstone rows (UWS, Harlem, Park Slope) | 150-230 x 61 | 18 / 24-30 (some 46) | 5.5-6.4 x 30.5 (16-22) | 3-5 (UWS 4-6); avenues 5-7, UWS 12-16 | 1-2 + stoop | 60-70% |
| Tenement | 175 x 59 | 18 / 24-30 | 7.6 x 30.5 (20-27) | 4: 16%, 5: 43%, 6: 20%, rest mixed | 0 | 60% |
| Mixed loft / low-rise (Williamsburg, LIC, West Loop) | 105-125 x 61-77 | 18-20 / 24-30 | 7.6 x 30 (15); lofts 25-38 x 30 | 2-4: 67-84%; a few 15-55 | 0 | 50-60% |
| Outer rows (Astoria, Jackson Hts) | 200 x 61 | 18 / 24-30 | 6-7.6 x 30.5 (16-17) | 2-3: 70-80%, 4-6: 17-26% | 2-3.5 | 58% |
| Boulevard apartments (Bronx) | 145 x 61 | 18 / 55 | 16-46 x 30 (22-31) | 5-6: 35%, 2-3: 49% | 0-2 | 60% |
| Garden suburb in city (Forest Hills) | 155 x 58-62, some curved | 18 / 30-61 | 10-16 x 30 (13) | 2-3: 79%; towers only on boulevard | 6 | 42% |
| Industrial waterfront | 215 x 61 | 18 / 37 under viaduct | 20-66 x 30-60, some 160-210 long | 1-3: 78%, 7-12: 10% | 0, plus yards | 55-65% |
| Rowhouse town (Georgetown) | 134 x 87, rear alley | 15-18 / 24 | 5.5-7 x 30 (15) | 2-3: 70% | 0-3 | 45% |
| Postwar suburb | 265 x 69, curved | 15 / 24 | 18 x 30 (house 14 x 11) | 1-1.5, few 2 | 8-10 | 27% |

**Rules that hold in most samples**

- The New York grid is about 80 m centre to centre on the short side almost everywhere; only the long side varies (140-260 m). That gives two back-to-back 30 m lots. Rear gap between rows: 19 m (tenement, UWS), 26-32 m (Harlem, Park Slope, Williamsburg, Queens).
- Attached is the default: 85-99% of buildings touch a neighbour in the NYC row and core areas, 44% in Forest Hills, 1% in the suburb.
- Heights have a long tail. Even in Midtown the median building is 32 m; only 10% exceed 125 m. Towers per km2 over 100 m / 150 m: Midtown 78 / 40, financial 94 / 31, Loop 59 / 23, Downtown Brooklyn 22 / 7, LIC 8 / 4.
- Buildings per km2 to aim for: core 300-600, rows 1,400-2,900, suburb about 950, industrial 250-800. Add 350-500 rear garages per km2 in outer rows.
- Street length (no service roads) is 17-22 km per km2 in dense areas. In the residential samples 53-79% of that is residential street, 11-42% primary + secondary, 2-26% tertiary.
- Turn the grid per district instead of using one: Manhattan and Harlem 29-30 degrees east of north, Chicago and DC 0/90, Brooklyn and Queens several angles that collide. Let wedge blocks form at the seams.
- Storey height: 3.4 m residential, 3.5-3.9 m office cores, 4.2-4.9 m lofts.

**Limits of the data**

- Storeys are derived from height, since floor counts are mostly missing. Heights are known for 43% of buildings in Georgetown, 83% in the Loop and 85% around the Mall. Levittown heights are machine-learned and read low (median 4.4 m); use 5-6.5 m to the ridge.
- Lots are not in the data; footprint width is the proxy. `floor_area_ratio_upper_bound_gross` overstates (tower height x podium area).
- Removed: underground station outlines, and heights over 60 m on buildings tagged 1-2 floors (unfinished towers).
- Red Hook and Williamsburg samples mix homes and industry; use `large_buildings_over_400m2` for the industrial part.

**Attribution** (only statistics were used, no geometry copied; a credit is still the safe choice, and this is not legal advice)

> City proportions informed by Overture Maps Foundation data (overturemaps.org), release 2026-12-16.0. Contains information from OpenStreetMap, © OpenStreetMap contributors, and Microsoft ML Buildings, available under the Open Database License (ODbL) 1.0, opendatacommons.org/licenses/odbl/1-0/. Some footprints: Esri Community Maps contributors, CC BY 4.0. Some heights: USGS lidar, public domain.

If real footprints or street lines are ever put into the model, ODbL share-alike may apply to that data. Keep them out.
