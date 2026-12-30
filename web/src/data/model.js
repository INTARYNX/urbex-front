// Datasets: the JSON description of Splunk's data models, read and modified in place.
// What the page cannot set (transactions, lookups…) is kept as it is.
import { slug } from '../simplexml/edit.js';
import { splitPipe } from '../requete.js';

export const BASE_FIELDS = ['_time', 'host', 'source', 'sourcetype'];
const KINDS = { BaseEvent: 'events', BaseSearch: 'search', BaseTransaction: 'transaction' };
/** What Splunk computes at each reading. */
const DERIVED = ['lineage', 'objectSearchNoFields', 'objectSearch', 'autoextractSearch', 'previewSearch', 'objectAccelerationSearch', 'indexScopeWarning', 'tsidxNamespace'];

const truthy = (v) => v === true || v === 'true';
const sorted = (x) => JSON.stringify(x, Object.keys(x).sort());
const same = (a, b) => sorted(a) === sorted(b) && JSON.stringify(a.outputFields) === JSON.stringify(b.outputFields);
/** A base field nobody has changed. */
const untouched = (f) => ![f.hidden, f.required, f.editable].some(truthy) && (f.displayName ?? f.fieldName) === f.fieldName;
const isCount = (c) => c.outputFields?.length > 0 && c.outputFields.every((f) => f.type === 'childCount');

/** Splunk returns each object with what it inherits: only keep what is its own. */
export function own(description) {
  const { objectSummary, objectNameList, ...model } = structuredClone(description);
  const all = description.objects ?? [];
  model.objects = (model.objects ?? []).map((o) => {
    const line = o.lineage ?? lineage(all, o);
    for (const key of ['fields', 'calculations', 'constraints']) {
      o[key] = (o[key] ?? []).filter((x) => {
        if (key === 'calculations' && isCount(x)) return false;
        if (!x.owner || x.owner === line) return true;
        // An inherited field, redeclared to show or hide it, stays. Splunk always starts from the set that defines it.
        if (x.owner === 'BaseEvent') return !untouched(x);
        const from = all.find((p) => (p.lineage ?? lineage(all, p)) === x.owner);
        return !!from && !(from[key] ?? []).some((p) => p.owner === x.owner && same(p, x));
      });
    }
    for (const key of DERIVED) delete o[key];
    return o;
  });
  return model;
}

function lineage(objects, o) {
  const parent = objects.find((p) => p.objectName === o.parentName);
  return parent ? `${lineage(objects, parent)}.${o.objectName}` : o.objectName;
}

const chain = (model, o) => {
  const parent = model.objects.find((p) => p.objectName === o.parentName);
  return parent ? [...chain(model, parent), o] : [o];
};

/** A set and everything needed to show it. */
export function dataset(model, name) {
  const o = model.objects.find((x) => x.objectName === name);
  if (!o) return null;
  const line = chain(model, o);
  const kind = KINDS[line[0].parentName] ?? 'other';
  const fields = new Map();
  if (kind === 'events') for (const f of BASE_FIELDS) fields.set(f, { name: f, title: f, type: f === '_time' ? 'timestamp' : 'string', path: f, base: true });
  for (const a of line) {
    const path = lineage(model.objects, a);
    const put = (f, calc) => {
      const owner = f.owner && path.startsWith(`${f.owner}.`) ? f.owner : path;
      if (BASE_FIELDS.includes(f.fieldName)) return void Object.assign(fields.get(f.fieldName) ?? {}, { hidden: truthy(f.hidden) });
      fields.set(f.fieldName, { name: f.fieldName, title: f.displayName || f.fieldName, type: f.type ?? 'string', hidden: truthy(f.hidden), required: truthy(f.required), path: `${owner}.${f.fieldName}`, own: a === o && owner === path, calc });
    };
    // Splunk puts the number of events of the set among the fields: it is not one.
    for (const f of a.fields ?? []) if (f.type !== 'objectCount') put(f);
    for (const c of (a.calculations ?? []).filter((c) => !isCount(c))) for (const f of c.outputFields ?? []) put(f, c);
  }
  return {
    name, title: o.displayName || name, kind, root: line[0].objectName, path: lineage(model.objects, o),
    parent: line.length > 1 ? o.parentName : '',
    condition: (o.constraints ?? []).map((c) => c.search).filter(Boolean).join(' '),
    search: o.baseSearch ?? '',
    fields: [...fields.values()],
  };
}

/** The sets, each followed by its subsets. */
export function tree(model) {
  const below = (parent, depth) => model.objects.filter((o) => o.parentName === parent).flatMap((o) => [{ name: o.objectName, title: o.displayName || o.objectName, depth, path: lineage(model.objects, o) }, ...below(o.objectName, depth + 1)]);
  const names = new Set(model.objects.map((o) => o.objectName));
  return [...new Set(model.objects.map((o) => o.parentName).filter((p) => !names.has(p)))].flatMap((p) => below(p, 0));
}

// ---------------------------------------------------------------- writing

const field = (name, { title, type = 'string', ...more } = {}) => ({ fieldName: name, displayName: title || name, type, required: false, multivalue: false, hidden: false, editable: true, comment: '', fieldSearch: '', ...more });
const object = (name, title, parentName, more) => ({ objectName: name, displayName: title, parentName, comment: '', fields: [], calculations: [], constraints: [], ...more });
const calculation = (calculationType, values, names, types = {}) => ({ calculationID: crypto.randomUUID(), calculationType, comment: '', editable: true, ...values, outputFields: names.map((n) => field(n, { type: types[n] })) });

/** Free name derived from a title. */
export function freeName(title, taken) {
  const name = slug(title);
  for (let i = 1; ; i++) if (!taken.includes(i === 1 ? name : `${name}_${i}`)) return i === 1 ? name : `${name}_${i}`;
}

function split(text) {
  const parts = [''];
  let [quoted, depth] = [false, 0];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') { parts[parts.length - 1] += c + (text[++i] ?? ''); continue; }
    if (c === '"') quoted = !quoted;
    else if (!quoted) depth += '([{'.includes(c) ? 1 : ')]}'.includes(c) ? -1 : 0;
    if (c === ',' && !quoted && !depth) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts;
}

const names = (regex) => [...regex.matchAll(/\(\?P?<([A-Za-z_]\w*)>/g)].map((m) => m[1]);

/** A simple `eval` or `rex` becomes calculations; `null` otherwise. */
function calculations(command) {
  const [, verb, rest] = command.match(/^\|\s*(\w+)\s+([\s\S]*)$/) ?? [];
  if (verb === 'eval') {
    const all = split(rest).map((p) => p.match(/^\s*"?([A-Za-z_][\w.]*)"?\s*=(?!=)\s*([\s\S]+?)\s*$/));
    return all.every(Boolean) ? all.map(([, name, expression]) => calculation('Eval', { expression }, [name])) : null;
  }
  if (verb === 'rex') {
    const [, input = '_raw', regex] = rest.match(/^(?:field=([\w.]+)\s+)?"((?:[^"\\]|\\[\s\S])*)"\s*$/) ?? [];
    const found = names(regex ?? '');
    return found.length ? [calculation('Rex', { inputField: input, expression: regex.replaceAll('\\"', '"') }, found)] : null;
  }
  return null;
}

/** Constraint and calculations of an event search, or the whole search if it does something else. */
export function fromSearch(query) {
  let [base, rest] = splitPipe(query.trim());
  const calcs = [];
  while (base && rest) {
    const [command, next] = splitPipe(rest.slice(1));
    const found = calculations(`| ${command}`);
    if (!found) return { search: query.trim() };
    calcs.push(...found);
    rest = next;
  }
  return base ? { condition: base.replace(/^search\s+/i, ''), calcs } : { search: query.trim() };
}

/** Fields Splunk adds everywhere and nobody chose. */
const NOISE = /^(_|date_|timestartpos$|timeendpos$|punct$|linecount$|splunk_server|index$|eventtype$|tag$|tag::|unix_)/;
export const usual = (name) => !NOISE.test(name) && !BASE_FIELDS.includes(name);
/** Fields of a search: `[{ name, type }]`, from Splunk's summary. */
export const usualFields = (summary) => Object.entries(summary).filter(([name]) => usual(name)).map(([name, f]) => ({ name, type: Number(f.numeric_count) > 0 && Number(f.numeric_count) === Number(f.count) ? 'number' : 'string' }));

/** A brand new model, of a single set. */
export function newModel(name, title, query, fields) {
  const { search, condition, calcs = [] } = fromSearch(query);
  const known = Object.fromEntries(fields.map((f) => [f.name, f.type]));
  for (const f of calcs.flatMap((c) => c.outputFields)) f.type = known[f.fieldName] ?? 'string';
  const made = new Set(calcs.flatMap((c) => c.outputFields.map((f) => f.fieldName)));
  const root = object(name, title, search ? 'BaseSearch' : 'BaseEvent', {
    ...(search ? { baseSearch: search } : { constraints: [{ search: condition }] }),
    fields: fields.filter((f) => !made.has(f.name)).map((f) => field(f.name, f)), calculations: calcs,
  });
  return { modelName: name, displayName: title, description: '', objects: [root] };
}

const at = (model, name) => model.objects.find((o) => o.objectName === name);

// Each one changes the model received.
export const addField = (model, name, f, type) => void at(model, name).fields.push(field(f, { type }));
export const addEval = (model, name, f, type, expression) => void at(model, name).calculations.push(calculation('Eval', { expression }, [f], { [f]: type }));
export function addRegex(model, name, inputField, expression) {
  const found = names(expression);
  at(model, name).calculations.push(calculation('Rex', { inputField, expression }, found));
}
export const groups = names;

const all = (o) => [...(o.fields ?? []), ...(o.calculations ?? []).flatMap((c) => c.outputFields ?? [])];
export const editField = (model, name, f, values) => void Object.assign(all(at(model, name)).find((x) => x.fieldName === f), values);
export const setExpression = (model, name, f, expression) => void (at(model, name).calculations.find((c) => c.outputFields.some((x) => x.fieldName === f)).expression = expression);

/** Removes a field; a calculation goes with its last field. */
export function removeField(model, name, f) {
  const o = at(model, name);
  const keep = (x) => x.fieldName !== f;
  o.fields = o.fields.filter(keep);
  for (const c of o.calculations) c.outputFields = c.outputFields.filter(keep);
  o.calculations = o.calculations.filter((c) => c.outputFields.length);
}

export function addSubset(model, parent, title, condition) {
  const name = freeName(title, model.objects.map((o) => o.objectName));
  model.objects.push(object(name, title, parent, { constraints: [{ search: condition }] }));
  return name;
}

export function editDataset(model, name, { title, condition, search }) {
  const o = at(model, name);
  o.displayName = title;
  if (search !== undefined) o.baseSearch = search;
  // Several conditions become a single one.
  else if (condition !== undefined) o.constraints = condition ? [{ search: condition }] : [];
}

/** Removes a set and its subsets. */
export function removeDataset(model, name) {
  const gone = new Set([name]);
  for (let n = 0; n !== gone.size;) {
    n = gone.size;
    for (const o of model.objects) if (gone.has(o.parentName)) gone.add(o.objectName);
  }
  model.objects = model.objects.filter((o) => !gone.has(o.objectName));
}
