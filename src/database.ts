import { Laptop } from "./local";
import {
  Column,
  DataSource,
  Entity,
  PrimaryColumn,
  MigrationInterface,
  QueryRunner,
} from "typeorm";
@Entity("campaigns")
export class Campaign {
  @PrimaryColumn("text") name: string;
  @Column("integer") version: number;
  @Column("jsonb") opening: any;
  @Column("jsonb") state: any;
}
@Entity("journal")
export class Journal {
  @PrimaryColumn("text") campaign: string;
  @PrimaryColumn("integer") version: number;
  @Column("text") key: string;
  @Column("text") actor: string;
  @Column("text") request: string;
  @Column("text") catalogue: string;
  @Column("text") model: string;
  @Column("jsonb") command: any;
  @Column("jsonb") state: any;
  @Column("jsonb") response: any;
  @Column("timestamptz") at: Date;
}
class CreateJournal1790000000001 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE campaigns (
 name text PRIMARY KEY CHECK(name ~ '^[a-z0-9-]{1,40}$'),
 version int NOT NULL CHECK(version>=0),opening jsonb NOT NULL,state jsonb NOT NULL,
 CHECK ((state->>'version')::int=version), CHECK(state->>'phase' IN ('Draft','Live','Sealed')));
 CREATE TABLE journal (
 campaign text REFERENCES campaigns(name),version int CHECK(version>0),
 key text NOT NULL,actor text NOT NULL, request text NOT NULL,at timestamptz NOT NULL DEFAULT clock_timestamp(),
 catalogue text NOT NULL,model text NOT NULL,command jsonb NOT NULL,state jsonb NOT NULL,response jsonb NOT NULL,
 PRIMARY KEY(campaign,version),UNIQUE(campaign,key),
 CHECK(actor=command->>'actor'),CHECK(key=command->>'key'),CHECK((command->>'version')::int+1=version),
 CHECK ((state->>'version')::int=version),CHECK(command->>'action' IN ('SAVE','LOCK','REPORT','SEAL')));`);
  }
  async down(q: QueryRunner) {
    await q.query("DROP TABLE journal,campaigns");
  }
}
class ProtectEvidence1790000000002 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`
 CREATE FUNCTION immutable_event() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN RAISE EXCEPTION 'Immutable campaign evidence'; END; $$;
 CREATE TRIGGER journal_guard BEFORE UPDATE OR DELETE OR TRUNCATE ON journal FOR EACH STATEMENT EXECUTE FUNCTION immutable_event();
 CREATE TRIGGER opening_guard BEFORE UPDATE OF opening ON campaigns FOR EACH ROW EXECUTE FUNCTION immutable_event();
 CREATE INDEX journal_time ON journal(at);
 `);
  }
  async down(q: QueryRunner) {
    await q.query(
      "DROP INDEX journal_time; DROP TRIGGER opening_guard ON campaigns; DROP TRIGGER journal_guard ON journal; DROP FUNCTION immutable_event()",
    );
  }
}
export const db = process.env.DATABASE_URL
  ? new DataSource({
      type: "postgres",
      url: process.env.DATABASE_URL,
      entities: [Campaign, Journal],
      synchronize: false,
      migrations: [CreateJournal1790000000001, ProtectEvidence1790000000002],
      extra: { connectionTimeoutMillis: 3000, statement_timeout: 10000 },
    })
  : new Laptop();
