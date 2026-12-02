import { blink, breathing } from "@openpet/behaviors"
import type { Creature } from "@openpet/core"

export const creature: Creature = { behaviors: [breathing(), blink()] }
