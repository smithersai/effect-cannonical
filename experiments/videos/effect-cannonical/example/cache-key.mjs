// Tutorial example. Copy into a checkout of smithersai/effect-cannonical and
// run `node cache-key.mjs`: the package name resolves to the checkout itself.
import { Canonical } from "@smthrs/canonical"
import { Schema } from "effect"
import { createHash } from "node:crypto"

const toCanonical = Schema.decodeUnknownSync(Canonical)
const sha = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12)

const laptop = { task: "resize", width: 640, scale: 1.0 }
const server = { scale: 1, width: 6.4e2, task: "resize" }

console.log("plain laptop    ", sha(JSON.stringify(laptop)))
console.log("plain server    ", sha(JSON.stringify(server)))
console.log("canonical laptop", sha(toCanonical(laptop)))
console.log("canonical server", sha(toCanonical(server)))
console.log("document        ", toCanonical(server))
console.log("decoded back    ", Schema.encodeSync(Canonical)(toCanonical(server)))

const broken = { task: "resize", width: 0 / 0 }
console.log("plain broken    ", JSON.stringify(broken))
try {
  toCanonical(broken)
} catch (error) {
  console.log("canonical broken", error.message)
}
