// Tiny hand-written schema kit (no zod). Each node can validate+sanitise a value,
// emit an example (used by the deterministic mock provider) and emit a JSON Schema
// (passed to providers that support structured output).
//
// Validation policy: lenient on size (strings and arrays are clamped, unknown keys
// dropped), strict on shape (wrong types, missing required fields, bad enum values,
// arrays shorter than their minimum fail).

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export type ExampleCtx = { title: string; key: string; seed: number };

export interface Node<T = unknown> {
  validate(value: unknown, path: string): Result<T>;
  example(ctx: ExampleCtx): T;
  jsonSchema(): Record<string, unknown>;
}

const ok = <T,>(value: T): Result<T> => ({ ok: true, value });
const fail = (path: string, msg: string): Result<never> => ({ ok: false, error: `${path || '$'}: ${msg}` });

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const WORDS = ['amber','birch','cobalt','delta','ember','fjord','garnet','harbor','indigo','juniper','kelp','lumen','maple','nectar','onyx','prism'];

export function str(max: number, opts: { min?: number } = {}): Node<string> {
  const min = opts.min ?? 0;
  return {
    validate(v, path) {
      let s: string;
      if (typeof v === 'string') s = v;
      else if (typeof v === 'number' && Number.isFinite(v)) s = String(v);
      else return fail(path, 'expected string');
      s = s.replace(/\s+/g, ' ').trim();
      if (s.length > max) s = s.slice(0, Math.max(0, max - 1)).trimEnd() + '\u2026';
      if (s.length < min) return fail(path, `string shorter than ${min}`);
      return ok(s);
    },
    example({ title, key, seed }) {
      const label = key.replace(/_/g, ' ');
      const h = hash(`${key}:${seed}`);
      const w = (n: number) => WORDS[(h >>> n) % WORDS.length];
      const s = max <= 100 ? `${w(0)} ${w(4)} ${w(8)} ${label}` : `Mock ${label} about "${title}" (${w(0)} ${w(4)})`;
      return s.length > max ? s.slice(0, max) : s;
    },
    jsonSchema: () => ({ type: 'string', maxLength: max }),
  };
}

export function oneOf<T extends string>(values: readonly T[]): Node<T> {
  return {
    validate(v, path) {
      if (typeof v !== 'string') return fail(path, 'expected string enum');
      const norm = v.trim().toLowerCase();
      const hit = values.find((x) => x.toLowerCase() === norm);
      return hit ? ok(hit) : fail(path, `must be one of ${values.join('|')}`);
    },
    example: ({ key, seed }) => values[hash(key + seed) % values.length],
    jsonSchema: () => ({ type: 'string', enum: [...values] }),
  };
}

export function num(min: number, max: number): Node<number> {
  return {
    validate(v, path) {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      if (typeof n !== 'number' || !Number.isFinite(n)) return fail(path, 'expected number');
      return ok(Math.min(max, Math.max(min, n)));
    },
    example: ({ key, seed }) => min + (hash(key + seed) % (Math.max(1, Math.min(max, min + 4) - min + 1))),
    jsonSchema: () => ({ type: 'number', minimum: min, maximum: max }),
  };
}

export function bool(): Node<boolean> {
  return {
    validate: (v, path) => (typeof v === 'boolean' ? ok(v) : fail(path, 'expected boolean')),
    example: ({ key, seed }) => hash(key + seed) % 2 === 0,
    jsonSchema: () => ({ type: 'boolean' }),
  };
}

export function nullable<T>(inner: Node<T>): Node<T | null> {
  return {
    validate: (v, path) => (v === null || v === undefined ? ok(null) : inner.validate(v, path)),
    example: (c) => inner.example(c),
    jsonSchema: () => ({ anyOf: [inner.jsonSchema(), { type: 'null' }] }),
  };
}

export function arr<T>(item: Node<T>, min: number, max: number): Node<T[]> {
  return {
    validate(v, path) {
      if (v === null || v === undefined) {
        return min === 0 ? ok([]) : fail(path, 'expected array');
      }
      if (!Array.isArray(v)) return fail(path, 'expected array');
      const out: T[] = [];
      for (let i = 0; i < Math.min(v.length, max); i++) {
        const r = item.validate(v[i], `${path}[${i}]`);
        if (!r.ok) return r;
        out.push(r.value);
      }
      if (out.length < min) return fail(path, `expected at least ${min} items`);
      return ok(out);
    },
    example(ctx) {
      const n = Math.max(min, Math.min(max, min === 0 ? 1 : min));
      return Array.from({ length: n }, (_, i) => item.example({ ...ctx, seed: ctx.seed + i * 7 }));
    },
    jsonSchema: () => ({ type: 'array', items: item.jsonSchema(), maxItems: max }),
  };
}

export function obj<S extends Record<string, Node<unknown>>>(
  shape: S,
  opts: { optional?: (keyof S)[] } = {}
): Node<{ [K in keyof S]: S[K] extends Node<infer T> ? T : never }> {
  const optional = new Set<string>((opts.optional ?? []) as string[]);
  type Out = { [K in keyof S]: S[K] extends Node<infer T> ? T : never };
  return {
    validate(v, path) {
      if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(path, 'expected object');
      const src = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, node] of Object.entries(shape)) {
        const val = src[k];
        if (val === undefined) {
          if (optional.has(k)) continue;
          return fail(`${path}.${k}`, 'missing');
        }
        const r = node.validate(val, path ? `${path}.${k}` : k);
        if (!r.ok) return r;
        out[k] = r.value;
      }
      return ok(out as Out);
    },
    example(ctx) {
      const out: Record<string, unknown> = {};
      for (const [k, node] of Object.entries(shape)) {
        out[k] = node.example({ ...ctx, key: k, seed: ctx.seed + hash(k) % 13 });
      }
      return out as Out;
    },
    jsonSchema: () => ({
      type: 'object',
      properties: Object.fromEntries(Object.entries(shape).map(([k, n]) => [k, n.jsonSchema()])),
      required: Object.keys(shape).filter((k) => !optional.has(k)),
    }),
  };
}

/** Extracts the first balanced top-level JSON object from model text (handles fences and prose). */
export function extractJson(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    /* fall through */
  }
  const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      /* fall through */
    }
  }
  const start = t.indexOf('{');
  if (start < 0) throw new Error('no JSON object found');
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return JSON.parse(t.slice(start, i + 1));
    }
  }
  throw new Error('unterminated JSON object');
}
