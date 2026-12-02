# @openpet/agent-kit

Connects an agent to an openpet creature through the lifecycle port and intents.

**Layer:** Agent kit. See [contributing/architecture.md](../../contributing/architecture.md).

The lifecycle port takes the six events any agent stack reports, with a plain text stream as the baseline. The kit generates the contract prompt from a manifest, parses the intents the mind writes inline, strips them from the text and anchors each one to its place in it. Snapshots answer questions about the creature.

**Never:** Setting channels or bypassing the engine. It imports types only from core.

Nothing is implemented yet.
