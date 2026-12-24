# Filter the media list by type

Status: agreed with the customer on 2026-12-24. Task: `ROADMAP.md`, item "Filter the media list by type".

## Goal

A user can get only the items of one media type from `GET /media`, for example only books, to see one part of their list. A request without the type filter gets the list exactly as today.

## Behavior

Done when:

### Query parameter

1. `GET /media` accepts one optional query parameter: `type`.
2. `type` has four allowed values: `book`, `movie`, `series` and `game`.
3. With `type`, the list holds only the user's items whose stored type equals the given value exactly.
4. A request without `type` returns the same list and the same response as before this feature.

### With the other list parameters

5. `type` works together with `status`, `sort`, `order`, `page` and `perPage` in any valid combination in one request.
6. `type` and `status` together keep only the items that match both. For example, `type=book&status=completed` returns only completed books.
7. The filters apply first. The filtered list is then sorted. Pagination applies last.
8. `totalItems` counts all items that match the filters, before pagination, and `totalPages` is calculated from that count and `perPage`.
9. Sorting by rating orders the filtered list by the rules in `specs/sort-by-rating.md`.

### Invalid type

10. Each of these requests returns `400` in the existing validation error format, `{ message, errors }`:
    - an unknown value, for example `type=podcast`;
    - an empty value, `type=`;
    - a value in another letter case, for example `type=Book` or `type=BOOK`;
    - a value with leading or trailing spaces, for example `type= book`;
    - more than one type in one request, as a repeated parameter (`type=book&type=game`) or comma-separated (`type=book,game`), also when the values are the same (`type=book&type=book`, `type=book,book`).
11. The error is under the key `type` in `errors`.
12. The error message is clear to the client and follows the style of the existing validation errors. The exact text is not fixed.
13. The API rejects an invalid `type` as given: it keeps the letter case and the spaces as they are, and it never ignores the value or replaces it with a default.
14. When several list parameters are invalid, for example `type=podcast&status=done`, one `400` response lists every error, each under its own parameter key.

## Edge cases

- A user with no items of the given type gets `200` with an empty `items` list, `totalItems: 0` and `totalPages: 0`.
- The same applies when items of the type exist but none matches `status`.
- A page after the last one returns `200` with an empty `items` list. `totalItems` and `totalPages` keep their real values for the whole filtered list.
- Other users' items of the same type change neither the results nor the counts.
- A request without a valid session gets `401`, whether `type` is valid or not.
- The database can hold an item with a type outside the four allowed values. With any valid `type` filter, that item is not in the results. Without `type`, the behavior remains unchanged: if the server attempts to read an item with an unknown type, the request returns `500`.

## Out of scope

1. Filtering by several types at once.
2. The `type` filter in any endpoint other than `GET /media`.
3. Filtering by other fields: title, rating or completion date.
4. Search by title.
5. New media types or changes to the four existing ones.
6. Changes to the rules for `type` when an item is created or updated.
7. Counts per type, for example "how many books I have".
8. Changes to the response format of the list: item fields and pagination fields stay the same.
9. Changes to the rating rules or to the open questions in `PRD.md`.
10. Correcting invalid data in the database, such as an item with an unknown type.
11. Changes to the existing rules for sorting, the status filter and pagination, including their limits and defaults.
12. Changes to authentication, session management, the order of the session check and request validation, and access to the user's own items only.

## Open questions

None. All questions were answered on 2026-12-24.
