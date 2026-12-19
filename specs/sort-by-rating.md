# Sort the media list by rating

Status: agreed with the customer on 2026-12-19. Task: `ROADMAP.md`, item "Sort the media list by rating".

## Goal

A user can get their media list from `GET /media` ordered by rating, highest or lowest first, to find their best or worst rated items. A request that does not ask for this sort gets the list exactly as today.

## Behavior

Done when:

### Query parameters

1. `GET /media` accepts two optional query parameters: `sort` and `order`.
2. `sort` has one allowed value: `rating`.
3. `order` has two allowed values: `desc` (rating 5 to 1) and `asc` (rating 1 to 5).
4. `sort=rating` without `order` sorts as `order=desc`.
5. A request with neither `sort` nor `order` returns the list in the current order, newest first. Its response is the same as before this feature.

### Order of items

6. With `sort=rating`, items with a rating come first, ordered by rating in the chosen direction. Sorting uses the rating as stored, whatever the item's status.
7. Items without a rating come last, in both directions. This applies to every status: `planned`, `in_progress` and `completed`.
8. Items with the same rating are ordered newest first by creation date. Items without a rating are also ordered newest first by creation date. Both rules are the same for `asc` and `desc`.
9. Items with the same rating and the same creation date still have one fixed order, the same on every request.
10. While the data does not change, paging through the whole sorted list returns every matching item exactly once: no item is skipped or repeated between pages.

### With the status filter and pagination

11. `sort` and `order` work together with the existing `status`, `page` and `perPage` parameters in one request.
12. The status filter applies first. The whole filtered list is then sorted. Pagination applies last.
13. Sorting changes only the order of items, not their number. `totalItems` and `totalPages` count every item that matches the filter, with or without a rating, and have the same values as for the same request without sorting.
14. If no item in the filtered list has a rating, the list is ordered newest first, in a fixed order. Pagination applies as usual.

### Invalid sort parameters

15. Each of these requests returns `400` in the existing validation error format, `{ message, errors }`:
    - `sort` with a value other than `rating`, for example `sort=title`;
    - `order` with a value other than `asc` or `desc`, for example `order=up`;
    - `order` without `sort=rating`;
    - an empty `sort` or `order`, for example `sort=`;
    - `sort` or `order` given more than once in one request;
    - a value in another letter case, for example `sort=Rating` or `order=DESC`.
16. The keys in `errors` name the invalid parameters: `sort`, `order`, or both. When `order` is given without `sort=rating`, the error is under `order`.
17. Each error message is clear to the client and follows the style of the existing validation errors. The exact text is not fixed.
18. The API never ignores an invalid sort parameter and never replaces it with a default value.

### Unchanged

19. Authentication, the order of the session check and request validation, and access to the user's own items only stay as they are.
20. The status filter, the pagination rules, limits and defaults, and the response format of the list stay as they are.

## Edge cases

- A request without a session and with invalid sort parameters gets the same response as any request without a session today, because the session check and validation keep their current order.
- A user with no items, or a filter with no matching items, gets an empty `items` list with `sort=rating`, the same as without it.
- A page after the last one returns an empty `items` list, the same as without sorting.
- With `status=completed` and `sort=rating`, rated completed items come first and completed items without a rating come last.
- With `status=planned` or `status=in_progress` and `sort=rating`, if the data follows the PRD rules, no item has a rating, so the list is newest first (item 14).
- The database can hold an invalid item that has a rating but a status other than `completed`. Sorting orders it by its stored rating (item 6). Sorting does not ignore that rating, change the item or correct the data.

## Out of scope

- Sorting by any other field: title, completion date, type or status.
- Sorting by several fields at once at the client's choice.
- Filtering by type. It is a separate task in `ROADMAP.md`.
- Sorting in any endpoint other than `GET /media`.
- Any change to the rating rules or to the open questions in `PRD.md`, such as whether a `completed` item needs a rating or whether a rating can be cleared.
- Any change to the response format of the list: item fields and pagination fields stay the same.
- Any change to authentication, access to the user's own items, the status filter, or the pagination rules, limits and defaults.
- Correcting invalid data in the database, such as a rating on an item that is not `completed`.
- Any change to the rules for setting a rating.
- Any other new behavior that sorting by rating does not need.

## Open questions

None. All questions were answered on 2026-12-19.
