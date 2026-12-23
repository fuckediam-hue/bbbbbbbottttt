import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const initSqlJs = require('sql.js/dist/sql-wasm-inline.js');
const SQL = await initSqlJs();

function normalizeParams(args) {
  if (args.length === 1 && Array.isArray(args[0])) {
    return args[0].map((v) => (v === undefined ? null : v));
  }
  return args.map((v) => (v === undefined ? null : v));
}

export class SqliteCompat {
  constructor(dbPath) {
    this.filePath = path.resolve(dbPath);
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    if (fs.existsSync(this.filePath)) {
      const buf = fs.readFileSync(this.filePath);
      this.db = new SQL.Database(new Uint8Array(buf));
    } else {
      this.db = new SQL.Database();
    }
  }

  save() {
    try {
      const data = this.db.export();
      fs.writeFileSync(this.filePath, Buffer.from(data));
    } catch {
      // Ignore write errors on read-only filesystems
    }
  }

  exec(sql) {
    this.db.exec(sql);
    this.save();
  }

  prepare(sql) {
    const self = this;
    return {
      get(...args) {
        const stmt = self.db.prepare(sql);
        try {
          const params = normalizeParams(args);
          if (params.length > 0) stmt.bind(params);
          if (!stmt.step()) return undefined;
          return stmt.getAsObject();
        } finally {
          stmt.free();
        }
      },
      all(...args) {
        const stmt = self.db.prepare(sql);
        const rows = [];
        try {
          const params = normalizeParams(args);
          if (params.length > 0) stmt.bind(params);
          while (stmt.step()) {
            rows.push(stmt.getAsObject());
          }
          return rows;
        } finally {
          stmt.free();
        }
      },
      run(...args) {
        const stmt = self.db.prepare(sql);
        try {
          const params = normalizeParams(args);
          if (params.length > 0) stmt.bind(params);
          stmt.step();
        } finally {
          stmt.free();
        }
        const changes = self.db.getRowsModified();
        self.save();
        return { changes };
      }
    };
  }
}
