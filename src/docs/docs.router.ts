import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";

const require = createRequire(import.meta.url);

const OPENAPI_FILE = fileURLToPath(
  new URL("../../docs/openapi.yaml", import.meta.url),
);
const SWAGGER_UI_DIR = path.dirname(
  require.resolve("swagger-ui-dist/package.json"),
);

// Only the files the page uses. The package also has a demo index.html that
// loads an external example API, so the folder is not served as a whole.
const SWAGGER_UI_ASSETS = [
  "swagger-ui.css",
  "swagger-ui-bundle.js",
  "favicon-16x16.png",
  "favicon-32x32.png",
];

// `validatorUrl: null` keeps Swagger UI from calling its online validator.
const PAGE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>mediateka-api: API documentation</title>
    <link rel="stylesheet" href="/docs/swagger-ui.css" />
    <link rel="icon" type="image/png" href="/docs/favicon-32x32.png" sizes="32x32" />
    <link rel="icon" type="image/png" href="/docs/favicon-16x16.png" sizes="16x16" />
    <style>
      body { margin: 0; background: #fafafa; }
    </style>
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/docs/swagger-ui-bundle.js"></script>
    <script>
      window.ui = SwaggerUIBundle({
        url: "/docs/openapi.yaml",
        dom_id: "#swagger-ui",
        validatorUrl: null,
        deepLinking: true,
      });
    </script>
  </body>
</html>
`;

export const docsRouter = Router();

// Matches both /docs and /docs/.
docsRouter.get("/", (_req, res) => {
  res.type("html").send(PAGE);
});

docsRouter.get("/openapi.yaml", (_req, res) => {
  res.type("yaml").sendFile(OPENAPI_FILE);
});

for (const file of SWAGGER_UI_ASSETS) {
  docsRouter.get(`/${file}`, (_req, res) => {
    res.sendFile(path.join(SWAGGER_UI_DIR, file));
  });
}
