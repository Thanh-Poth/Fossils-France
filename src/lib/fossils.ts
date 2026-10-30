import data from '../../data/fossils.json' with { type: 'json' };
import type { Fossil } from './types.ts';

export const FOSSILS: Fossil[] = (data as { fossils: Fossil[] }).fossils;

export const FOSSIL_BY_ID: Record<string, Fossil> = Object.fromEntries(FOSSILS.map((f) => [f.id, f]));

export const DEFAULT_FOSSIL = 'ammonites';
