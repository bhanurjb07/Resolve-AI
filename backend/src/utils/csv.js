import fs from 'fs';
import { parse } from 'csv-parse';

// Stream a CSV file row by row as objects (header row = keys).
// Tolerant of broken lines: sample.csv, for example, ends with a truncated record.
export function readCsvRows(file) {
  return fs.createReadStream(file).pipe(
    parse({
      columns: true,
      relax_quotes: true,
      relax_column_count: true,
      skip_empty_lines: true,
    }),
  );
}
