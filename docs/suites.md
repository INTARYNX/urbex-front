# Suites: pages written as searches

This document describes the idea and its rules. To know when to prefer a Suite to a dashboard, see [Suites and dashboards](suites-and-dashboards.md).

## Why

A Simple XML dashboard fixes its structure in advance. Its drilldown can change tokens, show or hide a panel, or open another view. As soon as a click must lead to a real detail (one page per host, per user, per command), you have to pile up tokens and hidden panels, and the dashboard becomes hard to read and to change.

A Suite, a set of linked pages, takes the problem differently: **a click opens another page**, with its own searches and its own layout.

## The model

It is inspired by [SQLPage](https://sql-page.com), which builds sites from SQL files:

- a Suite is a text, made of pages; the first one opens first;
- a page is a series of blocks: a component, then the search that feeds it;
- a page's parameters are in its address.

```
title="Web" range=-7d

=== hosts title="Hosts"

--- text
Events of the `demo` index. Choose a host to see its **detail**.

--- table title="Hosts" link="host?name=$row.host$"
index=demo | stats count by host

=== host title="Host $name$"

--- chart type=line title="Errors on $name$"
index=demo host=$name$ status>=500 | timechart count

--- table title="Top addresses" link="https://example.com/search?q=$row.uri$"
index=demo host=$name$ | top uri
```

A click on `web-01` opens the `host` page, at the address `#p=search/web&page=host&name=web-01`.

| Line | Attributes |
|---|---|
| header of the Suite | `title`, `range` (time range up to now, `-24h` by default) |
| `=== name` | `title`, `range` if it differs from the Suite's |
| `--- table` | `title`, `link`: the whole row is a link |
| `--- list` | `title`, `link`: one element per result row, see [Lists](#lists) |
| `--- chart` | `title`, `type`: `line` (by default), `area`, `column`, `bar`, `pie` |
| `--- single` | `title`, `link`, `unit`, `caption`, `levels`: a single value, see below |
| `--- map` | `title`, `link`: a map of the `latitude` and `longitude` columns (`geostats`) |
| `--- tab` | `name`, `title`: the blocks that follow go into this tab |
| `--- include` | `page`: the blocks of another page, see [Included pages](#included-pages) |
| `--- write` | `title`, `fields`, `button`: writes into a table or an index, see [Writing](#writing) |
| `--- field` | `name`, `title`, `default`, `values`: describes a field of the `write` block that precedes |
| `--- extension` | `name`, `title`, `link`, `options`, `sets`, `height`: a display added by an app, see [Extensions](extensions.md) |
| `--- text` | `title`; headings `#`, lists `-`, `**bold**`, `` `code` ``, `[link](page?name=value)` |
| `--- input` | `name`, `title`, `default`, `values`, `multiple`: a field of the page, see below |

`width` also places a block next to the others, see [Blocks side by side](#blocks-side-by-side).

`$name$` is a parameter of the address, `$row.<fieldname>$` a value of the row, in `link` only, and `$$` a dollar. The names `p`, `page`, `tab`, `earliest`, `latest`, `d`, `q`, `r` and `alerts` are taken by the application. A link targets a page of the same Suite or an `http(s)` address. A faulty Suite shows the error and its line, and cannot be saved.

## Time range

Each page has a time range picker. The choice goes into the address (`earliest`, `latest`) and **follows the links from page to page**. A link may fix its own: `link="host?name=$row.host$&earliest=-1h"`. Real-time ranges (`rt…`) are refused.

The state being in the address, the back button, reloading and sharing a link work without adding anything.

## Fields

```
=== traffic title="Traffic, status $status$"

--- input name=status title="Status" default="*" values="200,404,500"

--- input name=host title="Host" default="*"
index=web | stats count by host

--- input name=user title="User" default="*"

--- table title="Requests"
index=web status=$status$ host=$host$ user=$user$ | stats count by uri
```

A field fills the parameter of its name. Its choice goes into the address, like a click, and only the searches that use it start again. Fields show at the top of the page, in their order.

- The list comes from `values`, or from a search: its first column gives the values, and a `label` column, if it exists, the names shown. With neither, you type the text.
- `default` applies when the address says nothing. Without it, the page waits for the field to be filled.
- `default="*"` adds "All". It only works in the `search` part: `where a=$x$` would compare with a star, and `host=*` leaves out the events without a `host` field.
- A list may depend on another field. Changing the latter brings it back to its default value.
- A link to another page does not pass a field left on "All".
- `multiple=yes` allows several choices of a list. The parameter is then written `host IN ($host$)`, the only form accepted. The choice leaves when the list closes. In the address, the parameter repeats: `host=web-01&host=web-02`.
- Tried on urbex and on Splunk 10.9.

## Blocks side by side

```
--- chart width=2/3 title="Requests"
index=web | timechart count by status

--- table width=1/3 title="Top hosts"
index=web | stats count by host
```

- `width` is `1/2`, `1/3`, `2/3`, `1/4` or `3/4`, on all blocks except fields and tabs.
- Blocks that have a width follow one another on a line as long as they fit. A block without `width` takes the whole page and starts a new line.
- On a narrow screen, or in a narrow preview, each block takes the whole width again.

## Included pages

```
=== web title="Web"

--- include page=filters

--- table title="Requests"
index=web host=$host$ | stats count by uri

=== errors title="Errors"

--- include page=filters

--- table title="Errors"
index=web host=$host$ status>=500 | stats count by uri

=== filters

--- input name=host title="Host" default="*"
index=web | stats count by host

--- single title="Events"
index=web host=$host$ | stats count
```

- `include` puts at that place the blocks of another page of the Suite. Its fields and parameters become those of the page that includes it; its title and time range are not used.
- The included page remains an ordinary page: the preview shows it alone when the cursor is in it. Written after the others, it only opens through a link.
- It may include another one, but not itself, and cannot have tabs. It may be included in a tab.

## Lists

```
--- list title="Hosts" link="host?name=$row.host$"
index=web | stats count as events max(_time) as _time values(path) as description by host
| table host description events _time
```

- The first column gives the title of the element, or the one named `title`. A `description` column is written under it. The others follow, with their name; an empty value is left out.
- A multiple value is written on one line, separated by commas.
- The whole element is a link. The order is the search's, in pages of 20.

## Single values and tabs

```
--- single title="Errors" caption="last 24 hours" levels="10,50" link="errors"
index=web status>=500 | stats count

--- single title="Requests"
index=web | timechart count

--- tab name=hosts title="Hosts"

--- table
index=web | stats count by host

--- tab name=map title="Map"

--- map title="Visitors"
index=web | iplocation clientip | geostats count
```

- Single values that follow one another are placed side by side, without `width`. With `_time` (`timechart`), the last value shows with its trend and its curve.
- `levels` takes one to three thresholds and colours from green to red. Written decreasing (`levels="99,95"`), a low value is the red one.
- Blocks written before the first tab always stay visible. **Only the open tab runs its searches.** It is in the address: `link="host?name=$row.host$&tab=errors"` opens the page on that tab.
- Tried on urbex and on Splunk 10.9, like multiple choice.

## Writing

```
=== host title="Host $name$"

--- write title="Add a note" fields="note" button="Add"
| makeresults | eval host=$name$, note=$note$, at=now()
| table host note at | outputlookup append=true notes.csv

--- table title="Notes"
| inputlookup notes.csv | search host=$name$
```

- `fields` names the texts to type. They are all mandatory, belong to the block, and do not go into the address.
- `--- field`, right after the block, describes one of these fields: its title, its starting value, and its list of choices, taken from `values` or from a search, as for a page field:

  ```
  --- write title="Follow up" fields="status,owner,note" button="Save"
  | makeresults | eval host=$name$, status=$status$, owner=$owner$, note=$note$
  | table host status owner note | outputlookup append=true follow.csv

  --- field name=status title="Status" values="open,handled" default=open

  --- field name=owner title="Owner"
  | inputlookup team.csv | table user
  ```

  This search may use the page's parameters, not the other fields of the block.
- **Nothing is written when a page or a link opens.** The button opens a confirmation, which shows the exact search and says whether it adds rows or replaces the whole table.
- The search ends with a single `outputlookup` or `collect`, whose destination is written in the page. No other command that acts is allowed, nor macros, nor comments: the confirmation must show everything.
- Once the write is done, the other blocks of the page read their data again. Before the first write, a search that reads the table finds nothing, or says it does not exist.
- Rights are those of the account: Splunk and urbex ask for the `output_file` capability, or `run_collect` for `collect`.
- A typed value may contain `*` or a range of addresses if it only serves in `eval`.
- `outputlookup` and `collect` are tried on urbex and on Splunk 10.9.

`collect` adds events to an index, where they stay and accumulate with their date:

```
--- write title="Mark as handled" fields="note" button="Handled"
| makeresults | eval host=$name$, note=$note$ | collect index=notes sourcetype=note
```

- The index must exist. If the server does not know it, the confirmation says so: a Splunk search head may not know the indexes of its indexers.
- The options allowed are `index`, `source`, `sourcetype`, `host`, `marker` and `addtime`. Internal indexes (`_…`) are refused. In Splunk, a `sourcetype` other than `stash` counts in the licence.
- `host` becomes `orig_host` in the written event, as do `source` and `sourcetype`.
- The page reads its data again at once, then five seconds later, the time to index.

## From a classic dashboard

A classic dashboard opens a Suite as it would open another view, with an ordinary drilldown; its XML remains valid in Splunk:

```xml
<drilldown>
  <link>/app/search/web?page=host&amp;name=$click.value|u$&amp;earliest=$earliest$&amp;latest=$latest$</link>
</drilldown>
```

- `earliest` and `latest` pass the time range, as between two Splunk dashboards: without them, the page takes its own. `$earliest$` and `$latest$` are the bounds of what was clicked, hence those of a single point on a chart over time.
- The browser's back button returns to the dashboard, with its inputs; likewise between two dashboards.

## Rules

1. **The language does not change.** A page holds ordinary searches, which copy as they are into the search screen once the parameters are replaced. The display is decided in the block's header, never by a command added to UPL.
2. **Splunk and urbex.** Pages go through the common REST API, in the browser, with the user's account: their rights apply, and Splunk has nothing to install.
3. **Beside Simple XML, not in its place.** Classic dashboards remain the format compatible with Splunk. A Suite only opens in this front.
4. **A value stays a value.** See below.

## Security

SQLPage passes parameters to the database separately from the query. UPL has no equivalent: a value is inserted into the text of the search. Without care, a trapped link could add a command to it.

- In a search, a parameter is always put between quotes and escaped. There is no raw form.
- It must be a whole value: `host=$name$`. The page is refused if it is inside quotes, a macro or a comment, glued to other text, or in the place of a command: the added quotes would not protect there.
- Only the author can widen: `*` is only accepted if written in `default`.
- A value that contains `*` or a range of addresses (`10.0.0.0/8`) is refused: Splunk widens it even between quotes, and `\*` does not escape it. Likewise for three backticks, which urbex reads as a comment even in a string.
- In an address, it is encoded; in a title or a text, it shows as text.
- A link only leads to another page or to an `http(s)` address whose server is written in the page.
- A missing or empty parameter is reported, and no search is run.
- Commands that write or act (`outputlookup`, `delete`, `sendemail`…) are refused, except `outputlookup` and `collect` in a `write` block, after confirmation.

The author remains responsible for: a parameter used as a pattern (`like`, `match`) or as a table name (`inputlookup $name$`) lets the link choose that pattern or table.

## Why not fork SQLPage

SQLPage is free (MIT) and written in Rust, so a fork is possible. But its heart is reading SQL, connecting to databases and passing parameters: all of that would have to be replaced. What would remain is mostly the display components, of which this front already has the essentials. A fork would also require one more server next to Splunk, to be linked to its accounts, and a constant follow-up of their versions.

This opinion rests on SQLPage's documentation, not on a reading of its code.

## Where Suites are

A Suite is saved in **a valid classic view**, one HTML panel of which carries the text in a `CDATA`. It therefore has the rights and the backup of a view, and Splunk has nothing to install. Splunk Web shows this text and says where to open it.

- "New" creates a private Suite of three linked pages, in the `search` app.
- The editor shows the page next to the text. The preview follows the cursor from page to page, and updates when typing stops, if the text is right. **Only the changed searches start again.** A missing parameter is filled above the preview, or by clicking a link.
- The text is coloured, and the editor suggests what comes next: components, attributes, pages of a link and their parameters, columns, commands, fields, indexes and hosts. Tab accepts, Esc closes, Ctrl+Space asks again. Fields and their values are those the Suite names, then **those of the data**: when typing stops, the editor looks at 500 events of the current search, over the page's time range. Parameters and subsearches do not filter there, and a search of more than 10 seconds is abandoned.
- The front recognises these views by their content and leaves them out of the dashboard list.
- Tried on urbex and on Splunk 10.9, which returns the saved text identically.

## Sharing

"Share" opens a Suite to other accounts, with the ordinary rights of a view. Classic dashboards have the same button.

- It is visible to its owner alone, to the users of its app, or to those of all apps.
- Each role can open it, or also change it. A shared Suite is changed in place, for everyone.
- Only a role that writes in the app can share there (`admin` and `power` in `search`).
- Sharing a Suite does not give access to the data: searches keep the rights of the person who opens the page.
- Tried on urbex with two accounts, and on Splunk 10.9 with the `admin` account only.
