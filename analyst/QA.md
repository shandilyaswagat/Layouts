# TheAnalyst branch test report

## Scope

The local production build ran in the desktop in-app browser on Windows. Node 24 ran the automated checks. A clean npm install, 18 tests and the combined build passed. Both npm audits reported zero known vulnerabilities after compatible tooling updates. The private Vercel deployment, live Groq inference, Supabase and physical mobile devices were outside the local benchmark.

## Results

Each time is a single observation on localhost. Preview measures file selection to the column preview, or sheet selection to the new preview. Analysis measures clicking Analyze data to the first dashboard statistics and exploration results in the DOM. It includes DuckDB startup. Browser caching varied. These figures do not predict mobile or hosted performance.

| Input | Rows | Preview | Analysis | Checked result |
| --- | ---: | ---: | ---: | --- |
| Palmer Penguins CSV | 344 | 154 ms | 3,155 ms | Mean body mass 4,201.7544 g over 342 measurements, median 4,050 g |
| Capital Bikeshare XLSX, daily | 731 | 1,105 ms | 3,838 ms | 3,292,679 rentals |
| Same workbook, hourly sheet switch | 17,379 | 376 ms | 2,794 ms | 3,292,679 rentals |
| Diamonds CSV | 53,940 | 850 ms | 2,694 ms | Mean price 3,932.7997, median 2,401 |
| Repeated diamonds rows, 1 million cells | 100,000 | 1,503 ms | 2,961 ms | Mean price 4,081.8058, median 2,732 |

Independent Python calculations checked the totals and averages. With the Ideal cut filter, the dashboard and Ask Analyst agreed on 21,551 rows and a median price of 1,810. The local median question took 23 ms from suggestion click to result with the existing engine. The calculation view showed the bound filter. The roughly 8.1 MB compressed DuckDB engine is a first-use cost. The filtered question reused the engine, with no second engine request.

The importer rejected duplicate column names and a 100,001-row CSV. Tests also cover the column and cell caps. Missing measurement markers now remain visible in the raw preview while numeric and date calculations skip them. Text categories such as NA remain intact.

## Privacy checks

- The local test server recorded GETs for the page, scripts, fonts, icons, styles and engine. Browser resource timing showed no external HTTP resources in these runs. Fonts are bundled for the analyst route. These checks do not constitute a full network or security audit.
- A unique synthetic category appeared in a row and in the active filter. After saving, neither that marker nor a dummy Groq key appeared in local or session storage. Closing chat restored local mode. Reload required the original file. Reopening restored all three rows after reattachment, without the filter. Deletion removed the test dashboard.
- Browser profiles are shared storage. Saved names, sheet names, headers and chart settings can themselves be sensitive. Clearing browser data can remove layouts. Keep sensitive details out of names and headers.
- Groq is optional. Its proxy receives the bearer key, question, column names and types, and selected prior plan settings. Mock checks cover omitted rows and prior filter values, invalid plans, authentication errors and quota errors. No real key was sent. Before release, verify a live question with a disposable key and public data on a protected Vercel preview.

## Repeat the checks

Run `npm ci`, `npm test`, `npm run build`, `npm audit` and `npm --prefix analyst audit` from the repository root. Download these files outside the repository.

- [penguins.csv](https://raw.githubusercontent.com/allisonhorst/palmerpenguins/main/inst/extdata/penguins.csv) from [Palmer Penguins](https://allisonhorst.github.io/palmerpenguins/)
- [diamonds.csv](https://raw.githubusercontent.com/tidyverse/ggplot2/main/data-raw/diamonds.csv) from [ggplot2](https://ggplot2.tidyverse.org/reference/diamonds.html)
- [bikes.zip](https://archive.ics.uci.edu/static/public/275/bike+sharing+dataset.zip) from [UCI Bike Sharing](https://archive.ics.uci.edu/dataset/275/bike+sharing+dataset)

Run `node analyst/tests/public-data.mjs <download-directory>`. It verifies source hashes, profiling, suggested measures and reference values offline. If a hash changes, review the changed dataset before updating expectations.

For the browser checks, run `npm run preview` and open `/analyst#data`. Import each CSV. Create an XLSX workbook with day and hour sheets from the two bike CSVs, preserving headings and using dates in the daily sheet. Analyze day, click Edit types, switch sheets and analyze hour. For the stress case append the first 46,060 diamonds records without repeating the header. Compare results with the table above. Use a fresh browser profile for storage checks.
