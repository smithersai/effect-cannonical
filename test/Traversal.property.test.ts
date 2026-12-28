import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import * as fc from "fast-check"
import { expect, it } from "vitest"
import { Canonical } from "../src/index.ts"

type Node =
  | { readonly kind: "leaf"; readonly value: unknown; readonly text: string }
  | { readonly kind: "fault"; readonly value: unknown; readonly message: string }
  | { readonly kind: "absent"; readonly value: unknown }
  | { readonly kind: "function" }
  | { readonly kind: "stop" }
  | { readonly kind: "hook"; readonly result: Node }
  // An undefined item is a hole, unlike an "absent" node holding undefined.
  | { readonly kind: "list"; readonly items: ReadonlyArray<Node | undefined> }
  | { readonly kind: "record"; readonly members: ReadonlyArray<readonly [string, Node]> }

const config = { numRuns: Number(process.env.FC_NUM_RUNS ?? 300), seed: Number(process.env.FC_SEED ?? 73_024) }
// Handwritten UTF-16 code-unit order, so the model never sorts strings itself.
const names = ["", "10", "2", "A", "__proto__", "a", "\u00e9", "\u{1f600}", "\ue000"]

/** Builds a live input whose getters and hooks log each visit. "()" in a path marks a hook result. */
const materialize = (node: Node, path: string, trace: Array<string>): unknown => {
  const accessor = (child: Node, childPath: string): PropertyDescriptor => {
    const value = materialize(child, childPath, trace)
    return {
      enumerable: true,
      get() {
        trace.push(`get ${childPath}`)
        return value
      }
    }
  }
  switch (node.kind) {
    case "function":
      return () => 0
    case "stop":
    case "hook": {
      const result = node.kind === "hook" ? materialize(node.result, `${path}()`, trace) : undefined
      return {
        toJSON(key: string) {
          trace.push(`call ${path} ${key}`)
          if (node.kind === "stop") throw new Error(`stop <${path}>`)
          return result
        }
      }
    }
    case "list": {
      const list = new Array<unknown>(node.items.length)
      node.items.forEach((item, index) => {
        if (item !== undefined) Object.defineProperty(list, index, accessor(item, `${path}/${index}`))
      })
      return list
    }
    case "record": {
      const record = {}
      for (const [name, member] of node.members) {
        Object.defineProperty(record, name, accessor(member, `${path}/${name}`))
      }
      return record
    }
    default:
      return node.value
  }
}

/** Predicts the visits and text from the description alone, throwing the first expected refusal. */
const model = (node: Node, key: string, path: string, trace: Array<string>): string | undefined => {
  switch (node.kind) {
    case "leaf":
      return node.text
    case "fault":
      throw new Error(node.message)
    case "absent":
    case "function":
      return undefined
    case "stop":
      trace.push(`call ${path} ${key}`)
      throw new Error(`stop <${path}>`)
    case "hook":
      trace.push(`call ${path} ${key}`)
      return model(node.result, key, `${path}()`, trace)
    case "list": {
      const items: Array<string> = []
      node.items.forEach((item, index) => {
        if (item === undefined) throw new Error("Sparse array is not valid JSON")
        trace.push(`get ${path}/${index}`)
        if (item.kind !== "function") items.push(model(item, String(index), `${path}/${index}`, trace) ?? "null")
      })
      return `[${items.join(",")}]`
    }
    case "record": {
      const members: Array<string> = []
      for (const [name, member] of [...node.members].sort((a, b) => names.indexOf(a[0]) - names.indexOf(b[0]))) {
        trace.push(`get ${path}/${name}`)
        if (member.kind === "function") throw new Error("A function is not a JSON member")
        const text = model(member, name, `${path}/${name}`, trace)
        if (text !== undefined) members.push(`${JSON.stringify(name)}:${text}`)
      }
      return `{${members.join(",")}}`
    }
  }
}

const observe = (node: Node) => {
  const trace: Array<string> = []
  const input = materialize(node, "", trace)
  const result = Effect.runSync(Effect.result(Schema.decodeUnknownEffect(Canonical)(input)))
  return { result, trace: [...trace] }
}

const leaves = fc.constantFrom<Node>(
  { kind: "leaf", value: -0, text: "0" },
  { kind: "leaf", value: 1e21, text: "1e+21" },
  { kind: "leaf", value: null, text: "null" },
  { kind: "leaf", value: false, text: "false" },
  { kind: "leaf", value: "\n", text: "\"\\n\"" },
  { kind: "absent", value: undefined },
  { kind: "absent", value: Symbol("absent") }
)
const refusals = fc.constantFrom<Node>(
  { kind: "stop" },
  { kind: "function" },
  { kind: "fault", value: Number.NaN, message: "NaN is not allowed" },
  { kind: "fault", value: -Infinity, message: "Infinity is not allowed" },
  { kind: "fault", value: "\ud800", message: "Lone surrogate is not allowed" }
)
const { node: nodes } = fc.letrec<{ node: Node }>((tie) => {
  const item = fc.oneof({ arbitrary: tie("node"), weight: 15 }, { arbitrary: fc.constant(undefined), weight: 1 })
  const member = fc.tuple(fc.constantFrom(...names), tie("node"))
  return {
    node: fc.oneof(
      { maxDepth: 4, depthSize: "medium" },
      { arbitrary: leaves, weight: 6 },
      { arbitrary: refusals, weight: 1 },
      { arbitrary: tie("node").map((result): Node => ({ kind: "hook", result })), weight: 3 },
      { arbitrary: fc.array(item, { maxLength: 4 }).map((items): Node => ({ kind: "list", items })), weight: 4 },
      {
        arbitrary: fc.uniqueArray(member, { maxLength: 5, selector: (entry) => entry[0] })
          .map((members): Node => ({ kind: "record", members })),
        weight: 5
      }
    )
  }
})

it("nested projections match a model of visits, hook keys, omissions and the first refusal", async () => {
  await fc.assert(
    fc.property(nodes, (node) => {
      const trace: Array<string> = []
      let text: string | undefined
      let refusal = "The value is not valid JSON"
      try {
        text = model(node, "", "", trace)
      } catch (cause) {
        refusal = (cause as Error).message
      }
      const actual = observe(node)
      expect(actual.trace).toEqual(trace)
      if (Result.isSuccess(actual.result)) {
        expect(actual.result.success).toBe(text)
      } else {
        expect(text).toBeUndefined()
        expect(actual.result.failure.message).toContain(refusal)
      }
    }),
    config
  )
})

it("every subset of failing hooks reports the canonically first one and runs no later hook", () => {
  const slots = [["/", ""], ["/10/A", "A"], ["/10/a", "a"], ["/2/0", "0"], ["/2/1()", "1"], ["/a()/0", "0"]] as const
  const calls = slots.map(([path, key]) => `call ${path} ${key}`)
  for (let mask = 0; mask < 1 << slots.length; mask++) {
    const slot = (index: number): Node =>
      mask & (1 << index) ? { kind: "stop" } : { kind: "hook", result: { kind: "leaf", value: 1, text: "1" } }
    const { result, trace } = observe({
      kind: "record",
      members: [
        ["a", { kind: "hook", result: { kind: "list", items: [slot(5)] } }],
        ["2", { kind: "list", items: [slot(3), { kind: "hook", result: slot(4) }] }],
        ["10", { kind: "record", members: [["a", slot(2)], ["A", slot(1)]] }],
        ["", slot(0)]
      ]
    })
    const first = slots.findIndex((_, index) => (mask & (1 << index)) !== 0)
    const visited = trace.filter((event) => calls.includes(event))
    expect(visited, `mask ${mask}`).toEqual(first === -1 ? calls : calls.slice(0, first + 1))
    if (Result.isSuccess(result)) {
      expect(mask).toBe(0)
      expect(result.success).toBe("{\"\":1,\"10\":{\"A\":1,\"a\":1},\"2\":[1,1],\"a\":[1]}")
    } else {
      expect(result.failure.message, `mask ${mask}`).toContain(`stop <${slots[first]?.[0]}>`)
    }
  }
})
