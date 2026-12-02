import { blink, breathing, sigh, yawn } from "@openpet/behaviors"
import type { Creature } from "@openpet/core"

export const creature: Creature = {
  behaviors: [breathing(), blink(), sigh(), yawn()],
}
