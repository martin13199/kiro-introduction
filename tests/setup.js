import { readFileSync } from 'node:fs';
import { _applyConfig } from '../js/config.js';

const config = JSON.parse(
  readFileSync(new URL('../config.json', import.meta.url), 'utf8'),
);
_applyConfig(config);
