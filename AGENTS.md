# Building on urbex, for AI agents

urbex is a data analysis tool: [urbex](https://github.com/INTARYNX/urbex) collects, indexes and
searches (Rust, compatible with Splunk), and this repository is its web front (Svelte). People fork it
and ask you for the tool they need. **Build that tool as a module, not as a change to the front.**

## A module is an app with a menu

One folder of plain files, in Splunk's app format. Nothing to compile. Installed on a server, it gets
its own tab, pages and home page, and it survives every update of urbex.

```
my_module/
  default/
    app.conf                          name, version, visibility
    data/ui/nav/default.xml           the menu: it makes the tab
    data/ui/views/*.xml               the pages: dashboards or Suites
    indexes.conf                      where its data goes
    inputs.conf, db_inputs.conf       what it collects
    props.conf, macros.conf           how it is read
    savedsearches.conf                reports and alerts
  appserver/static/extensions/*.html  its own visualizations
  lookups/*.csv                       reference tables
  metadata/default.meta               who can read and change it
```

`default/app.conf`:

```ini
[ui]
label = My module
is_visible = 1

[launcher]
version = 1.0.0
description = What it does, in one sentence
```

`default/data/ui/nav/default.xml`:

```xml
<nav>
  <view name="overview" default="true"/>
  <view name="details"/>
  <collection label="More">
    <view source="unclassified"/>
    <a href="https://example.com/help">Help</a>
  </collection>
</nav>
```

`metadata/default.meta`:

```ini
[]
access = read : [ * ], write : [ admin ]
```

## Choose the smallest piece that does the job

| Need | Piece | Reference |
|---|---|---|
| Charts, tables, filters, clicks between panels | a dashboard (Simple XML) | [docs/apps.md](docs/apps.md) |
| Linked pages: a list, then one page per item | a Suite | [docs/suites.md](docs/suites.md) |
| A drawing that does not exist yet | an extension: one HTML file, isolated | [docs/extensions.md](docs/extensions.md) |
| Files, network ports, scripts | `inputs.conf` | [configuration.md](https://github.com/INTARYNX/urbex/blob/master/docs/configuration.md) |
| Rows of a database, on a schedule | `db_inputs.conf` | same |
| Something none of these can do | a change to the front or to urbex, generic enough for every module | the code |

The documents are in French; the names, keys and examples in them are the real ones.

## Models to copy

- [examples/urbex_examples](examples/urbex_examples): a small module, with one dashboard, one Suite and one extension.
- [examples/urbex_sqlserver](examples/urbex_sqlserver): a full one. It collects from SQL Server every second and draws execution plans.
- [examples/urbex_viz](examples/urbex_viz): visualizations only. It has no menu, so no tab.

## Try it

1. Build or get the portable urbex (see its README) and start it once: it creates `urbex-data` next to it.
2. Put the folder in `urbex-data/etc/apps/`. Restart after adding `indexes.conf` or `inputs.conf` by hand; reload the page for the rest.
3. Test a page without waiting for data: `| makeresults format=csv data="host,errors
web1,12"`.
4. Check: no results, a very long name, dark mode, a phone screen, keyboard only.

To open urbex on the module, write this in `etc/apps/user-prefs/local/user-prefs.conf`:

```ini
[general]
default_namespace = my_module
```

Share it as one file: `tar -czf my_module.tgz my_module`, installed from Administration, Apps.

## Rules

- Search results come from logs, so from anyone. In an extension, write them with `textContent`, never `innerHTML`.
- No password or token in a module: it is a file that people copy.
- Ship in `default/`, never in `local/`, which holds what each server changed.
- The folder name is the identifier. Do not rename it after the first release.
- Tell the user what you put in `bin/`, `inputs.conf` and `authorize.conf`: these act on the server.

## If you do change the front

- `cd web && npm ci && npm test && npm run build`. Development: `SPLUNK_URL=<server> npm run dev`.
- Every displayed text is written in English in `tr('…')` and translated in `web/src/lang/fr.js`; a test checks it.
- It must keep working with Splunk as well as with urbex.
- Comments and commit messages are in French.
