// Single-process laptop profile only. Network deployments always use PostgreSQL.
export class Laptop {
  file: any;
  tail: Promise<any> = Promise.resolve();
  async initialize() {
    const { DatabaseSync } = require("node:sqlite");
    this.file = new DatabaseSync(process.env.DB_FILE || "umbra-241833.sqlite");
    this.file
      .exec(`CREATE TABLE IF NOT EXISTS campaigns(name TEXT PRIMARY KEY,version INTEGER,opening TEXT,state TEXT);
 CREATE TABLE IF NOT EXISTS journal(campaign TEXT,version INTEGER,key TEXT,actor TEXT,request TEXT,catalogue TEXT,model TEXT,command TEXT,state TEXT,response TEXT,at TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(campaign,version),UNIQUE(campaign,key));`);
  }
  async runMigrations() {}
  async destroy() {
    this.file.close();
  }
  private async execute(sql: string, args: any[] = []) {
    if (sql.startsWith("SET LOCAL")) return [];
    const params: any[] = [];
    const text = sql.replace(" FOR UPDATE", "").replace(/\$(\d+)/g, (_, n) => {
      const arg = args[+n - 1];
      params.push(typeof arg === "object" ? JSON.stringify(arg) : arg);
      return "?";
    });
    const q = this.file.prepare(text);
    if (!sql.startsWith("SELECT")) {
      q.run(...params);
      return [];
    }
    return q.all(...params).map((row: any) => {
      for (const k of ["opening", "state", "command", "response"])
        if (row[k]) row[k] = JSON.parse(row[k]);
      return row;
    });
  }
  async query(sql: string, args: any[] = []) {
    await this.tail;
    return this.execute(sql, args);
  }
  transaction(handler: any) {
    const op = this.tail.then(async () => {
      this.file.exec("BEGIN IMMEDIATE");
      try {
        const result = await handler({ query: this.execute.bind(this) });
        this.file.exec("COMMIT");
        return result;
      } catch (e) {
        this.file.exec("ROLLBACK");
        throw e;
      }
    });
    this.tail = op.then(
      () => {},
      () => {},
    );
    return op;
  }
}
