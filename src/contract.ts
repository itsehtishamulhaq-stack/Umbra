import {
  IsIn,
  IsInt,
  Min,
  Matches,
  ValidateIf,
  IsArray,
  IsString,
  Max,
} from "class-validator";
import { BadRequestException } from "@nestjs/common";
const { infer } = require("../src/science");
export class Command {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key: string;
  @IsInt() @Min(0) version: number;
  @IsIn(["plan", "lock", "report", "seal"]) action: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @IsString({ each: true })
  sites?: string[];
  @ValidateIf((_, v) => v !== undefined) @IsString() station?: string;
  @ValidateIf((_, v) => v !== undefined)
  @IsIn(["HIT", "MISS", "CLOUD"])
  kind?: string;
  @ValidateIf((_, v) => v !== undefined) @IsInt() @Min(1) revision?: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(-60000)
  @Max(60000)
  start?: number;
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(-60000)
  @Max(60000)
  end?: number;
}
export function normal(c: Command) {
  const { key, version, action, ...fields } = c;
  const names: Record<string, string> = {
    sites: "ids",
    station: "site",
    start: "first",
    end: "last",
  };
  const payload = Object.fromEntries(
    Object.entries(fields)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [names[k] || k, v]),
  );
  return {
    key,
    version,
    action: action === "plan" ? "SAVE" : action.toUpperCase(),
    payload,
  };
}
export function plan(p: any) {
  return p
    ? {
        ...p,
        sites: p.ids,
        pairs: p.pairs.map((a: any) => ({
          ...a,
          left: a.pair.split(" / ")[0],
          right: a.pair.split(" / ")[1],
          gain: a.contribution,
        })),
      }
    : null;
}
export function ranking(r: any) {
  return r.rows.map((d: any) => ({
    ...d,
    p: d.probability,
    value: Math.exp(d.log),
    factors: d.effects.map((e: any) => ({
      station: e.site,
      likelihood: Math.exp(e.logFactor),
    })),
  }));
}
export function legacyView(o: any, s: any) {
  return {
    phase: s.phase,
    version: s.version,
    sites: s.ids,
    reports: Object.values(s.readings).map((r: any) => ({
      station: r.site,
      kind: r.kind,
      revision: r.revision,
      ...(r.network ? { start: r.first, end: r.last } : {}),
    })),
    plan: plan(s.plan),
    posterior: ranking(infer(o, s)),
  };
}
export function atVersion(at?: string) {
  if (at === undefined) return undefined;
  if (!/^(0|[1-9][0-9]{0,9})$/.test(at))
    throw new BadRequestException("Invalid version");
  return +at;
}
export function oldEvent(e: any, o: any, name: string) {
  const { actor, action, key, version, payload: p } = e.command;
  return {
    ...e,
    actor,
    key,
    campaign: name,
    snapshot: legacyView(o, e.state),
    command: {
      key,
      version,
      action: action === "SAVE" ? "plan" : action.toLowerCase(),
      ...(p.ids
        ? { sites: p.ids }
        : p.site
          ? {
              station: p.site,
              revision: p.revision,
              kind: p.kind,
              ...(p.kind === "HIT" ? { start: p.first, end: p.last } : {}),
            }
          : {}),
    },
  };
}
