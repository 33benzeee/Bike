// Writes the material table for the Python assembler
import fs from 'node:fs'; import { MATS, Kit } from './kit.mjs'; const t = {}; for (const k in MATS) t[k] = Kit.tintOf(k, {}); fs.writeFileSync(new URL('./mats.json', import.meta.url), JSON.stringify({ mats: MATS, tint: t }));
