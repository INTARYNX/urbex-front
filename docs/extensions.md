# Extensions

An extension is a display added to urbex: **a single HTML file**, put in an app. It receives the result of a search and draws it. It works in classic dashboards and in [Suites](suites.md), with urbex as with Splunk.

This guide is enough to write one. It can also be given as is to an AI, with a description of the display wanted.

## A complete example

`etc/apps/my_app/appserver/static/extensions/bars.html`:

```html
<style>
  button { display: grid; grid-template-columns: 160px 1fr; gap: 8px; width: 100%; padding: 4px 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
  i { background: var(--series-1); }
</style>
<div id="out"></div>
<script>
  urbex.render(({ fields, rows, options }) => {
    const [name, value] = fields;
    const max = Number(options.max) || Math.max(...rows.map((r) => Number(r[value])));
    document.querySelector('#out').replaceChildren(...rows.map((row) => {
      const line = document.createElement('button');
      const bar = document.createElement('i');
      bar.style.width = `${(100 * Number(row[value])) / max}%`;
      line.append(row[name], bar);
      line.onclick = () => urbex.click(row, name);
      return line;
    }));
  });
</script>
```

In a classic dashboard, with the tag of Splunk visualizations:

```xml
<viz type="my_app.bars">
  <search><query>index=web | stats count by host</query></search>
  <option name="my_app.bars.max">$max$</option>
  <option name="height">300</option>
  <drilldown><set token="host">$row.host$</set></drilldown>
</viz>
```

In a Suite:

```
--- extension name=my_app.bars title="Hosts" options="max=500" link="host?name=$row.host$" width=1/2
index=web | stats count by host
```

To create the app around it, package and install it: [Creating an app](apps.md).

An app to copy, with a dashboard and a Suite:
[examples/urbex_examples](../examples/urbex_examples).

## Where to put the file

| | |
|---|---|
| File | `etc/apps/<app>/appserver/static/extensions/<name>.html` |
| Name | `<app>.<name>`; letters, digits, `_` and `-` |
| Other files | JavaScript, CSS and images of the **same** app, by a relative address: `<script src="d3.js"></script>` |

The file is read again at each opening: to see a change, reload the page. A shared file (`common.js`…) may stay in memory: change its address, `common.js?v=2`. With Splunk, a new app requires restarting Splunk Web.

## What the extension receives

`urbex.render(f)` gives the function that draws. urbex calls it at the first result, then at each change of the result, of an option, of the theme or of the width. It redraws everything each time.

`f` receives an object:

| Key | Content |
|---|---|
| `fields` | column names, in order: `["host", "count"]` |
| `rows` | at most 1000 rows: `[{ host: "web1", count: "12" }]` |
| `options` | settings written by the dashboard's author, tokens already replaced |
| `tokens` | value of the tokens, or page fields, the extension may change |
| `theme` | `dark` (true in dark mode) and `colors` |
| `locale`, `timeZone` | for `Intl.NumberFormat` and `Intl.DateTimeFormat` |

- **Values are text**, even numbers: write `Number(row.count)`.
- A multivalued field is a list. A missing value is absent from the row.
- `_time` is an ISO date: `new Date(row._time)`.
- `rows` may be empty.

## What the extension can do

| Call | Effect |
|---|---|
| `urbex.click(row, field)` | the person chooses a row. The dashboard runs its `<drilldown>`, the Suite follows its `link`. Only counts after a real click, or a key press, in the extension |
| `urbex.set(name, value)` | changes a token, or a page field, the author entrusted to it. Without `value`, the token is erased |

The author entrusts tokens with `<option name="urbex.tokens">choice, form.host</option>` in a dashboard, and with `sets="host"` in a Suite. In a dashboard, a click then no longer opens the search: it changes the token, and runs the `<drilldown>` if there is one.

## Colours and size

Text and background already follow the theme. Taking colours from these CSS variables keeps the extension readable in light and dark: `--ink` (text), `--ink-soft`, `--page`, `--surface`, `--grid`, `--axis`, `--accent`, `--critical`, and `--series-1` to `--series-8` for series, in that order. For a canvas, the same values are in `theme.colors['series-1']`.

The height follows the content. The author may fix it with `height`; then read `innerHeight`. Do not give `body` a height in `vh` without that.

## Rules

1. Write data with `textContent`, never `innerHTML`: it comes from logs.
2. Every clickable element is a `<button>`, or also answers the keyboard.
3. A colour never states a condition alone: add a word or an icon.
4. Do not call `urbex.set` from the drawing function: the search would start again endlessly.
5. No `<script type="module">` from a file, nor external font: the frame refuses them.

An error of the code shows above the extension.

## What is isolated

An extension runs in a separate frame. It has **no** access to the session, the rest of the page, the other panels, the browser's storage, the network or the API. It runs no search: the dashboard declares them. A link or an image to another site is blocked and reported. It therefore needs no permission, unlike the scripts of classic dashboards.

It remains possible to:

- show a wrong result, or imitate a form: what is typed there cannot get out, but nobody should type a password in it;
- keep the processor busy;
- change the entrusted tokens, hence the searches that use them. Only entrust those needed.
