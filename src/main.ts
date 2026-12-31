import {
  Command,
  normal,
  plan,
  ranking,
  legacyView,
  atVersion,
  oldEvent,
} from "./contract";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import {
  Module,
  Controller,
  UseGuards,
  Injectable,
  CanActivate,
  ExecutionContext,
  Post,
  Get,
  Body,
  Param,
  Query,
  Req,
  Res,
  ValidationPipe,
  HttpException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { JwtService, JwtModule } from "@nestjs/jwt";
import {
  IsIn,
  IsObject,
  IsString,
  IsInt,
  Min,
  Max,
  Matches,
  IsArray,
  ArrayUnique,
  ValidateIf,
} from "class-validator";
import { randomUUID, timingSafeEqual, createHash } from "node:crypto";
import { register, Histogram, Counter } from "prom-client";
import { db } from "./database";
import { Store, input } from "./store";
const { compare, planner } = require("../src/planner"),
  { infer } = require("../src/science");
const roles = ["director", "observer", "analyst"];
const env = process.env;
if (!env.DATABASE_URL) {
  env.JWT_SECRET ||= randomUUID();
  for (const role of roles)
    env[role.toUpperCase() + "_PASSWORD"] ||= role + "-local";
}
class Login {
  @IsIn(roles) name: string;
  @IsString() password: string;
}
class Decision {
  @Matches(/^[A-Za-z0-9_-]{1,100}$/) key: string;
  @IsInt() @Min(0) @Max(2147483646) version: number;
  @IsIn(["SAVE", "LOCK", "SEAL", "REPORT"]) action: string;
  @IsObject() payload: Record<string, unknown>;
}
class Search {
  @ValidateIf((_, v) => v !== undefined)
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  exclude?: string[];
}
class Score {
  @IsArray() @ArrayUnique() @IsString({ each: true }) ids: string[];
}
class Path {
  @Matches(/^[a-z0-9-]{1,40}$/) name: string;
}
class Version {
  @ValidateIf((_, v) => v !== undefined)
  @Matches(/^(0|[1-9][0-9]{0,9})$/)
  version?: string;
}
class Preview extends Version {
  @Matches(/^(\*|[A-Za-z0-9_-]+)$/) omit: string;
}
@Injectable()
class Guard implements CanActivate {
  constructor(private jwt: JwtService) {}
  canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    try {
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization || "")?.[1];
      if (!token) throw Error();
      req.actor = this.jwt.verify(token, {
        algorithms: ["HS256"],
        issuer: "umbra",
        audience: "console",
      }).sub;
      if (!roles.includes(req.actor)) throw Error();
      return true;
    } catch {
      throw new UnauthorizedException(
        "Sign in again. No campaign data was deleted.",
      );
    }
  }
}
@Controller()
class Public {
  constructor(private jwt: JwtService) {}
  @Post("login") login(@Body() a: Login) {
    const hash = (s: string) => createHash("sha256").update(s).digest();
    const user = a.name;
    const pw = env[user.toUpperCase() + "_PASSWORD"];
    if (!pw || !timingSafeEqual(hash(pw), hash(a.password)))
      throw new UnauthorizedException("Invalid login");
    return { token: this.jwt.sign({ sub: user }), role: user };
  }
  @Get("health") async health() {
    await db.query("SELECT 1");
    return {
      ok: true,
      release: env.RELEASE || "local",
      node: env.INSTANCE || "local",
      instance: env.INSTANCE || "local",
    };
  }
  @Get("metrics") async metrics(@Res() r: any) {
    r.type(register.contentType).send(await register.metrics());
  }
}
@Controller()
@UseGuards(Guard)
class Api {
  constructor(private s: Store) {}
  @Get("api/sky") sky() {
    const o = this.s.opening;
    return {
      ...o.sky,
      model: { ...o.weather.model, w: o.weather.model.logistic },
      stations: o.sky.stations.map((s: any) => {
        const site = o.sites.find((x: any) => x.id === s.id);
        return {
          ...s,
          p: site.q,
          predictions: site.pred.map((p: any) =>
            p.kind === "MISS"
              ? null
              : { start: p.first, end: p.last, duration: p.duration },
          ),
        };
      }),
    };
  }
  @Get("api/search") solve(@Query("exclude") exclude = "") {
    const a = input(() =>
      planner(this.s.opening, {
        exclude: exclude.split(",").filter(Boolean),
      }).search(),
    );
    return a.best
      ? { ...plan(a.best), examined: a.count, ms: a.ms }
      : { sites: [], examined: 0, message: "No feasible deployment" };
  }
  @Get("api/score") evaluate(@Query("sites") ids = "") {
    return input(() => plan(planner(this.s.opening).score(ids.split(","))));
  }
  @Get("api/compare") comparePlans(
    @Query("exclude") exclude = "",
    @Query("extra") extra = "0",
  ) {
    const p = input(() =>
      planner(this.s.opening, {
        exclude: exclude.split(",").filter(Boolean),
        extra: Number(extra),
      }),
    );
    const a = p.search(),
      optimum = plan(a.best),
      greedy = plan(p.greedy());
    return {
      budget: this.s.opening.sky.budget + Number(extra),
      optimum: optimum && { ...optimum, examined: a.count },
      greedy,
      difference: optimum ? optimum.score - greedy.score : null,
      threshold: plan(p.greedy(0.7)),
    };
  }
  @Get("api/night/:name") async current(
    @Param() p: Path,
    @Query("at") at?: string,
  ) {
    const a = await this.s.view(p.name, atVersion(at));
    return legacyView(a.opening, a.state);
  }
  @Get("api/night/:name/review") async review(
    @Param() p: Path,
    @Query("at") at?: string,
    @Query("omit") omit?: string,
  ) {
    const a = await this.s.view(p.name, atVersion(at));
    if (omit && omit !== "*" && !a.state.ids.includes(omit))
      throw new BadRequestException("Unknown site");
    const r = infer(a.opening, a.state, omit);
    return {
      ...r,
      ranking: ranking(r),
      verdict: r.verdict === "Inconclusive" ? r.verdict : r.rows[0].id,
    };
  }
  @Get("api/night/:name/events") async events(
    @Param() p: Path,
    @Query("at") at?: string,
  ) {
    const a = await this.s.view(p.name, atVersion(at));
    return a.events.map((e: any) => oldEvent(e, a.opening, p.name));
  }
  @Post("api/night/:name") submit(
    @Param() p: Path,
    @Body() c: Command,
    @Req() r: any,
  ) {
    return this.write(p, r, normal(c));
  }
  @Get("catalogue") catalogue() {
    return this.s.opening;
  }
  @Get("campaigns/:name") view(@Param() p: Path, @Query() q: Version) {
    return this.s.view(
      p.name,
      q.version === undefined ? undefined : Number(q.version),
    );
  }
  @Get("campaigns/:name/events") async history(
    @Param() p: Path,
    @Query() q: Version,
  ) {
    return (await this.view(p, q)).events;
  }
  @Get("campaigns/:name/export") async exportData(
    @Param() p: Path,
    @Query() q: Version,
    @Req() r: any,
  ) {
    if (r.actor !== "analyst") throw new ForbiddenException();
    return this.view(p, q);
  }
  @Post("campaigns/:name/events") async write(
    @Param() p: Path,
    @Req() r: any,
    @Body() b: Decision,
  ) {
    if (r.actor !== (b.action === "REPORT" ? "observer" : "director"))
      throw new ForbiddenException();
    return this.s.decide(p.name, { ...b, actor: r.actor }, r.id);
  }
  @Post("campaigns/:name/search") async search(
    @Param() p: Path,
    @Body() b: Search,
  ) {
    const a = await this.s.view(p.name);
    return input(() => compare(a.opening, b.exclude || []));
  }
  @Post("campaigns/:name/score") async score(
    @Param() p: Path,
    @Body() b: Score,
  ) {
    const a = await this.s.view(p.name);
    return input(() => planner(a.opening).score(b.ids));
  }
  @Get("campaigns/:name/preview") async preview(
    @Param() p: Path,
    @Query() q: Preview,
  ) {
    const a = await this.view(p, q);
    if (q.omit !== "*" && !a.state.ids.includes(q.omit))
      throw new BadRequestException("Unknown site");
    return infer(a.opening, a.state, q.omit);
  }
}
@Module({
  imports: [
    JwtModule.register({
      secret: env.JWT_SECRET,
      signOptions: { expiresIn: "45m", issuer: "umbra", audience: "console" },
    }),
  ],
  providers: [Store, Guard],
  controllers: [Public, Api],
})
class App {}
async function main() {
  await db.initialize();
  if (process.argv[2] === "migrate") {
    await db.runMigrations();
    return db.destroy();
  }
  if ((env.JWT_SECRET || "").length < 32)
    throw Error("Set JWT_SECRET (32+ characters)");
  const app = await NestFactory.create(App);
  const instance = env.INSTANCE || "local";
  const count = new Counter({
    name: "umbra_requests_total",
    help: "HTTP outcomes",
    labelNames: ["status"],
  });
  const latency = new Histogram({
    name: "umbra_seconds",
    help: "HTTP latency",
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10],
  });
  app.use((r: any, res: any, next: any) => {
    r.id = randomUUID();
    res
      .set("X-Request-Id", r.id)
      .set("X-Replica", instance)
      .set("X-Node", instance)
      .set("Cache-Control", "no-store");
    const start = performance.now();
    res.on("finish", () => {
      if (["/health", "/metrics"].includes(r.path)) return;
      const ms = performance.now() - start;
      latency.observe(ms / 1000);
      count.inc({ status: Math.floor(res.statusCode / 100) + "xx" });
      console.log(
        JSON.stringify({
          time: new Date(),
          request: r.id,
          instance,
          method: r.method,
          path: r.path,
          status: res.statusCode,
          ms,
        }),
      );
    });
    next();
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalFilters({
    catch(e: any, ctx: any) {
      const h = ctx.switchToHttp(),
        status = e instanceof HttpException ? e.getStatus() : 503;
      const msg = e instanceof HttpException ? (e.getResponse() as any) : null;
      h.getResponse()
        .status(status)
        .json({
          request: h.getRequest().id,
          status,
          message:
            msg?.message ||
            msg ||
            "Database or service unavailable. Retry with the same key.",
        });
    },
  });
  const express = require("express"),
    dir = process.cwd() + "/public";
  app.use(express.static(dir));
  app.use((req: any, res: any, next: any) =>
    req.method === "GET" &&
    (req.path === "/login" ||
      /^\/campaigns\/[^/]+\/(planning|observe|reconstruct)\/?$/.test(req.path))
      ? res.sendFile(dir + "/index.html")
      : next(),
  );
  await app.listen(
    Number(env.PORT || 3000),
    env.HOST || (env.DATABASE_URL ? "0.0.0.0" : "127.0.0.1"),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
