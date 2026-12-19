# API documentation and Swagger UI

Status: agreed with the customer on 2026-12-19. Task: `ROADMAP.md`, item "API documentation".

## Goal

A user of the API can read what every endpoint accepts and returns, and try it, in one page served by the local server. The description lives in `docs/openapi.yaml` and changes together with the code.

## Behavior

Done when:

### Description file

1. `docs/openapi.yaml` is an OpenAPI 3.0.3 description, in English, of every endpoint the API has today under `/auth` and `/media`. The docs addresses `/docs` and `/docs/openapi.yaml` are not part of it.
2. The description matches the current behavior of the code exactly, including the rules that `PRD.md` marks **[code]** and the current behavior behind its open questions. The description does not say which rules are confirmed and does not mention open questions.
3. For each endpoint, the description lists its actual success status code and every error status code specific to that endpoint.
4. Each response with a body has a schema and one example. A `204 No Content` response has no body.
5. Each request with a body has a schema and one example. The login example uses the demo user from `README.md` (`demo@example.com` / `password123`). Other examples use neutral data.
6. Each query and path parameter has its type, whether it is required, its allowed values, its limits and its default value, where these exist.
7. A `400` response requires both `message` and `errors`. The description has two `400` examples: a field validation error, and a malformed JSON body with `errors.body`.
8. `401`, `404`, `409` and `500` responses have a body with `message` only.
9. `500 "Internal server error"` and `404 "Route not found"` (an unknown address) are described once, in a shared section. Each endpoint that can return its own `404` (such as `404 "Media item not found"`) describes it in that endpoint. The `400` for a body that the server cannot parse as JSON is also described once, in the shared section; only endpoints that take a request body list it as well.
10. The description tells the reader that requests sent from the docs page can change real data in the database the server uses.
11. The description has instructions for logging in with the demo user from the docs page. They say that this account exists in a database loaded with the demo data (the seed).

### Served pages

12. `GET /docs` and `GET /docs/` open the same Swagger UI page, which shows `docs/openapi.yaml`. A redirect from one address to the other is allowed.
13. `GET /docs/openapi.yaml` returns the description file in YAML, so another tool (for example Postman) can load it.
14. Any other address under `/docs/` returns the shared `404 "Route not found"`. The assets the page needs (item 16) are not "other addresses": the server serves them.
15. The docs addresses work without a session, in every mode (`development`, `production`, `test`), on the port set by `PORT`.
16. The page works fully offline once dependencies are installed. The server itself serves every script, style sheet and other asset of the page. The page sends no request to any external address, including external OpenAPI validators.

### Trying requests

17. "Try it out" works for every endpoint and sends the request to the same server that served the page.
18. In `development` mode, a user logs in as the demo user by calling `POST /auth/login` from the page. The browser keeps the session cookie, and the next requests from the page to protected endpoints, such as `GET /media`, succeed with it.
19. After `POST /auth/logout` from the page, the next request to a protected endpoint returns `401`.
20. `POST /auth/register` from the page is allowed. The login instructions use the existing demo user.
21. The page has no field for entering a token or cookie by hand.

### Project docs

22. `README.md` has a short section with the docs address and how to log in through "Try it out".
23. The Docs section of `CLAUDE.md` has a rule that names `docs/openapi.yaml` in backticks, says when to read it, and requires updating it in the same change as any endpoint change.

### Unchanged

24. The behavior of every existing endpoint stays the same: auth rules, business rules, status codes and error messages. Access to the docs gives no access to protected resources.

## Edge cases

- A request from the docs page to a protected endpoint without a session, or with an expired one, gets `401`, the same as from any other client.
- In `production` mode the session cookie keeps its `Secure` flag, and the server serves plain HTTP. The docs page still opens, but the browser may not keep the session cookie after login through "Try it out". This is accepted. The cookie security settings stay as they are.
- The description covers the business rules of `PRD.md` that produce errors or change the result: a rating only for `completed` items, a rating that can be replaced but not cleared, the server-set completion date, the default status `planned`, a `404` for another user's item, the title and page-size limits, and a duplicate email (`409`).
- Unknown keys in a request body give `400`. Unknown query keys are ignored. The description states both.

## Out of scope

- Generating the description from the Zod schemas.
- An automatic check that the description matches the code.
- Creating the demo user automatically, or resetting the database, for the docs.
- A JSON form of the description.
- Describing the docs addresses themselves in `docs/openapi.yaml`.
- A guarantee that login through "Try it out" keeps its session in `production` mode over HTTP.
- Any change to existing API behavior, business rules, status codes, error messages or cookie security settings. The code of the API stays as it is, apart from serving the docs addresses.
- Describing features that do not exist yet. Sorting by rating and filtering by type add their own description in their own tasks.

## Open questions

None. All questions were answered on 2026-12-19.
