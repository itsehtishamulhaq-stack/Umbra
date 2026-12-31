// Static React delivery behind NGINX. This process has no database connection.
const express = require("express"),
  path = require("node:path");
const web = express(),
  root = path.resolve(__dirname, "../public");
web.use(express.static(root));
web.get(/.*/, (_, response) =>
  response.sendFile(path.join(root, "index.html")),
);
web.listen(5173, process.env.WEB_HOST || "127.0.0.1");
