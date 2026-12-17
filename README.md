# Layoutss

<https://layoutss.vercel.app>

A free library of dashboard layouts, mockups and palettes with copy-ready hex
codes. Built for people who have to make a dashboard in Power BI, Tableau, Excel
or on the web and do not want to start from a blank canvas.

Made by [Talvios](https://github.com/shandilyaswagat).

---

## Running it

```bash
npm install
npm run dev
```

Opens on <http://localhost:5173>. Use Node 24 and npm.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck, build, then prerender every route to `dist/` |
| `npm run preview` | Serve the built output locally |
| `npm test` | Run the calculation, import and dashboard tests |

## TheAnalyst

Open **TheAnalyst** from the header, mobile dock or footer. It loads at `/analyst` with sample store data. Use `/analyst#data` for CSV and Excel import or `/analyst#studio` for the sample dashboard builder. The Layoutss router loads the dashboard on demand from `src/analyst/`. The site shares a single React runtime, header, account entry point, mobile dock, favicon and build. A single Layoutss session covers the entire site with Google or email sign-in.

The spreadsheet stays in the browser. Guests save to the current browser profile. Signed-in users save dashboard and view settings (names, sheet, columns, types, chart definitions) to their own Supabase account. File rows and filter values stay in memory. Reattach the file to restore an imported dashboard. Sample overview filters stay in browser storage. Guest layouts are never uploaded automatically. After import, the sidebar shows the file, active sheet, row count, searchable rows and up to four suggested fields. Open any field to switch to other columns. CSV export follows the visible breakdown or row search. Sample reports returns to the demo and leaves a shortcut back to the file for this session. Dashboard prompts and questions work locally by default. Recommended charts use column types and category counts. In Ask TheAnalyst try “Median sales by region”, “Now by month” or “Compare sales across products”. The builder opens Ask TheAnalyst on the filtered rows.

### Optional Groq access

On Vercel, open Ask TheAnalyst, choose **Use Groq** and supply a personal [Groq key](https://console.groq.com/keys). The key is held in memory until disconnect or chat close. The Vercel function at **/api/analyst** forwards the bearer key, question, column names and types, and prior calculation settings to Groq. Avoid sensitive headers and questions. Never log authorization headers or request bodies. Account quotas and billing apply. No shared key or Supabase setup is needed.

Groq returns a structured calculation plan. The browser validates it, compiles parameterized SQL and runs it locally in DuckDB. Check the interpretation under **Calculation**. The app sends no spreadsheet rows, prior filter values or computed results. Plain Vite serves the frontend only. Use a Vercel preview to exercise the function.

To verify a branch preview, open the site and follow the header link, refresh the dashboard, import a spreadsheet, save a dashboard, reopen it from My data, then return to Layoutss. Check the mobile dock and existing layout detail pages too.

---

## What's in the box

```
src/
├── main.tsx              mount
├── App.tsx               routing and shared state (modal, toast, palette)
├── styles.css            every style in the site, tokens first
├── components/           one file per section or piece
├── data/                 the content: layouts, palettes, platforms, products
└── lib/                  router, theme, media query, scroll reveal
```

There is no CSS framework and no component library. Styles are plain CSS driven
by custom properties, which is what makes theming a two-line change.

---

## The content model

Everything the site shows comes from four files in `src/data/`.

**`layouts.ts`** is the library. Each layout has a name, a description, the
platforms it suits, and a list of tiles. A tile carries its grid geometry
(`c` columns, optional `r` rows, `h` height, `p` palette index) and what it
stands for (`kind`, plus a label, value, series or rows). Adding a layout is
adding an object to that array.

**`palettes.ts`** is six palettes of six colours each, ordered dark to light.
The middle four of every palette are the originals from the earlier build.

**`platforms.ts`** carries the four supported tools and, for each, the facts an
adapter needs: how many colour slots it accepts, which fonts are installed, what
its layout primitive is, and what file it imports.

**`talvios.ts`** is the product list on the About page.

---

## Theming

Three things stack, and they are independent.

**Ground** is light or dark, stamped as `data-theme="dark"` on the root element.
There is no `prefers-color-scheme` handling: the design defaults to light and
only changes when someone asks. Stored as `gl-theme`.

**Accent** is one of five, stamped as `data-accent` on the root. Steel blue is
the default and needs no attribute. Stored as `gl-accent`. Clicking the brand
mark in the header cycles through them.

| Accent | Light | Dark |
|---|---|---|
| Steel blue (default) | `#397baf` | `#72aad0` |
| Talvios burgundy | `#9a4058` | `#c05a73` |
| Muted evergreen | `#3f7657` | `#6ba783` |
| Dusty plum | `#76516b` | `#a77f99` |
| Terracotta | `#a35d45` | `#c98269` |

Each accent overrides only `--accent` and `--accent-soft`. The neutral palette
is Notion's and never moves, which is what keeps the swaps cheap.

**Palette** is the six-colour set applied to a layout preview. That is content,
not chrome, and has nothing to do with the site theme.

---

## Routing

Hand rolled, in `src/lib/router.ts`. Real paths rather than hashes, because the
design already uses the hash for in-page anchors.

| Path | Page |
|---|---|
| `/` | Home |
| `/layouts` | The full library, with platform filters |
| `/analyst` | Analyze a spreadsheet or explore the sample dashboard |
| `/layouts/<id>` | One layout, full page |
| `/ai-assist` | Coming soon |
| `/about` | About Layoutss and Talvios |

Every route above is prerendered to its own HTML file, so deep links survive a
hard refresh without a catch-all rewrite. Anything that is not a prerendered
file falls through to `404.html`, which Vercel serves with a real 404 status.

That means **a new route has to be added to `ROUTES` in `src/data/seo.ts`**, or
it will 404 in production even though it works in dev.

Below 760px, opening a layout navigates to `/layouts/<id>`. Above it, the same
click opens a modal. Both render the identical preview.

---

## SEO and prerendering

A single page app serves crawlers an empty document. Search engines that run
scripts usually cope; social scrapers never do.

So `npm run build` has a third step. After the client build, Vite builds an SSR
bundle from `src/entry-server.tsx`, and `scripts/prerender.mjs` renders every
route in `src/data/seo.ts` to a real HTML file with that route's title,
description, canonical, Open Graph tags and JSON-LD already in the markup. It
also writes `sitemap.xml` and `robots.txt` from the same route list, then
deletes the SSR bundle.

React still takes over on load, so behaviour is identical. Prerendering covers the five main pages and one page per layout.

**`SITE_URL` in `src/data/seo.ts` must match the domain the site is served
from.** Canonical tags, Open Graph URLs and the sitemap are all absolute, so a
mismatch means canonicals pointing at a host that does not exist. It is set to
`https://layoutss.vercel.app`.

Adding a layout to `src/data/layouts.ts` automatically adds its detail page to
the prerender list and the sitemap. Nothing else to update.

---

## Gotchas

Real ones, each of which cost time.

**Inline styles beat media and container queries.** Setting
`grid-template-columns` inline meant the palette grid never collapsed on mobile
and the page overflowed sideways. Anything a breakpoint is responsible for must
live in CSS, not in a `style` prop.

**Buttons do not inherit colour.** An unstyled `<button>` falls back to the user
agent default, which is black, so KPI cards rendered black text on a dark card.
`button { color: inherit }` is set in the base layer.

**Class names are global.** `.soon` was the AI assist page section and also the
"More coming soon" pill, so the pill inherited 96px of padding and stretched
every sibling in its flex row. Prefix component classes.

**The preview scales, with floors.** Tile heights and font sizes are in `cqw`
against a 844px reference so proportions hold as the container narrows, but each
carries a `max(floor, ...)`. Without the floor, mobile previews became correct
and unreadable. On desktop no floor ever binds.

---

## Licence

None. All rights reserved.

The source carries no licence, so the default applies: you may read it, but
copying, modifying, redistributing and reusing it are not permitted without
written permission. The dashboard layouts and palettes published on the site
are free to use in your own work. That is the product. This repository is not.

### Layoutss accounts

Enable Google in Supabase Auth with the OAuth client secret stored only in the provider settings. Register the Supabase callback URL in Google Cloud. Both sign-in methods return to the Layoutss homepage. Use the email link in the same browser profile that requested it (PKCE). Allow the exact Layoutss preview homepage URL (including the trailing `/`) in Supabase Authentication → URL Configuration for each new preview. The client uses the public Layoutss URL and publishable key. To use a different project, supply both `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then run `analyst/supabase.sql` once on the empty project. Never use a service role or secret key in the browser.
