# urbex-front

Web front to search and visualise data for Splunk, with a local Splunk in a Podman container.

## Getting started

1. Put the `splunk-*-linux-amd64.tgz` package in `Downloads` (or pass `-Tgz path`).
2. Read the [Splunk General Terms](https://www.splunk.com/en_us/legal/splunk-general-terms.html), then:

   ```powershell
   .\start.ps1 -AcceptLicense
   ```

   The front is at http://localhost:8180. After a change to the front only: `.\start.ps1 -FrontOnly`.

3. Inject the demo data (`demo` index) once Splunk is `healthy`:

   ```powershell
   node demo\generate.mjs          # 7 days of history
   node demo\generate.mjs --live   # then a continuous flow
   ```

To develop the front with hot reload, at http://localhost:5180:

```powershell
cd web
npm install
npm run dev
npm test
```

After a Windows restart: `podman machine start`, then `podman start splunk-local urbex-front urbex-collector`.

Account `admin`, password in `.env` (generated at the first start, not in git).

Without Splunk or containers: [urbex](https://github.com/INTARYNX/urbex) builds with this front inside and fits in a single program (`URBEX_FRONT`, see its README).

## Adding files

In Search, "Add files", or drop them anywhere on the page: logs, CSV, TSV, JSON. The source type is guessed from the name and can be corrected before sending. With urbex only, up to 512 MB per file; `edit_tcp` is needed.

## Logs of Podman containers

```powershell
.\start.ps1 -FrontOnly -Collect              # collector in a container, follows the running containers
.\start.ps1 -FrontOnly -Collect -Only enli  # only those whose name starts so
```

The `urbex-collector` container receives the Podman socket: it has full control of Podman.
Without a container: `node collect\podman-logs.mjs` (do not run both at once, entries would be doubled).
Email addresses are replaced with `<email>` before sending (`--keep-emails` in script mode to keep them).

Entries arrive in the `podman` index: `host` is the container's name, `severity` is `error`, `warning` or `info` (guessed from the text).
The collector resumes where it stopped. These logs may hold other personal data (names, identifiers), and the Free licence caps at 500 MB a day.

## Language

The interface exists in French and English. It follows the browser's language; the list at the top right lets you choose another. Dates and numbers follow too.
To add a language: copy `web/src/lang/fr.js`, translate it, and declare it in `web/src/i18n.js`. In the code, every displayed text is written in English in `tr('…')`; `npm test` reports missing translations.

## Dashboards

Dashboards are Splunk's, in the classic format (Simple XML): you open those of installed apps, import an `.xml` file, and what you create here also opens in Splunk Web.
"Add to a dashboard" saves the last search, with its time range, as a panel of a new or existing dashboard.

### What is displayed

- Elements: charts (column, bar, line, area, pie, scatter, bubble, gauges), tables and their formats, single values, events, point maps, HTML, small multiples (trellis).
- Inputs: time range, dropdowns, multiselects, checkboxes, radio buttons, links, text, submit button.
- Tokens: `$name$`, filters `|s |h |u |n`, `<init>`, `<change>`, `<condition>`, `<eval>`, `depends`/`rejects`, `$job.…$`, `$result.…$`, `form.…` in the address.
- Base searches and their post-processes, saved reports, refresh.
- Clicks: `$click.…$`, `$row.…$`, `$trellis.…$`, `$earliest$`/`$latest$` have the values observed on Splunk 10.9. Without `<drilldown>`, a click opens the search of the events concerned, as in Splunk.

Not displayed: Dashboard Studio, Splunk visualizations added by an app, and choropleth maps (their data appears as a table).
A dashboard whose searches write or act (`outputlookup`, `delete`, `sendemail`…) waits for your consent before running them.

### Visual editor

"Edit" opens the editor: add, drag, duplicate and remove panels, set the search, time range, display, inputs, tokens and click action, undo and redo.
The token list says where each one is set and used, and reports those nothing sets.
The editor changes the XML in place: what it cannot set is kept, and stays reachable through "XML" (an element) or "Source" (the dashboard). It may only change how quotes and entities are written, and rewrites tags from before Splunk 6.2 as Splunk does.
Saving an app's dashboard changes it for the current user, according to the rights Splunk gives.

## Modules

A Splunk app with a menu (`data/ui/nav/default.xml`) becomes a module: a tab, its pages, its home. This is the way to add a tool without touching the front: you create it, or ask an AI to, which finds the rules in [AGENTS.md](AGENTS.md). See [Creating an app](docs/apps.md#making-it-a-module-a-tab-and-a-menu).

Everyone chooses in Settings the module that opens at sign-in.

## Administration

The tab appears for accounts that may manage indexes, inputs, lookup tables, apps, configuration, users or roles, on urbex as on Splunk:

- **Server**: version, start, size of indexes, disk space.
- **Indexes**: events, size, dates; create, delete, set the retention and sizes kept, the archive folder; "Buckets" shows the index's files by state (hot, warm, cold) and closes those being written.
- **Data inputs**: monitored files, TCP and UDP ports, HTTP tokens and the collection port; create, set, turn off, delete.
- **Forwarders**: the machines that sent within the last day, Splunk forwarders and `urbex-forwarder` together: address, version, volume received, last news; a machine silent for two minutes moves to the top. "Connect a machine" gives `outputs.conf` and `inputs.conf` ready to copy. Receiving ports are opened and closed here. Needs `admin_all_objects`.
- **Deployment**: the apps forwarders come to fetch, Splunk's and `urbex-forwarder`. Managed machines, with their classes and the state of each app; server classes to create, set, delete; `deploymentclient.conf` ready to copy for a new machine. With urbex, an archive is dropped from here; with Splunk, the app goes into `etc/deployment-apps`. On Splunk, the restart shown for an app placed in several classes does not tell the classes apart. Needs `list_deployment_server`, and `edit_deployment_server` to change.
- **Lookup tables**: send a CSV file (comma, semicolon or tab; UTF-8 or Windows), with a preview before sending; view, download, replace, delete. Splunk's API receives no file: the front writes the table with an `outputlookup` search, the same on urbex. Splunk therefore keeps a copy of the content in `_audit`. A large table goes through a temporary one, so as never to leave one half written. `.gz`, `.kmz` and `.mmdb` files are not sent from here; a lookup definition is set in Configuration, Transforms. Needs `output_file` and `upload_lookup_files`.
- **Apps**: version, state; enable, disable, delete. With urbex, dropping an archive shows what it holds before installing it; with Splunk, installation goes through Splunk Web.
- **Configuration**: the server's `.conf` files, with the same screens and the same calls on Splunk and urbex: server, encryption, cluster, email, source types, transforms, encrypted ports, macros, event types, tags. urbex adds remote sources, database outputs and lookups. "All .conf files" opens the rest, key by key. Needs `admin_all_objects`.
- **Users**: create, change, delete; roles, password, time zone.
- **Roles**: inheritance, readable indexes, event filter, capabilities.

When a change waits for a restart, a banner says so and offers to restart (`restart_splunkd`). urbex names the settings waiting; Splunk announces nothing for a `.conf` file, so the banner follows the page changed. Changing the API's address or encryption also requires changing `SPLUNK_URL`.

Lowering a limit of an index removes its oldest events; the screen asks first.

## Datasets

A dataset is a search that has a name, with its fields and subsets. It is a Splunk data model: same format, same rights, readable and editable on both sides.

- **Create**: run an event search, then "Save as a dataset". The fields found are taken with their type; the search's `eval` and `rex` become calculated fields.
- **Content**: for each field, the share of events that fill it, the number of distinct values and the most frequent ones, measured on the last 10,000 events. A calculated field is tried before being saved. Splunk stops counting distinct values at 500: the page then shows "≥ 500".
- **Subsets**: a condition added to the chosen set, with the number of events of each.
- **Explore**: a measure, a grouping, filters, over time or not. The page shows the chart and the search produced, which opens in Search or is added to a dashboard. The address keeps the choices.
- **Speed**: a summary kept by the server (data model acceleration) for the chosen time range. Needs a shared dataset.

Transaction sets, lookups and geolocation of an existing data model are kept as they are, but are not edited here.

## Suites: pages written as searches

A Suite is a set of linked pages: a single text, where each search feeds a table or a chart and a click opens another page, including from a classic dashboard. The chosen time range follows from page to page. A Suite is saved in a classic view. See [what they bring compared with a dashboard](docs/suites-and-dashboards.md) and [their syntax](docs/suites.md).

## Databases

With urbex, the "Databases" tab declares connections to PostgreSQL, SQL Server, Oracle and ClickHouse, tests them, and schedules readings: the rows of a query become events of an index. The "Tables" button shows what the connection's account can read, with columns and first rows; from there, a click opens the search or prepares a scheduled reading. "Add to events" writes the `dbxlookup` search that completes events with a table, for example the client's name from `client_id`, and counts those that found their row. A change applies at once. The tab only appears for accounts with rights on databases; it does not exist with Splunk, where DB Connect has its own screen.

## CSS of classic dashboards

CSS written for Splunk applies, in the same order:

1. the app's `dashboard.css`, automatically;
2. the files of `stylesheet="a.css, other_app:b.css"`;
3. the `<style>` of `<html>` panels, even hidden ones, with their tokens.

The names this CSS targets are Splunk's: `.dashboard-row`, `.dashboard-cell`, `.dashboard-panel`, `.panel-title`, `.dashboard-element`, `.panel-body`, `.input`, `.single-result`, and `#row1`, `#panel1`, `#element1`, `#input1`, `#content1` for what has no `id`. The inside of a chart, table or input differs from Splunk. Apps' images and `<html src="page.html">` are displayed too.

Two deliberate limits: this CSS changes nothing outside the dashboard (`body` there means the dashboard), and it loads no file from another site.

Splunk serves these files on its web port, not on the API's: `SPLUNK_WEB_URL` gives its address to the front (`http://splunk-local:8000` in the container, `http://localhost:8000` in development). With urbex, it is the same address as `SPLUNK_URL`.

### Extensions

A display of your own is a single HTML file put in an app. It receives the results of a search, in an isolated frame: no session, no network, no consent to ask. `<viz type="app.name">` shows it in a dashboard, `--- extension name=app.name` in a Suite. The guide, readable by an AI: [docs/extensions.md](docs/extensions.md); an app to copy: [examples/urbex_examples](examples/urbex_examples).

Creating an app, packaging and installing it, step by step: [docs/apps.md](docs/apps.md).

### JavaScript of dashboards

`dashboard.js` and the files of `script="…"` run in the page, **with all the rights of the signed-in person**, as on Splunk. Nothing runs without consent: the first time, an administrator (`admin_all_objects`) clicks "Allow the scripts of …" in the dashboard. The consent applies to the whole app and to all accounts; it is withdrawn in Administration > Server. It is written in `etc/system/local/app.conf`, stanza `[urbex:<app>]`.

A script has `require`, jQuery, Underscore and Backbone, and:

- `splunkjs/mvc`: `Components`, `default` and `submitted` tokens, `tokenSafe`;
- `searchmanager`, `postprocessmanager`, `savedsearchmanager`: results, `search:start`, `progress`, `done`, `error` events;
- the dashboard's elements by their `id`: `settings`, `$el`, `getVisualization`, `click` and `rendered` events, and inputs with `val()` and `change`;
- `tableview`: `BaseCellRenderer`, to draw cells; `simplesplunkview`, for a small display of your own;
- `utils`, `tokenutils`, `simpleform/formutils`, `simplexml/ready!`, and the other files of allowed apps, with `text!` and `css!`.

Not supported: creating a Splunk chart, table or input from a script (`chartview`, `new TableView`…), expandable rows, `mvc.createService` and Splunk's internal modules. The dashboard then names what is missing and the rest goes on. Scripts do not run while editing.

This interface follows Splunk's public documentation; no SplunkJS code is reused. RequireJS, jQuery, Underscore and Backbone are under the MIT licence.

## Alerts

"Create an alert" schedules the last search in Splunk: it fires beyond a number of results over a given window.
An alert can stay silent for a while after firing and send an email, with the first twenty results; the mail server is set in Splunk or urbex.
For the message's links to lead to this front, give its address to the `hostname` setting of `[email]` (`alert_actions.conf`).
The "Alerts" page shows the firings (kept 7 days), and lets you suspend and delete.
As long as a tab of the front is open, a counter reports new firings, and the browser notifies them if allowed. No email is sent.
This watch keeps the Splunk session alive: sign out on a shared computer.
The Free licence, after the 60 trial days, turns alerts off.

## Typing searches

The bar offers commands, fields and values: `Tab` accepts, arrows then `Enter` choose, `Esc` closes.

## Using with urbex

The same front works with [urbex](https://github.com/INTARYNX/urbex), a clone of Splunk in Rust, which has the same ports and the same configuration files. To run it next to Splunk, give it other ports in `etc/system/local`:

```ini
# web.conf
[settings]
mgmtHostPort = 127.0.0.1:8189

# inputs.conf (HTTP collection)
[http]
disabled = 0
port = 8188
[http://demo]
token = <guid>
index = demo

# indexes.conf
[demo]
```

Also create the `admin` account with `user-seed.conf` (see urbex's README), then:

```powershell
# in the urbex repository
urbex start

# in this repository
$env:SPLUNK_URL = 'https://127.0.0.1:8189'
cd web; npm run dev                      # http://localhost:5180
```

To load data there, set `SPLUNK_HEC_URL` (`https://127.0.0.1:8188`), `SPLUNK_HEC_TOKEN` (the token of `inputs.conf`) and, for the collector, `SPLUNK_PASSWORD` (urbex's `admin` password), then run `node demo\generate.mjs` or `node collect\podman-logs.mjs`. The collector writes to the `podman` index, to be declared too. Give it a separate `STATE_FILE`, otherwise it resumes at the position reached with Splunk.

`start.ps1` and the containers remain reserved for Splunk.

## Ports (bound to 127.0.0.1)

| Port | Role |
|---|---|
| 8180 | this front (nginx, which relays the API) |
| 8000 | original Splunk interface |
| 8088 | HEC collection |
| 8089 | REST API, used by the front through the Vite proxy |

## Good to know

- The password and the HEC token are only applied at the first start. To start over:
  `podman rm -f splunk-local; podman volume rm splunk-local-etc splunk-local-var`
- The trial licence lasts 60 days. The Free licence that follows limits to 500 MB a day and removes accounts and authentication.
- The API is relayed by nginx in the front's container (`web/nginx.conf.template`), and by Vite in development.

## Licence

The code of this repository is distributed under the **MIT licence** (see [LICENSE](LICENSE)).
