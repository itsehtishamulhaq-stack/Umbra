import {
  Injectable,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { db } from "./database";
import Redis from "ioredis";
import { Counter } from "prom-client";
import { isDeepStrictEqual } from "node:util";
import { legacyView } from "./contract";
const { open } = require("../src/planner"),
  { initial, apply, validate, publication } = require("../src/science");
const metrics = new Counter({
  name: "umbra_cache_total",
  help: "Read cache outcomes",
  labelNames: ["outcome"],
});
const accepted = new Counter({
  name: "umbra_decisions_total",
  help: "Committed decisions",
});
export function input(fn: () => any) {
  try {
    return fn();
  } catch (e: any) {
    throw new BadRequestException(e.message);
  }
}
@Injectable()
export class Store {
  opening = open(
    require("../data/sky.json"),
    require("../data/model.json"),
    process.env.RELEASE || "241833-r2",
  );
  redis = !process.env.REDIS_URL
    ? undefined
    : new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
        enableOfflineQueue: false,
        maxRetriesPerRequest: 0,
        commandTimeout: 250,
      });
  constructor() {
    this.redis?.on("error", () => {});
  }
  async view(name: string, v?: number) {
    const [head] = await db.query(
      "SELECT version FROM campaigns WHERE name=$1",
      [name],
    );
    const version = v ?? head?.version ?? 0;
    if (version > (head?.version ?? 0))
      throw new BadRequestException("No such decision yet");
    let key = "umbra:v1:" + name + ":" + version;
    if (this.redis && head && version > 0) {
      try {
        let hit = await this.redis.get(key);
        metrics.inc({ outcome: hit ? "hit" : "miss" });
        if (hit) return JSON.parse(hit);
      } catch {
        metrics.inc({ outcome: "offline" });
      }
    }
    const opening = head
      ? (
          await db.query("SELECT opening FROM campaigns WHERE name=$1", [name])
        )[0].opening
      : this.opening;
    const events = version
      ? await db.query(
          "SELECT version,command,state,request,at,model,catalogue FROM journal WHERE campaign=$1 AND version<=$2 ORDER BY version",
          [name, version],
        )
      : [];
    if (events.length !== version) throw Error("Journal unavailable");
    const state = events.at(-1)?.state ?? initial();
    const result = {
      campaign: name,
      opening,
      events,
      state,
      result: publication(opening, state),
    };
    if (version && this.redis)
      void this.redis
        .set(key, JSON.stringify(result), "EX", 60)
        .catch(() => {});
    return result;
  }
  async decide(name: string, c: any, request: string) {
    const outcome = await db.transaction(async (tx: any) => {
      await tx.query("SET LOCAL lock_timeout='3s'");
      await tx.query(
        "INSERT INTO campaigns(name,version,opening,state) VALUES ($1,0,$2,$3) ON CONFLICT DO NOTHING",
        [name, this.opening, initial()],
      );
      const [row] = await tx.query(
        "SELECT * FROM campaigns WHERE name=$1 FOR UPDATE",
        [name],
      );
      const command = {
        ...c,
        payload: input(() => validate(c.action, c.payload, row.opening)),
      };
      const [old] = await tx.query(
        "SELECT command,response FROM journal WHERE campaign=$1 AND key=$2",
        [name, c.key],
      );
      if (old) {
        if (!isDeepStrictEqual(old.command, command))
          throw new ConflictException(
            "Key already used for a different command",
          );
        return { fresh: false, response: old.response };
      }
      if (
        command.action === "REPORT" &&
        row.state.phase === "Live" &&
        row.state.version === command.version &&
        !row.state.ids.includes(command.payload.site)
      )
        throw new BadRequestException("Site was not deployed");
      let state;
      try {
        state = apply(row.opening, row.state, command);
      } catch (e: any) {
        throw new ConflictException(e.message);
      }
      const response = {
        ...legacyView(row.opening, state),
        campaign: name,
        version: state.version,
        key: c.key,
        request,
        phase: state.phase,
      };
      await tx.query("UPDATE campaigns SET version=$2,state=$3 WHERE name=$1", [
        name,
        state.version,
        state,
      ]);
      await tx.query(
        "INSERT INTO journal(campaign,version,key,actor,request,catalogue,model,command,state,response) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [
          name,
          state.version,
          c.key,
          c.actor,
          request,
          row.opening.catalogue,
          row.opening.weather.model.id,
          command,
          state,
          response,
        ],
      );
      return { fresh: true, response };
    });
    if (outcome.fresh) accepted.inc();
    return outcome.response;
  }
}
