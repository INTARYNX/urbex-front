# Suites and dashboards: which one?

A Suite is a set of linked pages, written in a single text. A dashboard answers "where do we stand?". A Suite serves when the next question is "why?": **each click opens a page made for what was just chosen**.

Both use the same searches, the same accounts and the same rights, and complete each other: a classic dashboard can open a Suite. This guide is for whoever already knows Splunk dashboards (Simple XML). The whole syntax is in [suites.md](suites.md).

## An example: where do the errors come from?

**1. The first page shows the hosts.** `web-03` has the most errors: click on it.

![The hosts page: two values and a table](images/suite-hotes.png)

**2. The host's page** shows its requests and the addresses that fail. Choose `/checkout`.

![The page of web-03: a chart and the list of failing addresses](images/suite-hote.png)

**3. The address's page** says when the errors started and who suffers them.

![The page of /checkout on web-03: errors over time and affected users](images/suite-adresse.png)

The address of this last page is `#p=search/web&page=address&host=web-03&uri=/checkout`. Sent to a colleague, it opens exactly this view, with their own rights. The back button returns to the host.

Here is the complete Suite:

```
title="Web" range=-24h

=== hosts title="Hosts"

--- single title="Requests"
index=web | stats count

--- single title="Errors" levels="100,400"
index=web status>=500 | stats count

--- table title="Choose a host" link="host?name=$row.host$"
index=web | stats count as requests, count(eval(status>=500)) as errors, dc(user) as users by host | sort - errors

=== host title="Host $name$"

--- chart type=column width=2/3 title="Requests by status"
index=web host=$name$ | timechart count by status

--- list width=1/3 title="Failing addresses" link="address?host=$name$&uri=$row.uri$"
index=web host=$name$ status>=500 | stats count as errors, dc(user) as users by uri | sort - errors

=== address title="$uri$ on $host$"

--- chart type=column title="Errors"
index=web host=$host$ uri=$uri$ status>=500 | timechart count

--- table title="Users affected"
index=web host=$host$ uri=$uri$ status>=500 | stats count as errors, max(_time) as _time by user | sort - errors
```

`===` opens a page, `---` a block. The search is written below, as is. `link` says where a click leads; `$row.host$` is the value of the row clicked, `$name$` a parameter of the page.

## The same as a classic dashboard

There are two ways, and both work:

- **A single dashboard**, whose click fills a token that makes hidden panels appear:

  ```xml
  <drilldown>
    <set token="host">$row.host$</set>
    <unset token="uri"></unset>
  </drilldown>
  …
  <row depends="$host$">
    <panel depends="$uri$">…</panel>
  </row>
  ```

  At each level, you must think of the tokens to empty and the panels to hide. A token set by a click is not in the address: the view obtained cannot be shared and the back button does not undo it.

- **Three dashboards** linked together. The address can be shared again, but there are three files to create, share and keep consistent, and each link must pass the time range and the values itself.

## What a Suite brings

| | Classic dashboard | Suite |
|---|---|---|
| Drilling down | tokens and hidden panels, or one dashboard per level | one page per level, in the same text |
| Sharing what you see | a selection made by a click is lost, unless a link passes it | everything is in the address |
| Back button | returns to the previous dashboard | goes back one click |
| Time range | to pass in each link | follows from page to page |
| Value from a click | inserted as is, unless written `$token\|s$` | always quoted and escaped |
| Tabs | not provided: tokens, or JavaScript | `--- tab`; only the open tab runs its searches |
| Writing into a table | an `outputlookup` search, to hold back yourself with a token | form, then a confirmation showing the exact search |
| Editing | visual editor or XML | short text, with completion and a preview beside |

Two of these points matter more than the others:

- **Reading.** A Suite reads from top to bottom, the way you go through it. It is copied, compared and fixed like any text.
- **Security.** A trapped link cannot add a command to a search. Commands that write are refused everywhere but in a `write` block, and nothing is written when a page opens.

The editor shows the page next to its text:

![The editor: the Suite's text on the left, the preview on the right](images/suite-editeur.png)

## When to keep a classic dashboard

- It must **open in Splunk Web**. A Suite is saved in Splunk, but only displays in this front.
- It already exists and is enough: an overview, without detail to open.
- You need what Suites do not have: automatic refresh, a base search shared between panels, scatter plots, gauges, column formats, HTML panels.
- The person who changes it prefers a visual editor: a Suite's is a text.
- It must leave as a PDF or by email from Splunk.

## Going from one to the other

There is no need to choose. The simplest is to keep the overview dashboard and give it a Suite for the detail, with an ordinary drilldown:

```xml
<drilldown>
  <link>/app/search/web?page=host&amp;name=$click.value|u$&amp;earliest=$earliest$&amp;latest=$latest$</link>
</drilldown>
```

This link remains valid XML for Splunk, but the page only displays in this front.

For a first Suite: **Suites** tab, **New** button. It already holds three linked pages, to adapt to your data.
