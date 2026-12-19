import { readFileSync } from "node:fs";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../app.ts";

const openapi = readFileSync(
  new URL("../../docs/openapi.yaml", import.meta.url),
  "utf8",
);

describe("GET /docs", () => {
  it("serves the Swagger UI page without a session", async () => {
    const res = await request(app).get("/docs");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^text\/html/);
    expect(res.text).toContain('url: "/docs/openapi.yaml"');
  });

  it("serves the same page at /docs/", async () => {
    const page = await request(app).get("/docs");
    const res = await request(app).get("/docs/");

    expect(res.status).toBe(200);
    expect(res.text).toBe(page.text);
  });

  it("loads only local files and turns off the online validator", async () => {
    const res = await request(app).get("/docs");

    expect(res.text).not.toMatch(/https?:\/\//);
    expect(res.text).toContain("validatorUrl: null");
  });
});

describe("GET /docs/openapi.yaml", () => {
  it("returns the description file as YAML", async () => {
    const res = await request(app).get("/docs/openapi.yaml");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/yaml/);
    expect(res.text).toBe(openapi);
  });
});

describe("Swagger UI assets", () => {
  it.each([
    ["/docs/swagger-ui.css", /^text\/css/],
    ["/docs/swagger-ui-bundle.js", /javascript/],
    ["/docs/favicon-32x32.png", /^image\/png/],
    ["/docs/favicon-16x16.png", /^image\/png/],
  ])("serves %s", async (path, contentType) => {
    const res = await request(app).get(path);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(contentType);
  });
});

describe("unknown addresses under /docs/", () => {
  it.each(["/docs/unknown", "/docs/index.html", "/docs/openapi.json"])(
    "returns 404 Route not found for %s",
    async (path) => {
      const res = await request(app).get(path);

      expect(res.status).toBe(404);
      expect(res.body).toEqual({ message: "Route not found" });
    },
  );
});
