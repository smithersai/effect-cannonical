/**
 * RFC 8785 (JSON Canonicalization Scheme) serialization.
 *
 * Inlined replacement for the `canonicalize` npm package: that library ships
 * ESM-only `exports`, so the CJS build produced for release artifacts could
 * never `require` it. The algorithm is small enough to own — member keys are
 * sorted by UTF-16 code units and numbers use ECMAScript's `JSON.stringify`
 * serialization, both exactly as RFC 8785 specifies.
 *
 * @since 0.1.0
 */

const toJsonHook = (value: object | bigint): unknown => (value as { readonly toJSON?: unknown }).toJSON

/**
 * Refuses a string containing a lone surrogate.
 *
 * A lone surrogate has no UTF-8 encoding, so a document containing one has no
 * canonical byte sequence to hash — different runtimes would substitute
 * different replacement characters and produce different digests. The check
 * runs at the point a string is serialized, which is the only place that sees
 * every string in the output: the input's own strings and keys, and the ones a
 * `toJSON` mints during serialization.
 *
 * @private
 */
const assertWellFormed = (value: string): string => {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (index + 1 >= value.length || next < 0xdc00 || next > 0xdfff) {
        throw new TypeError("Lone surrogate is not allowed")
      }
      index++
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new TypeError("Lone surrogate is not allowed")
    }
  }
  return value
}

const serialize = (value: unknown, ancestors: WeakSet<object>, key = ""): string | undefined => {
  if (typeof value === "number" && Number.isNaN(value)) {
    throw new TypeError("NaN is not allowed")
  }
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new TypeError("Infinity is not allowed")
  }
  if (typeof value === "string") {
    return JSON.stringify(assertWellFormed(value))
  }
  if (typeof value === "bigint") {
    const hook = toJsonHook(value)
    const result: unknown = typeof hook === "function" ? Reflect.apply(hook, value, [key]) : value
    // As in `JSON.stringify`, a hook must not return another bigint.
    if (typeof result === "bigint") {
      throw new TypeError("Do not know how to serialize a BigInt")
    }
    return serialize(result, ancestors, key)
  }
  if (value === null || (typeof value !== "object" && typeof value !== "function")) {
    return JSON.stringify(value)
  }
  if (ancestors.has(value)) {
    throw new TypeError("Circular reference detected")
  }
  ancestors.add(value)
  try {
    const hook = toJsonHook(value)
    if (typeof hook === "function") {
      return serialize(Reflect.apply(hook, value, [key]), ancestors, key)
    }
    if (typeof value === "function") {
      return undefined
    }
    if (Array.isArray(value)) {
      const items: Array<string> = []
      const length = value.length
      for (let index = 0; index < length; index++) {
        if (!Object.hasOwn(value, index)) {
          throw new TypeError("Sparse array is not valid JSON")
        }
        const item: unknown = value[index]
        // Function elements are omitted. Missing hook results still consume a slot.
        if (typeof item !== "function") {
          items.push(serialize(item, ancestors, String(index)) ?? "null")
        }
      }
      return `[${items.join(",")}]`
    }
    const record = value as Record<string, unknown>
    const members = Object.keys(record).sort().flatMap((key) => {
      const member = record[key]
      if (typeof member === "function") {
        throw new TypeError("A function is not a JSON member")
      }
      const encoded = serialize(member, ancestors, key)
      if (encoded === undefined) {
        return []
      }
      return [`${JSON.stringify(assertWellFormed(key))}:${encoded}`]
    })
    return `{${members.join(",")}}`
  } finally {
    ancestors.delete(value)
  }
}

/**
 * Serializes a JSON value into its RFC 8785 canonical form.
 *
 * Returns `undefined` when the top-level value has no JSON representation
 * (`undefined`, a symbol, or a function without `toJSON`), mirroring `JSON.stringify`.
 * Throws on non-finite numbers, circular references, and strings or property
 * names carrying a lone surrogate, none of which RFC 8785 can represent.
 *
 * @category constructors
 * @since 0.1.0
 * @slop
 */
export const canonicalize = (value: unknown): string | undefined => serialize(value, new WeakSet())
