# Creating an app and its displays

An app is a folder installed on a server: dashboards, Suites, searches, tables, and displays of its own (the **extensions**). Its format is Splunk's. It is shared as a single file.

This guide goes from the empty folder to the installed app. It can also be given as is to an AI: see [Having an AI write the app](#having-an-ai-write-the-app).

1. [A first app](#a-first-app)
2. [Making it a module: a tab and a menu](#making-it-a-module-a-tab-and-a-menu)
3. [Adding a display](#adding-a-display)
4. [Packaging and installing it](#packaging-and-installing-it)
5. [What it can contain](#what-it-can-contain)
6. [Releasing a new version](#releasing-a-new-version)
7. [When something does not work](#when-something-does-not-work)

## A first app

Create a folder `my_app`. Its name is the identifier of the app: letters, digits, `_` and `-`, no space. It does not change afterwards.

```
my_app/
  default/
    app.conf                          the card: name, version, author
    data/ui/views/activity.xml        a dashboard
  appserver/static/extensions/
    goals.html                        a display
  metadata/default.meta               who can read and change
```

`my_app/default/app.conf`:

```ini
[ui]
label = My app
is_visible = 1

[launcher]
version = 1.0.0
author = Your name
description = Server activity, compared with a goal
```

`my_app/metadata/default.meta`: everyone reads, administrators change.

```ini
[]
access = read : [ * ], write : [ admin ]
```

`my_app/default/data/ui/views/activity.xml`: a classic dashboard. It reads the `_audit` index, which every server fills, and which an administrator can read.

```xml
<form>
  <label>Server activity</label>
  <fieldset submitButton="false">
    <input type="text" token="goal"><label>Goal</label><default>50</default></input>
  </fieldset>
  <row>
    <panel>
      <viz type="my_app.goals">
        <title>Events per action</title>
        <search>
          <query>index=_audit | stats count by action | sort - count | head 8</query>
          <earliest>-7d</earliest><latest>now</latest>
        </search>
        <option name="my_app.goals.goal">$goal$</option>
        <drilldown><set token="action">$row.action$</set></drilldown>
      </viz>
    </panel>
    <panel depends="$action$">
      <table>
        <title>Users: $action$</title>
        <search>
          <query>index=_audit action=$action|s$ | stats count by user</query>
          <earliest>-7d</earliest><latest>now</latest>
        </search>
      </table>
    </panel>
  </row>
</form>
```

The simplest way to a real dashboard: build it on screen, then copy its XML here.

## Making it a module: a tab and a menu

With a menu, the app becomes a **module**: its tab next to urbex's, its pages below, and its home page. The file is Splunk's, `my_app/default/data/ui/nav/default.xml`:

```xml
<nav>
  <view name="activity" default="true"/>
  <view name="users"/>
  <collection label="More">
    <view source="unclassified"/>
    <a href="https://example.com/help">Help</a>
  </collection>
</nav>
```

| | |
|---|---|
| `<view name="…"/>` | a dashboard or a Suite of the app; `default="true"`: the home, otherwise the first page |
| `<view source="unclassified"/>` | all the pages the menu does not name; `all`: all of them; `match="word"`: those whose name contains that word |
| `<collection label="…">` | a submenu |
| `<a href="…">` | an `http(s)` link, in a new tab |

Pages the front cannot show are left out: `search`, `reports`, Dashboard Studio, saved reports (`<saved>`). Without a page to show, with `is_visible = 0` or once disabled, the app has no tab. Beyond four modules, they go into a list.

Everyone chooses in Settings the module opened at sign-in. For all urbex accounts, write `[general] default_namespace = my_app` in `etc/apps/user-prefs/local/user-prefs.conf`.

## Adding a display

`<viz type="my_app.goals">` names the file `extensions/goals.html` of the app `my_app`. **A display is that single file**: no build step, no library to install.

`my_app/appserver/static/extensions/goals.html`:

```html
<style>
  button { display: grid; grid-template-columns: 140px 1fr 150px; gap: 10px; align-items: center; width: 100%; padding: 5px 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .track { height: 12px; background: var(--grid); }
  .bar { height: 100%; background: var(--series-1); }
</style>
<div id="out"></div>
<script>
  // urbex calls this function again at each new result, setting or theme.
  urbex.render(({ fields, rows, options, locale }) => {
    const [name, value] = fields;
    const goal = Number(options.goal) || 100;
    const out = document.querySelector('#out');
    if (!rows.length) return out.replaceChildren('No results');

    out.replaceChildren(...rows.map((row) => {
      const n = Number(row[value]);
      const line = document.createElement('button');
      const label = document.createElement('span');
      label.textContent = row[name];
      const track = document.createElement('span');
      track.className = 'track';
      const bar = document.createElement('div');
      bar.className = 'bar';
      bar.style.width = `${Math.min(100, (100 * n) / goal)}%`;
      track.append(bar);
      const text = document.createElement('span');
      text.textContent = n.toLocaleString(locale) + (n >= goal ? ' ✓ reached' : '');
      line.append(label, track, text);
      line.onclick = () => urbex.click(row, name);
      return line;
    }));
  });
</script>
```

What this example does:

| | |
|---|---|
| `fields`, `rows` | the result of the search. Values are **text**: hence `Number(…)` |
| `options.goal` | the dashboard's `my_app.goals.goal` setting. Changing the goal redraws at once |
| `urbex.click(row, name)` | runs the dashboard's `<drilldown>`: the second panel opens |
| `textContent` | never `innerHTML`: data comes from logs, so from anyone |
| `var(--series-1)` | a theme colour, readable in light and dark |

The same display serves in a [Suite](suites.md):

```
--- extension name=my_app.goals title="Actions" options="goal=50"
index=_audit | stats count by action
```

The display runs in an isolated frame: it reaches neither the session, nor the network, nor the rest of the page. Everything it receives and can do is in the [extensions reference](extensions.md).

### Working on it

On a trial server, put the `my_app` folder in `etc/apps/`. A changed dashboard or display shows when the page is reloaded. A JavaScript error is written above the display.

To try it without waiting for real data, write them in the search:

```
| makeresults format=csv data="action,count
login,80
search,35"
| table action count
```

Remember to check: no results, a very long name, dark mode, a phone screen, and keyboard only use.

## Packaging and installing it

From the folder that **contains** `my_app`, under Linux, macOS or Windows:

```
tar -czf my_app.tgz my_app
```

A `.zip` of the folder fits too. The archive must contain a single folder, the app's; without symbolic links, and at most 128 MB.

**On urbex**: Administration > Apps > Install an app, or drop the file there. Nothing is installed yet: the screen first shows what the archive contains, and warns if it brings programs, JavaScript or rights. The `install_apps` capability is needed, which the `admin` role has.

Through the API:

```
curl -H "Authorization: Splunk $KEY" -H "Content-Type: application/octet-stream" \
  --data-binary @my_app.tgz "https://server:8089/services/apps/upload?preview=1&output_mode=json"
```

Without `preview=1`, the app is installed. With `update=1`, it replaces the one in place.

**On Splunk**: the same archive is installed through Splunk Web, in app management. `<viz type="my_app.…">` displays and Suites show in URBEX connected to that Splunk; Splunk Web itself cannot draw them.

## What it can contain

| File | Brings | Taken into account by urbex |
|---|---|---|
| `default/data/ui/views/*.xml` | dashboards and Suites | at once |
| `default/data/ui/nav/default.xml` | the tab and the menu | at once |
| `appserver/static/extensions/*.html` | displays | at once |
| `appserver/static/` | images, CSS (`dashboard.css` applies to all the app's dashboards) | at once |
| `default/savedsearches.conf` | saved searches and alerts | at once |
| `default/macros.conf`, `eventtypes.conf`, `tags.conf` | macros, event types, tags | at once |
| `lookups/*.csv` | lookup tables: `lookup countries.csv code` | at once |
| `default/props.conf`, `transforms.conf` | field extraction (`EXTRACT-`, `EVAL-`, `REPORT-`…) | at once |
| the same | line breaking and dates of events (`TIME_FORMAT`, `LINE_BREAKER`…) | at restart |
| `default/inputs.conf`, `bin/` | monitored files, ports, scripts to run | at once |
| `default/indexes.conf` | indexes | at restart |
| `default/authorize.conf` | roles | at once |

"At once" applies to an app installed or updated through the screen or the API. For a `.conf` changed by hand in `etc/apps`, disable then enable the app again, or restart.

urbex keeps without using it what it does not know, for example search commands in Python (`commands.conf`). The install screen lists them.

Two things to avoid if the app is meant for others:

- **secrets**: an archive gets copied. Put no password or token in it;
- **dashboard JavaScript** (`dashboard.js`, `script="…"`) when an extension is enough. It has all the rights of the signed-in person; it therefore stays blocked until an administrator allows it. An extension, isolated, asks nothing.

## Releasing a new version

Raise `version` in `app.conf`, make the archive again and install it over. The screen shows the version replaced.

- The archive replaces everything, **except** what was set on the server: the `local/` folder, `metadata/local.meta`, and the tables of `lookups/` the archive does not have.
- A setting of `local/` wins over that of `default/`. A dashboard changed on screen therefore keeps its local version, even if the archive brings a new one.
- Ship in `default/`, never in `local/`: at update, the archive's is ignored.

If the configuration would prevent the server from restarting, the installation is refused and the old version stays in place.

Disabling an app keeps its files but shows nothing of it and stops its inputs. Deleting it erases its folder, including the dashboards saved in it.

## Having an AI write the app

An AI working in this repository reads [AGENTS.md](../AGENTS.md) on its own: just describe the tool you want. Otherwise, give it this guide and [the extensions reference](extensions.md), then:

> Write an urbex app named `my_app`, following these two guides.
> Display wanted: *a calendar where each day is coloured by the number of errors; clicking a day shows its errors in a second panel*.
> My data: *index=web, fields status, uri, host; example: …*
> Give each file with its path.

Giving a few real result rows avoids most mistakes. Before installing, read what the AI wrote in `bin/`, `inputs.conf` and `authorize.conf`: the rest is isolated or harmless for the server.

## When something does not work

| What you see | Likely cause |
|---|---|
| *The archive must hold a single folder* | the archive was made from inside `my_app`; make it again from the parent folder |
| *The archive holds a link or a special file* | replace the symbolic link with a copy of the file |
| *The configuration of this app cannot be loaded* | a `.conf` is wrong; the rest of the message says which |
| *already exists* through the API | add `update=1` |
| The tab does not appear | `nav/default.xml` badly formed, or none of the pages it names exists |
| The display is not found | `type` must be `<app folder>.<file name without .html>` |
| It is empty | check the search alone; a value is a text, a missing column is absent from `row` |
| An external image or script is blocked | copy it into the app and refer to it by a relative address |
| Clicking does nothing | the dashboard lacks a `<drilldown>`, or the Suite a `link` |
| Extracted fields are missing | the app is disabled, or `props.conf` names another `sourcetype` |

A complete app to copy: [examples/urbex_examples](../examples/urbex_examples).

A larger app, with its database inputs and an extension that draws execution plans: [examples/urbex_sqlserver](../examples/urbex_sqlserver).
