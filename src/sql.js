function sqliteSql(db) {
  let chain = Promise.resolve();
  const gate = (fn) => {
    const run = chain.then(fn, fn);
    chain = run.then(
      () => void 0,
      () => void 0
    );
    return run;
  };
  const api = {
    dialect: "sqlite",
    async all(sql, params = []) {
      const bound = bindSqlite(sql, params);
      return db.prepare(bound.sql).all(...bound.values);
    },
    async one(sql, params = []) {
      const bound = bindSqlite(sql, params);
      return db.prepare(bound.sql).get(...bound.values);
    },
    async run(sql, params = []) {
      const bound = bindSqlite(sql, params);
      const info = db.prepare(bound.sql).run(...bound.values);
      return { changes: info.changes, id: Number(info.lastInsertRowid) };
    },
    transaction(fn) {
      return gate(async () => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const result = await fn(api);
          db.exec("COMMIT");
          return result;
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      });
    },
    async close() {
      db.close();
    }
  };
  return api;
}
function postgresSql(pool) {
  return {
    dialect: "postgres",
    async all(sql, params = []) {
      const bound = bindPostgres(sql, params);
      const result = await poolQuery(pool, bound.text, bound.values);
      return result.rows;
    },
    async one(sql, params = []) {
      const rows = await this.all(sql, params);
      return rows[0];
    },
    async run(sql, params = []) {
      const bound = bindPostgres(sql, params);
      const result = await poolQuery(pool, bound.text, bound.values);
      const row = result.rows[0];
      return { changes: result.rowCount ?? 0, id: Number(row?.id ?? 0) };
    },
    async transaction(fn) {
      const client = await pool.connect();
      const tx = clientSql(client);
      try {
        await client.query("BEGIN");
        const result = await fn(tx);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    }
  };
}
function clientSql(client) {
  return {
    dialect: "postgres",
    async all(sql, params = []) {
      const bound = bindPostgres(sql, params);
      const result = await client.query(bound.text, bound.values);
      return result.rows;
    },
    async one(sql, params = []) {
      const rows = await this.all(sql, params);
      return rows[0];
    },
    async run(sql, params = []) {
      const bound = bindPostgres(sql, params);
      const result = await client.query(bound.text, bound.values);
      const row = result.rows[0];
      return { changes: result.rowCount ?? 0, id: Number(row?.id ?? 0) };
    },
    transaction() {
      return Promise.reject(new Error("nested transactions are not used"));
    },
    async close() {
      return void 0;
    }
  };
}
async function poolQuery(pool, text, values) {
  const client = await pool.connect();
  try {
    return await client.query(text, values);
  } finally {
    client.release();
  }
}
function bindSqlite(sql, params) {
  if (Array.isArray(params)) return { sql, values: params };
  return { sql, values: [params] };
}
function bindPostgres(sql, params) {
  if (Array.isArray(params)) {
    let index = 0;
    return { text: sql.replace(/\?/g, () => `$${++index}`), values: params };
  }
  const values = [];
  const seen = /* @__PURE__ */ new Map();
  const text = sql.replace(/@([A-Za-z_][A-Za-z0-9_]*)/g, (_match, name) => {
    const existing = seen.get(name);
    if (existing) return `$${existing}`;
    values.push(params[name]);
    seen.set(name, values.length);
    return `$${values.length}`;
  });
  return { text, values };
}
export {
  bindPostgres,
  postgresSql,
  sqliteSql
};
