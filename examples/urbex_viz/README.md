# urbex_viz — a library of visualizations

Thirteen visualizations for classic dashboards and Suites, to install as an app. They are **extensions**: one HTML file per visualization, with `commun.js` and `commun.css` for what they share, drawn in the front's isolated frame, without session, network or special right. They behave like the native displays: light and dark themes, tokens, a click that runs the `<drilldown>`, keyboard, narrow widths.

**In Splunk Web too**: the same dashboard, with the same `<viz type="urbex_viz.name">` panels, opens in Splunk. The visualizations appear there in the display choice, with their options in "Format". `tools/splunk.mjs` makes the files Splunk expects; the drawing remains that of `extensions/<name>.html`.

- In a `<drilldown>`, write `$row.<fieldname>$`, for example `$row.host$` for the `host` field: Splunk does not fill `$click.value$` for these panels.
- With the `set` option, a click changes the token without opening the search; a written `<drilldown>` is run too.
- `set` and `urbex.tokens` at `form.choice` fill the `choice` input; at `choice`, only the token.
- Suites are only seen in the front.

What the front already draws (column, bar, line, area, pie, scatter, bubble, gauges, tables, single values, events, point maps, small multiples) is not redone here: the app brings what a data visualization professional would miss.

| Family | Visualizations |
|---|---|
| Comparing | `bullet`, `pareto`, `waterfall` |
| Distribution | `boxplot`, `histogram` |
| Part of a whole | `funnel`, `treemap` |
| Flows and time | `sankey`, `heatmap`, `calendar`, `swimlane` |
| Geography | `choropleth` |
| Key figures | `sparklines` |

## Installing

Package the `urbex_viz` folder (from the folder that contains it) and install it:

```powershell
tar -czf urbex_viz.tgz urbex_viz
```

Then **Administration > Apps > Install an app**, or drop the archive. On a trial server, the folder goes straight into `etc/apps/`. Nothing to restart: visualizations are read at each opening.

## Using a visualization

### In a classic dashboard

```xml
<viz type="urbex_viz.heatmap">
  <title>Events per host and per hour</title>
  <search>
    <query>index=web | stats count by host, date_hour</query>
    <earliest>-24h</earliest><latest>now</latest>
  </search>
  <option name="urbex_viz.heatmap.unit">events</option>
  <option name="urbex_viz.heatmap.color">$color$</option>
  <drilldown><set token="host">$row.host$</set></drilldown>
</viz>
```

Each option carries the name of the visualization. A click sends the result row to `urbex.click`, which runs the panel's `<drilldown>`; without `<drilldown>`, the front opens the search of the events concerned, as for a native chart.

### In a Suite

```
--- extension name=urbex_viz.funnel title="From cart to purchase" options="unit=people"
index=web | stats count by step
```

### Common options

| Option | Effect |
|---|---|
| `unit` | written after values |
| `color` | 1 to 8: colour of the series or of the scale |
| `min`, `max` | bounds of a colour scale or of an axis |
| `fill` | `1`: take the height fixed by `height` |

Values are text, as in any extension: the visualization reads `Number(row.field)`. A multivalued field is a list, `_time` an ISO date.

## The catalogue

<!-- catalogue:debut -->

### `urbex_viz.boxplot`

one box plot per category (Q1, median, Q3, whiskers at 1.5 x IQR, outliers as dots).

- **Fields** — the first field is the category, the next numeric field is the value (one row per observation). Without a numeric field, a message says so; rows without a numeric value are ignored.
- **Options** — unit (written after the values), points (none | outliers | all ; default outliers), fill (1 : take the height set by the author), min, max (bounds of the vertical axis), set (name of an entrusted token : filters on click on the category), color (1 to 8 : colour of the boxes, default 1).
- **Click** — the box sends the first row of the category (category field) ; a dot sends its own row (value field).

### `urbex_viz.bullet`

one bullet graph per row : value, target and qualitative bounds.

- **Fields** — label, value, then optionally a target (3rd field) and qualitative bounds (following numeric fields). Rows without a numeric value are ignored.
- **Options** — unit (written after the values), target (number or field name : the target ; by default the 3rd field), ranges (bounds of the bands, e.g. "50,80" ; by default 50 % and 80 % of the maximum), inverse (1 : a low value is good), max (maximum of the scale), color (1 to 8, default 1), fill (1 : take the height set by the author).
- **Click** — the row, for the label field.

### `urbex_viz.calendar`

a heat calendar, one cell per day, coloured by the sum of a measure.

- **Fields** — a date (_time, or the first field that reads as a date) and a measure (the first remaining numeric field). The rows of a same day are added up.
- **Options** — unit (written after the value), color (1 to 8 : colour of the series, default 1), min, max (bounds of the colour), firstDay (1 = Monday by default, 0 = Sunday), values (0 | 1 : write the value in the cell when there is room).
- **Click** — the first row of the day, for the date field.

### `urbex_viz.choropleth`

a world map coloured by country.

- **Fields** — the first field names the country : English name (that of `iplocation`), French name, ISO 3166-1 alpha-2 or numeric code. The measure is the first numeric field that follows ; several rows for a same country are added up. Countries come from world.js, a file of the same application.
- **Options** — unit (written after the value), color (1 to 8 : colour of the range), min, max (bounds of the range), projection (naturalEarth | equirect), values (0 | 1 : write the value on the large countries), antarctica (1 : show Antarctica, which takes half of the map), set (name of an entrusted token : filters on click on the country), fill (1 : take the height set by the author).
- **Click** — the row of the country.

### `urbex_viz.funnel`

a conversion funnel, one centred bar per step, in the order of the search.

- **Fields** — step, value. Rows without a numeric value are ignored.
- **Options** — unit (written after the values), percent (0 | 1, default 1 : show the share of the first step), set (name of an entrusted token : filters on click on the category), color (1 to 8 : colour of the series, default 1).
- **Click** — the row of the step, for the step field.

### `urbex_viz.heatmap`

a colour matrix, one cell per pair of two fields.

- **Fields** — the first two fields name the row and the column ; the measure is the first numeric field that follows. Several rows for a same cell are added up.
- **Options** — unit (written after the value), color (1 to 8 : colour of the series), scale (linear | log), values (0 | 1 : write the value in the cell), min, max (bounds of the colour), fill (1 : take the height set by the author).
- **Click** — the row of the cell.

### `urbex_viz.histogram`

the distribution of a numeric field, in classes of equal width.

- **Fields** — the first field that holds numeric values. Without a numeric field, a message says so.
- **Options** — bins (number of classes ; otherwise Freedman-Diaconis, bounded between 5 and 60), unit (written after the values), stats (0 | 1 : display n, mean and median, default 1), fill (1 : take the height set by the author), min, max (bounds of the horizontal axis), color (1 to 8 : colour of the bars, default 1).
- **Click** — the bar sends the first row of the class (numeric field).

### `urbex_viz.pareto`

a Pareto chart : bars sorted by decreasing value and curve of the cumulated percentage.

- **Fields** — category, value. Null or negative values are ignored.
- **Options** — unit (written after the values), limit (maximum number of bars, default 20 ; the rest is grouped into "Others"), threshold (threshold in percent, default 80), color (1 to 8, default 1), set (name of an entrusted token : filters on click on the category), fill (1 : take the height set by the author).
- **Click** — the bar, for the category field (the "Others" bar sends the first row of the group).

### `urbex_viz.sankey`

a flow diagram, nodes in columns and ribbons whose width follows the value.

- **Fields** — source, target, then the value (first numeric field that follows). Several rows for a same pair are added up ; null or negative values and loops on a node are ignored.
- **Options** — unit (written after the value), color (1 to 8 : colour of the first column), set (name of an entrusted token : filters on click on the node), fill (1 : take the height set by the author).
- **Click** — a ribbon sends its row ; a node sends the row of its largest ribbon.

### `urbex_viz.sparklines`

a table of curves, one row per entity with its trend and key values.

- **Fields** — label, then a multivalue field (list of numbers) for the curve ; the other numeric fields are written on the right. A non-numeric value of the list is ignored.
- **Options** — unit (written after the values), color (1 to 8 : colour of the curve, default 1), stats (0 | 1 : display last, min and max, default 1), height (height of a row, default 22), min, max (bounds of the curve), set (name of an entrusted token : filters on click on the label), fill (1 : take the height set by the author).
- **Click** — the row of the table, for the label field.

### `urbex_viz.swimlane`

time lanes, one lane per entity, segments coloured by state.

- **Fields** — entity, start (_time or a column of dates), then end (date) or duration in seconds (duration, durée or duree_s field, or small numeric values), then optionally a state.
- **Options** — unit (displayed unit of the durations, default s), state (name of the state field, default the next field), fill (1 : take the height set by the author).
- **Click** — the segment : the row of the segment, for the entity field.

### `urbex_viz.treemap`

a "squarified" treemap : the area of each cell is proportional to its value.

- **Fields** — the first field names the cell, the second gives its value, the third (optional) gives its group. Null, non-numeric or negative values are ignored.
- **Options** — unit (written after the values), color (1 to 8 : colour of the first group, or of the series when there is no group ; 1 by default), set (name of an entrusted token : filters on click on the cell), fill (1 : take the height set by the author).
- **Click** — the row of the cell, for the name field.

### `urbex_viz.waterfall`

a cascade of cumulated variations, with a total bar from zero.

- **Fields** — label, value (variation), then optionally a field that marks a total row ; without a value, this row shows the cumulated sum.
- **Options** — unit (written after the values), total (name of the field marking a total, or last : the last row is the total), fill (1 : take the height set by the author).
- **Click** — the row of the waterfall, for the label field.

<!-- catalogue:fin -->

## The gallery

`default/data/ui/views/galerie.xml` shows the thirteen visualizations with trial data (`makeresults`): no search reads an index, the dashboard opens on any server. A dropdown changes the colour of all visualizations, and a "choice" field shows the token a click on a category fills.

The gallery's searches separate their rows with real line breaks: Splunk does not read "`\r`" written out, and numbers then become text. `tools/check-galerie.mjs` checks it, along with the presence of the files and the consistency of the tokens.

## The tools

| Tool | What it does |
|---|---|
| `node tools/check.mjs` | draws each visualization without a browser (light, dark, 900 then 380 px, empty result, click and keyboard) and checks the rules of the contract |
| `node tools/serve.mjs` | serves the repository at `http://127.0.0.1:5199`; open `/examples/urbex_viz/tools/apercu.html` to see the visualizations in the front's real frame, without installing the app |
| `node tools/check-set.mjs` | checks filtering on click: a click and the Enter key change the entrusted token, and nothing leaves when no token is entrusted |
| `node tools/check-galerie.mjs` | checks `galerie.xml`: readable XML, no literal "`\r`" in the searches, files present, consistent tokens |
| `node tools/build-world.mjs` | makes `world.js` again from Natural Earth |
| `node tools/splunk.mjs` | makes `appserver/static/visualizations/` and `default/visualizations.conf` again for Splunk Web; `--check` says whether they are up to date |
| `node tools/doc.mjs` | regenerates the catalogue above from the file headers |

`tools/fixtures/<name>.mjs` gives the trial data of each visualization; `CONTRACT.md` says what all have in common and how to write a new one.

## What the contract guarantees

- data is written with `textContent`, never `innerHTML`;
- everything clickable also answers the keyboard;
- a colour never states a condition alone: a word, a sign or an arrow comes with it;
- no text measuring: widths are estimated, so nothing overflows outside the browser;
- the height follows the content, and `fill` takes a fixed height.

## Credits

Country outlines come from Natural Earth (public domain) through [world-atlas](https://github.com/topojson/world-atlas) (ISC licence), reduced to 110 m and encoded in `appserver/static/extensions/world.js`. The rest is written for this app.
