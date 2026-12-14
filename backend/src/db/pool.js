import pg from 'pg';
import { config } from '../config.js';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 5 });

// pgvector accepts vectors as a string like "[0.1,0.2,0.3]"
export function toVectorLiteral(values) {
  return `[${values.join(',')}]`;
}
