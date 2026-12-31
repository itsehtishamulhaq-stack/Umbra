// Optional one-time publication to the student's GitHub account.
const fs = require("node:fs"),
  path = require("node:path"),
  { execFileSync } = require("node:child_process");
const root = path.join(__dirname, ".."),
  folder = path.resolve(root, "..", "Umbra-241833-git"),
  bundle = path.join(__dirname, "Umbra.bundle");
const call = (cmd, args, cwd = root) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const gh = (...args) => call("gh", args);
const [act, expected, mode] = process.argv.slice(2);
if (act !== "--publish" || !expected || !["public", "private"].includes(mode))
  throw Error(
    "Usage: node project/publish.cjs --publish GITHUB_USERNAME public|private",
  );
const owner = gh("api", "user", "--jq", ".login");
if (owner.toLowerCase() !== expected.toLowerCase())
  throw Error("Select the correct GitHub account first.");
const repo = owner + "/Umbra-241833",
  branch = "feature/U4-recovery";
const file = path.join(root, "github-receipt.json");
const receipt = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file))
  : { repo, issues: {} };
function save() {
  fs.writeFileSync(file, JSON.stringify(receipt, null, 2));
}
if (receipt.repo !== repo) throw Error("Unexpected repository in receipt");
if (!fs.existsSync(folder))
  call("git", ["clone", "-b", branch, bundle, folder]);
const git = (...args) => call("git", args, folder);
if (
  git("rev-parse", "HEAD") !==
  call("git", ["bundle", "list-heads", bundle, "refs/heads/" + branch]).split(
    " ",
  )[0]
)
  throw Error("Release checkout differs from bundle");
if (!receipt.created && process.argv.includes("--existing")) {
  const info = JSON.parse(
    gh("repo", "view", repo, "--json", "isEmpty,visibility,url"),
  );
  if (!info.isEmpty || info.visibility !== mode.toUpperCase())
    throw Error("Choose an empty repository with the selected visibility.");
  receipt.created = info.url;
  save();
}
if (!receipt.created) {
  receipt.created = gh(
    "repo",
    "create",
    repo,
    "--" + mode,
    "--description",
    "Umbra observing network, CS 301 L",
  );
  save();
}
if (
  gh("repo", "view", repo, "--json", "visibility", "--jq", ".visibility") !==
  mode.toUpperCase()
)
  throw Error("Repository visibility differs from argument");
const remote = "https://github.com/" + repo + ".git";
git("push", remote, "refs/remotes/origin/main:refs/heads/main");
git("push", remote, "HEAD:refs/heads/" + branch, "--tags");
if (!receipt.project) {
  receipt.project = JSON.parse(
    gh(
      "project",
      "create",
      "--owner",
      owner,
      "--title",
      "Umbra 241833",
      "--format",
      "json",
    ),
  );
  save();
}
const n = String(receipt.project.number);
gh("project", "edit", n, "--owner", owner, "--visibility", "PRIVATE");
gh("project", "link", n, "--owner", owner, "--repo", repo);
const field = JSON.parse(
  gh("project", "field-list", n, "--owner", owner, "--format", "json"),
).fields.find((f) => f.name === "Status");
for (const s of require("./stories.json")) {
  if (!receipt.issues[s.id]) {
    receipt.issues[s.id] = gh(
      "issue",
      "create",
      "--repo",
      repo,
      "--title",
      s.id + " " + s.title,
      "--assignee",
      owner,
      "--body",
      [
        s.criteria,
        "Dependencies — " + s.depends,
        "Evidence — " + s.evidence,
        "Review — " + s.review,
      ].join("\n\n"),
    );
    save();
  }
  const item = JSON.parse(
    gh(
      "project",
      "item-add",
      n,
      "--owner",
      owner,
      "--url",
      receipt.issues[s.id],
      "--format",
      "json",
    ),
  );
  const status = field?.options?.find(
    (o) => o.name.toLowerCase() === (s.id === "U5" ? "todo" : "in progress"),
  );
  if (status)
    gh(
      "project",
      "item-edit",
      "--id",
      item.id,
      "--project-id",
      receipt.project.id,
      "--field-id",
      field.id,
      "--single-select-option-id",
      status.id,
    );
}
if (!receipt.pr) {
  receipt.pr = gh(
    "pr",
    "create",
    "--repo",
    repo,
    "--base",
    "main",
    "--head",
    branch,
    "--title",
    "U4: verify replica failure, journal integrity and restore",
    "--body",
    fs.readFileSync(path.join(__dirname, "PR.md"), "utf8") +
      "\n\nCloses " +
      receipt.issues.U4,
  );
  save();
}
gh("project", "item-add", n, "--owner", owner, "--url", receipt.pr);
console.log(receipt.pr, receipt.project.url);
