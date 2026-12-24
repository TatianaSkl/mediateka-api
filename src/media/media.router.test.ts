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

describe("GET /media filtered by type", () => {
  type ValidationErrorBody = {
    message: string;
    errors: Record<string, string[]>;
  };

  type SeedItem = {
    title: string;
    type: "book" | "movie" | "series" | "game";
    status: "planned" | "in_progress" | "completed";
    rating?: number;
    createdAt: string;
  };

  // Writes items directly, so that tests control `createdAt`.
  async function seed(email: string, items: SeedItem[]): Promise<void> {
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    for (const { title, type, status, rating, createdAt } of items) {
      await prisma.mediaItem.create({
        data: {
          title,
          type,
          status,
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
    await seed("user@example.com", [
      {
        title: "Book five",
        type: "book",
        status: "completed",
        rating: 5,
        createdAt: "2026-01-01",
      },
      {
        title: "Book unrated",
        type: "book",
        status: "completed",
        createdAt: "2026-01-02",
      },
      {
        title: "Book one",
        type: "book",
        status: "completed",
        rating: 1,
        createdAt: "2026-01-03",
      },
      {
        title: "Book planned",
        type: "book",
        status: "planned",
        createdAt: "2026-01-04",
      },
      {
        title: "Book three",
        type: "book",
        status: "completed",
        rating: 3,
        createdAt: "2026-01-05",
      },
      {
        title: "Movie",
        type: "movie",
        status: "completed",
        rating: 4,
        createdAt: "2026-01-06",
      },
      {
        title: "Series",
        type: "series",
        status: "in_progress",
        createdAt: "2026-01-07",
      },
      {
        title: "Game",
        type: "game",
        status: "planned",
        createdAt: "2026-01-08",
      },
    ]);

    await request(app)
      .post("/auth/register")
      .send({ email: "other@example.com", password: "password123" });
    await seed("other@example.com", [
      {
        title: "Other game",
        type: "game",
        status: "planned",
        createdAt: "2026-01-09",
      },
    ]);
  });

  it.each([
    [
      "book",
      ["Book three", "Book planned", "Book one", "Book unrated", "Book five"],
    ],
    ["movie", ["Movie"]],
    ["series", ["Series"]],
    ["game", ["Game"]],
  ])(
    "lists only the user's items of type %s, newest first",
    async (type, expected) => {
      const res = await agent.get(`/media?type=${type}`);

      expect(res.status).toBe(200);
      expect(titles(res)).toEqual(expected);
      expect(res.body).toMatchObject({
        totalItems: expected.length,
        totalPages: 1,
      });
    },
  );

  it("lists every type as before without type", async () => {
    const res = await agent.get("/media");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual([
      "Game",
      "Series",
      "Movie",
      "Book three",
      "Book planned",
      "Book one",
      "Book unrated",
      "Book five",
    ]);
    expect(res.body).toMatchObject({
      page: 1,
      perPage: 20,
      totalItems: 8,
      totalPages: 1,
    });
  });

  it("keeps only items that match both type and status", async () => {
    const res = await agent.get("/media?type=book&status=completed");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual([
      "Book three",
      "Book one",
      "Book unrated",
      "Book five",
    ]);
    expect(res.body).toMatchObject({ totalItems: 4, totalPages: 1 });
  });

  it("sorts the filtered list by rating, unrated items last", async () => {
    const res = await agent.get("/media?type=book&sort=rating");

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual([
      "Book five",
      "Book three",
      "Book one",
      "Book planned",
      "Book unrated",
    ]);
    expect(res.body).toMatchObject({ totalItems: 5, totalPages: 1 });
  });

  it.each([
    ["desc", ["Book five", "Book three", "Book one"], ["Book unrated"]],
    ["asc", ["Book one", "Book three", "Book five"], ["Book unrated"]],
  ])(
    "combines type, status, sort, order=%s, page and perPage",
    async (order, firstPage, secondPage) => {
      const query = `type=book&status=completed&sort=rating&order=${order}&perPage=3`;

      const first = await agent.get(`/media?${query}&page=1`);
      const second = await agent.get(`/media?${query}&page=2`);

      expect(titles(first)).toEqual(firstPage);
      expect(titles(second)).toEqual(secondPage);
      for (const [page, res] of [first, second].entries()) {
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({
          page: page + 1,
          perPage: 3,
          totalItems: 4,
          totalPages: 2,
        });
      }
    },
  );

  it("returns an empty page after the last one with the real totals", async () => {
    const res = await agent.get("/media?type=book&page=3&perPage=3");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      items: [],
      page: 3,
      totalItems: 5,
      totalPages: 2,
    });
  });

  it("returns an empty list when no item matches type and status", async () => {
    const res = await agent.get("/media?type=movie&status=planned");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      items: [],
      totalItems: 0,
      totalPages: 0,
    });
  });

  it("ignores another user's items of the same type", async () => {
    await prisma.mediaItem.deleteMany({ where: { title: "Game" } });

    const res = await agent.get("/media?type=game");

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      items: [],
      totalItems: 0,
      totalPages: 0,
    });
  });

  it.each([
    ["type=podcast", ["type"]],
    ["type=", ["type"]],
    ["type=Book", ["type"]],
    ["type=BOOK", ["type"]],
    ["type=%20book", ["type"]],
    ["type=book%20", ["type"]],
    ["type=book&type=game", ["type"]],
    ["type=book&type=book", ["type"]],
    ["type=book,game", ["type"]],
    ["type=book,book", ["type"]],
    ["type=podcast&status=done", ["type", "status"]],
    ["type=podcast&sort=title", ["type", "sort"]],
    ["type=podcast&order=asc", ["type", "order"]],
    ["type=podcast&sort=title&order=asc", ["type", "sort", "order"]],
  ])("rejects %s", async (query, keys) => {
    const res = await agent.get(`/media?${query}`);
    const body = res.body as ValidationErrorBody;

    expect(res.status).toBe(400);
    expect(body.message).toEqual(expect.any(String));
    expect(Object.keys(body.errors).sort()).toEqual([...keys].sort());
  });

  it("returns 401 without a session even with an invalid type", async () => {
    const res = await request(app).get("/media?type=podcast");

    expect(res.status).toBe(401);
  });

  describe("with a stored item of an unknown type", () => {
    beforeEach(async () => {
      // The API cannot create such an item; SQLite stores `type` as TEXT.
      await prisma.$executeRaw`UPDATE "MediaItem" SET "type" = 'podcast' WHERE "title" = 'Series'`;
    });

    // Current behavior, which this feature keeps: the server cannot read the
    // item. See `specs/filter-by-type.md`, "Edge cases".
    it("returns 500 without type, as before this feature", async () => {
      const res = await agent.get("/media");

      expect(res.status).toBe(500);
    });

    it.each([
      [
        "book",
        ["Book three", "Book planned", "Book one", "Book unrated", "Book five"],
      ],
      ["movie", ["Movie"]],
      ["series", []],
      ["game", ["Game"]],
    ])("leaves the item out with type=%s", async (type, expected) => {
      const res = await agent.get(`/media?type=${type}`);

      expect(res.status).toBe(200);
      expect(titles(res)).toEqual(expected);
      expect(res.body).toMatchObject({
        totalItems: expected.length,
        totalPages: expected.length === 0 ? 0 : 1,
      });
    });

    it("rejects type=podcast", async () => {
      const res = await agent.get("/media?type=podcast");

      expect(res.status).toBe(400);
      expect(res.body).toHaveProperty("errors.type");
    });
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
