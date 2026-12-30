# Contract of the `urbex_viz` visualizations

Each visualization of this app is **one HTML file**: `appserver/static/extensions/<name>.html`, called in a classic dashboard by `<viz type="urbex_viz.<name>">` and in a Suite by `--- extension name=urbex_viz.<name>`. The file is read again at each opening: no build step.

The execution frame is described in [docs/extensions.md](../../docs/extensions.md); this document says what all the visualizations of the app have in common, so that they look alike and behave like the front's native displays.

## What a visualization receives

```js
urbex.render(({ fields, rows, options, tokens, theme, locale, timeZone }) => { /* draws everything */ });
```

| Key | Content |
|---|---|
| `fields` | column names, in order |
| `rows` | at most 1000 rows; **values are text**, even numbers |
| `options` | settings written by the dashboard's author, tokens already replaced, prefix `urbex_viz.<name>.` removed |
| `tokens` | tokens entrusted by the author (`<option name="urbex.tokens">`) |
| `theme` | `dark` (boolean) and `colors`: `page`, `surface`, `ink`, `ink-soft`, `grid`, `axis`, `accent`, `critical`, `series-1` … `series-8` |
| `locale`, `timeZone` | for `Intl` |

- A multivalued field is a **list**; a missing value is absent from the row.
- `_time` is an ISO date: `new Date(row._time)`.
- `rows` may be empty, and a column may hold no numeric value.
- The function is called again at each new result, option, theme or **width**: it redraws everything.

## Rules

1. **Data is written with `textContent`**, never `innerHTML`: it comes from logs.
2. **Everything clickable also answers the keyboard**: a `<button>`, or `role="button"`, `tabindex="0"`, `Enter` and `Space`.
3. **A colour never states a condition alone**: add a word, a sign or an icon.
4. **No `urbex.set` in the drawing function**: the search would start again endlessly.
5. **No module, no external font, no network**: the frame refuses them. A file of the same app is loaded by a relative address, such as `commun.js` or `world.js`.
6. **No text measuring** (`getBBox`, `getComputedTextLength`, `measureText`): estimate room from the number of characters, about 6.2 px per character at 11 px.
7. **Computed colours come from `theme.colors`**, colours written in a style come from CSS variables (`var(--series-1)`).
8. **Height is natural**: the frame follows the content. The `fill` option takes the height the author fixed (`innerHeight`).
9. **Displayed words follow the language**: `t('français', 'English')`.

## The common files

Each visualization loads `commun.css` and `commun.js`, placed next to it, then asks for the helpers it needs:

```html
<link rel="stylesheet" href="commun.css?v=2">
<div class="wrap"><div id="out"></div></div>
<script src="commun.js?v=2"></script>
<script>
  urbex.render((received) => {
    const { fields, rows, options, theme } = received;
    const { t, num, txt, svg, pickable, empty } = commun(received);
    if (!rows.length) return empty(t('Aucun résultat.', 'No results.'));
    // …
  });
</script>
```

| Helper | Role |
|---|---|
| `t(fr, en)` | the word in the person's language |
| `num`, `one`, `txt`, `flag` | read a value: number or `null`, first number of a list, text, yes or no |
| `nf`, `cf`, `fmt`, `pctText` | write a number: integer, shortened, one or the other by its size, percentage |
| `el`, `svg` | create an element; `null` and `false` are ignored among the children |
| `empty(text)` | replace the drawing with a sentence, in `#out` |
| `pickable(element, row, field, category)` | make clickable, with the keyboard too; `category` fills the entrusted token |
| `mix`, `lum`, `rgb` | mix two colours, choose black or white text |
| `niceTicks(min, max, count)` | round ticks |

After a change in a common file, raise `?v=` everywhere: Splunk Web and the browser keep the old one as long as its address does not change.

After a change of header, option, `tools/adaptateur.js` or the front's frame (`web/src/extension`), run `node tools/splunk.mjs`. Before shipping, raise `build` in `default/app.conf`: it is what makes browsers read Splunk Web's files again.

`commun.css` gives the classes `.lbl`, `.val`, `.grid`, `.axis`, `.pick`, `.empty`, `.legend` and `.wrap` (scrolls sideways). The visualization's `<style>` only keeps what is its own.

## Common options

| Option | Effect |
|---|---|
| `unit` | written after values |
| `color` | 1 to 8: colour of the series or of the scale |
| `min`, `max` | bounds of a colour scale or of an axis |
| `fill` | `1`: take the height fixed by the author |

## Filtering on click (optional)

The dashboard's author may entrust a token to the visualization:

```xml
<option name="urbex.tokens">host_token</option>
<option name="urbex_viz.treemap.set">host_token</option>
```

When `options.set` names a token that `tokens` contains, a click on a category calls `urbex.set(options.set, value)` **on top of** `urbex.click(row, field)`. The value is that of the category clicked, as text. Never from the drawing function: only from the gesture.

`pickable` takes care of it when given the category. Without an entrusted token, nothing changes.

## Mandatory header

Each file starts with this comment, which is the documentation of the visualization:

```html
<!--
  <name> : one sentence saying what the visualization shows.
  Fields :  which fields, in which order, and what happens if some are missing.
  Options : the list of options, with their default value.
  Click :   which row is sent by urbex.click, and for which field.
-->
```

## Checking without a browser

`node tools/check.mjs` (from `examples/urbex_viz`) draws each extension with the trial data of `tools/fixtures/<name>.mjs`, in light and dark, at 900 then 380 px wide, with an empty result, and checks the rules above. Format of a trial file:

```js
export default [
  {
    label: 'name of the trial',
    fields: ['host', 'count'],
    rows: [{ host: 'web-01', count: '12' }],
    options: { unit: 'events' },
    dark: false,      // dark theme
    width: 900,       // width of the frame
    clicks: true,     // a click (then Enter) must call urbex.click
    expect: /web-01/, // must be found in the drawing
  },
];
```

`node tools/check.mjs <name>` checks a single extension. The test bench forbids `innerHTML`, the network, modules, external addresses and text measuring.

## Reference

`appserver/static/extensions/heatmap.html` shows the contract applied: a colour matrix, a scale computed from the theme, an empty result, a narrow width.
