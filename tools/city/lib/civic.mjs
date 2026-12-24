// Civic architecture: monuments, government, museums, churches, schools, hospitals, emergency services and park monuments
import { monuments } from './_civic_monuments.mjs';
import { gov } from './_civic_gov.mjs';
import { culture } from './_civic_culture.mjs';
import { faith, learning } from './_civic_faith.mjs';
import { service, props } from './_civic_service.mjs';
export const assets = [...monuments, ...gov, ...culture, ...faith, ...learning, ...service, ...props];
