# mediateka-api: product requirements

Each statement is marked by its source:

- **[confirmed]**: confirmed by the customer on 2026-12-19.
- **[code]**: current behavior found in the code. Not confirmed as a requirement.
- **[spec]**: agreed with the customer in a feature spec in `specs/`. The spec is the source of the details.

## Product

- **[confirmed]** Each user is one person who keeps a personal list of books, movies, series and games.
- **[confirmed]** The project runs only locally.
- **[code]** It is a REST API with no frontend. Clients use `curl` or another HTTP client.

## Features

Account (**[code]**):

- Register with email and password. Registration also logs the user in.
- Log in.
- Log out.
- Get the current user.
- Authentication uses a session cookie.

Media items (**[code]**):

- Create a media item.
- Read one item.
- Update an item.
- Delete an item.
- List the user's own items, newest first by default, with an optional status filter and pagination.
- Each item has a title, a type (`book`, `movie`, `series` or `game`), a status (`planned`, `in_progress` or `completed`), a rating and a completion date.

Media list options (**[spec]**):

- Filter the list by one type: `book`, `movie`, `series` or `game`. The type filter works together with the status filter, sorting and pagination. See `specs/filter-by-type.md`.
- Sort the list by rating, highest first by default or lowest first. Items without a rating come last. See `specs/sort-by-rating.md`.

API documentation (**[spec]**):

- The OpenAPI description of the API is in `docs/openapi.yaml`. The server shows it as a Swagger UI page at `/docs`, where a user can try the requests. See `specs/api-docs.md`.

Scope:

- **[confirmed]** There are no features other than those listed in this section.
- **[confirmed]** These are out of scope: password change, password reset, account deletion and email verification.
- **[confirmed]** Future tasks will be discussed separately.

## Business rules

Confirmed:

1. **[confirmed]** Users do not see each other's items.
2. **[confirmed]** A rating is an integer from 1 to 5.
3. **[confirmed]** A rating, if present, is allowed only for items with status `completed`. This rule does not make a rating required (see open question 1).
4. **[confirmed]** Any status can change to any other status.
5. **[confirmed]** There are no uniqueness rules for items.
6. **[confirmed]** There is no limit on the number of items per user.
7. **[confirmed]** There are no extra requirements for sessions or for the language of API messages.
8. **[confirmed]** There are no other business rules.

From the code:

9. **[code]** A new item's status is `planned` if none is given.
10. **[code]** The server sets the completion date when an item becomes `completed`.
11. **[code]** An item that stays `completed` keeps its completion date. If the update has a new rating, it replaces the old one. If the update has no rating, the old rating stays.
12. **[code]** A title is 1 to 100 characters after trimming.
13. **[code]** A list page holds 20 items by default and at most 100.
14. **[code]** An email is unique and stored in lowercase.
15. **[code]** A password has at least 8 characters.
16. **[code]** A session lasts 7 days from login and does not extend with activity.

## Open questions

The customer has not decided these. Each one lists the current behavior from the code.

1. Is a rating required for a `completed` item?
   - Current: optional.
2. Can a user remove a rating from a `completed` item?
   - Current: no. A rating can be replaced but not cleared.
3. What happens to the rating and completion date when an item leaves `completed`?
   - Current: both are deleted for good.
4. Can a user set or edit the completion date?
   - Current: no. Only the server sets it.
5. Are the 100-character title limit and the 100-items-per-page limit product decisions?
   - Current: both limits apply.
6. Should a request for another user's item return 404 or 403?
   - Current: 404, the same as for a missing item.
