import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app } from "../app.ts";
import { prisma } from "../db/prisma.ts";

// An agent keeps the session cookie between requests, like a browser.
let agent = request.agent(app);

beforeEach(async () => {
  // Sessions and media items are deleted together with their user.
  await prisma.user.deleteMany();

  agent = request.agent(app);
  await agent
    .post("/auth/register")
    .send({ email: "user@example.com", password: "password123" });
});

describe("POST /media", () => {
  it("creates an item with the planned status by default", async () => {
    const res = await agent
      .post("/media")
      .send({ title: "Dune", type: "book" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Dune",
      type: "book",
      status: "planned",
      rating: null,
      completedAt: null,
    });
  });

  it("sets the completion date when creating a completed item", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed", rating: 5 });

    const item = await prisma.mediaItem.findFirstOrThrow();
    expect(item.completedAt).toBeInstanceOf(Date);
  });

  it("rejects an item without a title", async () => {
    const res = await agent.post("/media").send({ type: "book" });

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.title");
  });
});

describe("GET /media/:id", () => {
  it("returns an item by id", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: item.id, title: "Dune" });
  });

  it("returns 404 for an item that does not exist", async () => {
    const res = await agent.get("/media/999999");

    expect(res.status).toBe(404);
  });
});

describe("PATCH /media/:id", () => {
  it("updates the title of an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent
      .patch(`/media/${item.id}`)
      .send({ title: "Dune Messiah" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Dune Messiah", type: "book" });
  });

  it("rejects an empty update", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({});

    expect(res.status).toBe(400);
  });
});

describe("DELETE /media/:id", () => {
  it("deletes an item", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(204);
    expect(await prisma.mediaItem.count()).toBe(0);
  });
});

describe("GET /media", () => {
  it("returns 401 without a session", async () => {
    const res = await request(app).get("/media");

    expect(res.status).toBe(401);
  });

  it("lists the newest items first by default", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Third" }, { title: "Second" }, { title: "First" }],
    });
  });

  it("filters items by status", async () => {
    await agent
      .post("/media")
      .send({ title: "Dune", type: "book", status: "completed" });
    await agent
      .post("/media")
      .send({ title: "Hades", type: "game", status: "planned" });

    const res = await agent.get("/media?status=completed");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });

  it("returns the requested page with the totals", async () => {
    await agent.post("/media").send({ title: "First", type: "book" });
    await agent.post("/media").send({ title: "Second", type: "book" });
    await agent.post("/media").send({ title: "Third", type: "book" });

    const res = await agent.get("/media?page=2&perPage=2");

    expect(res.body).toMatchObject({
      items: [{ title: "First" }],
      page: 2,
      perPage: 2,
      totalItems: 3,
      totalPages: 2,
    });
  });

  it("rejects an invalid page number", async () => {
    const res = await agent.get("/media?page=0");

    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty("errors.page");
  });
});

describe("GET /media sorted by rating", () => {
  type ValidationErrorBody = {
    message: string;
    errors: Record<string, string[]>;
  };

  type SeedItem = {
    title: string;
    rating?: number;
    status?: "planned" | "in_progress" | "completed";
    createdAt: string;
  };

  // Writes items directly, so that tests control `createdAt` and can store
  // data that the API itself does not allow.
  async function seed(items: SeedItem[]): Promise<void> {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "user@example.com" },
    });
    for (const { title, rating, status, createdAt } of items) {
      await prisma.mediaItem.create({
        data: {
          title,
          type: "book",
          status: status ?? (rating === undefined ? "planned" : "completed"),
          rating: rating ?? null,
          createdAt: new Date(createdAt),
          userId: user.id,
        },
      });
    }
  }

  function titles(res: { body: { items: { title: string }[] } }): string[] {
    return res.body.items.map((item) => item.title);
  }

  beforeEach(async () => {
    await seed([
      { title: "Five old", rating: 5, createdAt: "2026-01-01" },
      { title: "One", rating: 1, createdAt: "2026-01-02" },
      { title: "Unrated old", createdAt: "2026-01-03" },
      { title: "Three", rating: 3, createdAt: "2026-01-04" },
      { title: "Five new", rating: 5, createdAt: "2026-01-05" },
      {
        title: "Unrated completed",
        status: "completed",
        createdAt: "2026-01-06",
      },
    ]);
  });

  it("sorts from the highest rating when no order is given", async () => {
    const res = await agent.get("/media?sort=rating");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual([
      "Five new",
      "Five old",
      "Three",
      "One",
      "Unrated completed",
      "Unrated old",
    ]);
  });

  it("sorts the same way with order=desc", async () => {
    const byDefault = await agent.get("/media?sort=rating");
    const res = await agent.get("/media?sort=rating&order=desc");

    expect(titles(res)).toEqual(titles(byDefault));
  });

  it("sorts from the lowest rating with order=asc, unrated items last", async () => {
    const res = await agent.get("/media?sort=rating&order=asc");

    expect(titles(res)).toEqual([
      "One",
      "Three",
      "Five new",
      "Five old",
      "Unrated completed",
      "Unrated old",
    ]);
  });

  it("keeps the newest first order without sort", async () => {
    const res = await agent.get("/media");

    expect(titles(res)).toEqual([
      "Unrated completed",
      "Five new",
      "Three",
      "Unrated old",
      "One",
      "Five old",
    ]);
  });

  it("gives items with the same rating and creation date a fixed order", async () => {
    await seed([
      { title: "Twin A", rating: 2, createdAt: "2026-02-01" },
      { title: "Twin B", rating: 2, createdAt: "2026-02-01" },
    ]);

    const first = await agent.get("/media?sort=rating");
    const second = await agent.get("/media?sort=rating");

    expect(titles(first)).toEqual(titles(second));
    // Twin B was created later, so it has the higher id and comes first.
    expect(titles(first)).toEqual([
      "Five new",
      "Five old",
      "Three",
      "Twin B",
      "Twin A",
      "One",
      "Unrated completed",
      "Unrated old",
    ]);
  });

  it("returns every item exactly once across pages, with unchanged totals", async () => {
    await seed([
      { title: "Twin A", rating: 2, createdAt: "2026-02-01" },
      { title: "Twin B", rating: 2, createdAt: "2026-02-01" },
    ]);
    const unsorted = await agent.get("/media?perPage=3");
    const all = await agent.get("/media?sort=rating&order=asc&perPage=100");

    const paged: string[] = [];
    for (let page = 1; page <= 3; page += 1) {
      const res = await agent.get(
        `/media?sort=rating&order=asc&perPage=3&page=${page}`,
      );
      // The same totals as the unsorted list.
      expect(res.body).toMatchObject({ totalItems: 8, totalPages: 3 });
      paged.push(...titles(res));
    }

    expect(unsorted.body).toMatchObject({ totalItems: 8, totalPages: 3 });
    expect(paged).toHaveLength(8);
    expect(new Set(paged).size).toBe(8);
    expect(paged).toEqual(titles(all));
  });

  it("filters by status before sorting", async () => {
    const res = await agent.get("/media?status=completed&sort=rating");

    expect(titles(res)).toEqual([
      "Five new",
      "Five old",
      "Three",
      "One",
      "Unrated completed",
    ]);
    expect(res.body).toMatchObject({ totalItems: 5, totalPages: 1 });
  });

  it("lists unrated items newest first when none has a rating", async () => {
    // Inserted out of date order, so that the order by id would differ.
    await seed([
      { title: "Unrated new", createdAt: "2026-01-07" },
      { title: "Unrated middle", createdAt: "2026-01-04T12:00:00Z" },
    ]);

    const res = await agent.get("/media?status=planned&sort=rating");

    expect(titles(res)).toEqual([
      "Unrated new",
      "Unrated middle",
      "Unrated old",
    ]);
  });

  it("sorts by the stored rating whatever the status", async () => {
    await seed([
      {
        title: "Planned four",
        rating: 4,
        status: "planned",
        createdAt: "2026-03-01",
      },
    ]);

    const res = await agent.get("/media?sort=rating");

    expect(titles(res).slice(0, 3)).toEqual([
      "Five new",
      "Five old",
      "Planned four",
    ]);
    const item = await prisma.mediaItem.findFirstOrThrow({
      where: { title: "Planned four" },
    });
    expect(item).toMatchObject({ status: "planned", rating: 4 });
  });

  it.each([
    ["sort=title", ["sort"]],
    ["sort=Rating", ["sort"]],
    ["sort=", ["sort"]],
    ["sort=rating&sort=rating", ["sort"]],
    ["sort=rating&order=up", ["order"]],
    ["sort=rating&order=DESC", ["order"]],
    ["sort=rating&order=", ["order"]],
    ["sort=rating&order=asc&order=asc", ["order"]],
    ["order=asc", ["order"]],
    ["sort=title&order=asc", ["sort", "order"]],
    ["sort=title&order=up", ["sort", "order"]],
  ])("rejects %s", async (query, keys) => {
    const res = await agent.get(`/media?${query}`);
    const body = res.body as ValidationErrorBody;

    expect(res.status).toBe(400);
    expect(body.message).toEqual(expect.any(String));
    expect(Object.keys(body.errors).sort()).toEqual([...keys].sort());
  });

  it("gives one error for order without sort", async () => {
    const res = await agent.get("/media?order=asc");
    const body = res.body as ValidationErrorBody;

    expect(body.errors["order"]).toHaveLength(1);
  });

  it("returns 401 without a session even with invalid sort parameters", async () => {
    const res = await request(app).get("/media?sort=title&order=up");

    expect(res.status).toBe(401);
  });
});

describe("another user's items", () => {
  beforeEach(async () => {
    const otherAgent = request.agent(app);
    await otherAgent
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await otherAgent.post("/media").send({ title: "Hades", type: "game" });
  });

  it("returns 404 when reading another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.get(`/media/${item.id}`);

    expect(res.status).toBe(404);
  });

  it("returns 404 and changes nothing when updating another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.patch(`/media/${item.id}`).send({ title: "Mine" });

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.findFirstOrThrow()).toEqual(item);
  });

  it("returns 404 and keeps the item when deleting another user's item", async () => {
    const item = await prisma.mediaItem.findFirstOrThrow();

    const res = await agent.delete(`/media/${item.id}`);

    expect(res.status).toBe(404);
    expect(await prisma.mediaItem.count()).toBe(1);
  });

  it("lists only the user's own items", async () => {
    await agent.post("/media").send({ title: "Dune", type: "book" });

    const res = await agent.get("/media");

    expect(res.body).toMatchObject({
      items: [{ title: "Dune" }],
      totalItems: 1,
    });
  });
});
