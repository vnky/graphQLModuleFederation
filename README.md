# SuperGraphQlExample

An Apollo Federation **monorepo** that powers a small “FlyBy” travel UI: a **Vite + React** client talks to a single **Apollo Router** gateway, which fans work out to two **Node.js subgraphs** (`locations` and `reviews`). Data is stored in local JSON files; there is no database.

This document describes how those pieces fit together, how requests move through the stack, and how subgraph schemas are composed into the checked-in supergraph.

---

## What’s in the repo

| Path | Role | Default URL / port |
|------|------|--------------------|
| `client/` | React SPA, Apollo Client, Chakra UI | `http://localhost:3000` (Vite) |
| `locations/` | Locations subgraph (Apollo Server) | `http://localhost:4101` |
| `reviews/` | Reviews subgraph (Apollo Server) | `http://localhost:4100` |
| `router/` | Apollo Router binary + runtime config + composed schema | `http://127.0.0.1:4000` |
| `supergraph.yaml` | Federation compose config (subgraph names, schema files, routing URLs) | — |
| `router/supergraph.graphql` | **Composed** supergraph schema fed to the router | — |

Supporting assets:

- `locations/locations.graphql` — subgraph SDL for locations
- `locations/locations_data.json` — seed locations
- `reviews/reviews.graphql` — subgraph SDL for reviews
- `reviews/reviews_data.json` — seed reviews
- `reviews/ReviewsApi.js` — in-memory reviews data access layer

The client never calls subgraph URLs directly. It only posts GraphQL operations to the router at `http://127.0.0.1:4000` (see `client/src/index.jsx`).

---

## High-level architecture

```mermaid
flowchart LR
  subgraph browser ["Browser"]
    UI["React pages<br/>(Vite :3000)"]
  end

  subgraph gateway ["Apollo Router :4000"]
    R["Query planning +<br/>entity federation"]
  end

  subgraph subgraphs ["Subgraphs"]
    L["locations<br/>:4101"]
    V["reviews<br/>:4100"]
  end

  UI -->|"GraphQL over HTTP"| R
  R -->|"sub-operations"| L
  R -->|"sub-operations"| V
  L --> R
  V --> R
  R --> UI
```

**Federation version:** `2.15.0` (declared in `supergraph.yaml` and in each subgraph’s `extend schema @link(...)`).

**CORS:** `router/config.yaml` allows the Vite dev origin `http://localhost:3000` and Apollo Studio.

---

## End-to-end request flow

### 1. Client → router

1. The app bootstraps an `ApolloClient` with `HttpLink({ uri: 'http://127.0.0.1:4000' })` and wraps the tree in `ApolloProvider` (`client/src/index.jsx`).
2. Pages issue operations with `useQuery` / `useMutation`:
   - **Home** (`/`): `GetLatestReviewsAndLocations` — locations list with ratings and nested reviews, plus `latestReviews` with nested `location { name }` (`client/src/pages/Homepage.jsx`).
   - **Location** (`/location/:id`): `getLocationDetails` — one location with `overallRating` and `reviewsForLocation` (`client/src/pages/Location.jsx`).
   - **All reviews** (`/reviews`): `GetAllReviews` — every review with `location { id, name }` (`client/src/pages/AllReviews.jsx`).
   - **Submit review** (on location page): `submitReview` mutation (`client/src/components/SubmitReview.jsx`).

3. The browser sends a single GraphQL HTTP request to the router. The client does not know about subgraphs.

### 2. Router planning and execution

The router loads `router/supergraph.graphql`, which encodes:

- Which **graph** owns each root field (`@join__field(graph: ...)`).
- Which types are **entities** shared across graphs (`@join__type(..., key: "id")` on `Location`).
- Where each subgraph listens (`join__Graph` enum: `LOCATIONS` → `http://localhost:4101`, `REVIEWS` → `http://localhost:4100`).

For each incoming operation, the router:

1. **Validates** the operation against the unified supergraph schema.
2. **Builds a query plan** that may touch one or both subgraphs.
3. **Executes** subgraph requests (often in sequence when entity references must be resolved).
4. **Merges** results into one JSON response for the client.

### 3. Example: cross-subgraph read (home page)

Query shape (simplified):

```graphql
query GetLatestReviewsAndLocations {
  locations { id name description photo overallRating reviewsForLocation { ... } }
  latestReviews { id comment rating location { id name } }
}
```

Rough execution:

| Field / step | Owning graph | What happens |
|--------------|--------------|--------------|
| `Query.locations` | **locations** | Router calls locations subgraph; resolver returns rows from `locations_data.json`. |
| `Location.name`, `description`, `photo` | **locations** | Served from the same locations response. |
| `Location.overallRating`, `reviewsForLocation` | **reviews** | Router batches entity fetches for each `Location` (key `id`) and asks the reviews subgraph to resolve `Location` fields it owns. |
| `Query.latestReviews` | **reviews** | Reviews subgraph returns the last three reviews from in-memory data. |
| `Review.location { name }` | **locations** | For each review, `Review.location` is a **reference** (`{ id: locationId }` from reviews resolvers). Router calls locations with `_entities` to hydrate `name`. |

So one user-facing query routinely involves **multiple round-trips** between the router and subgraphs, orchestrated automatically.

### 4. Example: mutation (submit review)

`submitReview` is defined only on the **reviews** graph (`Mutation` in `reviews/reviews.graphql`). The router sends the mutation entirely to `http://localhost:4100`. The reviews service:

1. Persists the new review in memory via `ReviewsAPI.submitReviewForLocation` (updates the module-level `reviews` array loaded from `reviews_data.json`).
2. Returns `SubmitReviewResponse` with the new `Review`.

The client refetches `getLocationDetails` after success so the UI shows the new review and updated rating.

### 5. Subgraph → data

- **locations:** `index.js` loads `locations.graphql`, builds a subgraph schema with `buildSubgraphSchema`, and resolves `Query.locations` / `Query.location` from JSON. `Location.__resolveReference` loads a location by `id` when the router sends entity representations.
- **reviews:** `index.js` wires `ReviewsAPI` as a data source. Resolvers implement review queries, `Location` extension fields, `Review.location` (returns a stub `{ id: locationId }` for federation), `Review.__resolveReference`, and `Mutation.submitReview`.

Neither subgraph exposes a public GraphQL URL to the browser; only the router does.

---

## Monorepo modules and supergraph composition

“Modules” here are the **independently runnable subgraph services** plus the **client** and **router**. They share no Node workspace root `package.json`; each of `client/`, `locations/`, and `reviews/` has its own dependencies and `npm start` script.

### Subgraph responsibilities

#### `locations` (canonical `Location` entity)

**Schema** (`locations/locations.graphql`):

- Declares `Query.locations` and `Query.location(id)`.
- Defines `Location @key(fields: "id")` with **canonical** fields: `id`, `name`, `description`, `photo`.

**Runtime** (`locations/index.js`):

- Port **4101**.
- `__resolveReference` on `Location` resolves federation stubs to full objects from `locations_data.json`.

#### `reviews` (reviews + `Location` extensions)

**Schema** (`reviews/reviews.graphql`):

- Declares `Query.reviews`, `Query.latestReviews`, and `Mutation.submitReview`.
- Defines `Review @key(fields: "id")` with review fields and a navigational `location: Location`.
- **Extends** `Location @key(fields: "id")` with fields only this service resolves: `overallRating`, `reviewsForLocation`.

**Runtime** (`reviews/index.js`):

- Port **4100**.
- `Location.__resolveReference` returns the reference as-is (enough for field resolvers that only need `id`).
- `Review.location` returns `{ id: locationId }` so the router can join to the locations graph for fields like `name`.

This split is classic **entity federation**: one graph **defines** the entity; another **extends** it with additional fields resolved locally.

### How composition works (build time)

Subgraphs are **not** merged at runtime by hand. They are **composed** into one supergraph artifact:

1. **Source of truth for compose inputs:** `supergraph.yaml` lists subgraph names, **routing URLs** (used at runtime by the router), and **schema file paths**:
   - `locations` → `./locations/locations.graphql` → `http://localhost:4101`
   - `reviews` → `./reviews/reviews.graphql` → `http://localhost:4100`

2. **Compose command** (Apollo Rover):

   ```bash
   rover supergraph compose --config supergraph.yaml --output router/supergraph.graphql
   ```

3. **Output:** `router/supergraph.graphql` — a single schema with Apollo `@join__*` metadata (see `join__Graph`, `@join__type`, `@join__field` in that file). The router binary reads this file at startup; it does not re-compose on each request.

**When to re-compose:** After any change to `locations/locations.graphql` or `reviews/reviews.graphql` (new types, fields, keys, or federation directives). Restart the router so it picks up the new `supergraph.graphql`.

### Runtime routing between modules (query plan)

After composition, **which module handles which field** is fixed in `supergraph.graphql`. For example:

- `Query.locations` → **LOCATIONS** graph only.
- `Query.reviews` → **REVIEWS** graph only.
- `Location.name` → **LOCATIONS**; `Location.overallRating` → **REVIEWS**.
- `Mutation.submitReview` → **REVIEWS** only.

The router uses that metadata to **rotate** execution across subgraphs: start at the graph that owns the entry fields, then follow **entity references** (`_entities` / `__resolveReference`) until the client's selection set is satisfied. No subgraph imports another’s code; coupling is **only** through the composed schema and HTTP.

---

## Unified API surface (after composition)

The composed schema exposes a single `Query` and `Mutation` merging both graphs. Notable unified types:

- **`Location`** — Base fields from locations; `overallRating` and `reviewsForLocation` from reviews.
- **`Review`** — Owned entirely by reviews; `location` links back to `Location` across the federation boundary.

Root fields:

| Field | Subgraph |
|-------|----------|
| `locations`, `location(id)` | locations |
| `reviews`, `latestReviews` | reviews |
| `submitReview(...)` | reviews (mutation) |

---

## Running locally

You need **four processes** for the full stack (three backends + client).

**Terminals 1–3 — subgraphs and router:**

```bash
cd reviews && npm install && npm start
cd locations && npm install && npm start
cd router && ./router --config config.yaml --supergraph supergraph.graphql
```

**Terminal 4 — client:**

```bash
cd client && npm install && npm start
```

| Service | URL |
|---------|-----|
| GraphQL gateway (router) | http://127.0.0.1:4000/ |
| React app (Vite) | http://localhost:3000/ |
| Locations subgraph | http://localhost:4101/ |
| Reviews subgraph | http://localhost:4100/ |

**Requirements:** Node **≥ 22** for the client (`client/package.json`); subgraphs declare **≥ 18**. Apollo Rover CLI is only needed when re-composing the supergraph after schema edits.

---

## Development notes

- **Schema changes:** Edit the relevant `*.graphql` under `locations/` or `reviews/`, re-run `rover supergraph compose`, restart the router.
- **Seed data:** Edit `locations_data.json` or `reviews_data.json`. Reviews submitted via the UI append to the in-memory list in the reviews process (lost on restart unless you persist JSON manually).
- **Client cache:** Apollo Client uses `InMemoryCache` with no custom type policies; refetch after mutations is handled explicitly in `SubmitReview` via `refetchQueries`.
- **Production build:** `cd client && npm run build` emits static assets to `client/dist/` (ignored by git).

---

## Mental model

1. **Compose time:** Rover merges subgraph SDL → `router/supergraph.graphql`.
2. **Run time:** Router exposes one GraphQL API; subgraphs stay on 4100/4101.
3. **Request time:** Client sends one operation; router plans and fans out to subgraphs, resolving `Location` and `Review` entities by `id` where schemas overlap.
4. **UI:** React routes load data through that single gateway URL, including fields that physically live in two different Node services.

That separation—independent deployable modules, one composed contract—is the point of this example.