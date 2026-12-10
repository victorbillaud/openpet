import type { Fixture } from "../../../tests/replay/inputs.ts"

/**
 * The listening page's scenarios: demo-only, for tuning the voice by ear, and
 * not the standard scenarios, which slice 9 settles. Each starts a session,
 * so its first text always speaks. The times have no source: they space the
 * events and texts so each scenario reads as its name.
 */
export const scenarios: Readonly<Record<string, Fixture>> = {
  calm: {
    seconds: 24,
    events: [
      [0, "session.start"],
      [8000, "tool.started", "t1"],
      [8600, "tool.succeeded", "t1"],
    ],
    text: [
      [1000, "Morning. <feel calm slightly/>I read yesterday's notes."],
      [10000, "The tests still pass."],
      [17000, "Nothing else to do for now."],
    ],
  },
  working: {
    seconds: 30,
    events: [
      [0, "session.start"],
      [500, "turn.started", "turn1"],
      [3000, "tool.started", "t1"],
      [3800, "tool.succeeded", "t1"],
      [7000, "tool.started", "t2"],
      [8200, "tool.succeeded", "t2"],
      [11500, "tool.started", "t3"],
      [12100, "tool.succeeded", "t3"],
      [16000, "tool.started", "t4"],
      [17500, "tool.succeeded", "t4"],
      [21000, "tool.started", "t5"],
      [21600, "tool.succeeded", "t5"],
      [24500, "tool.started", "t6"],
      [25300, "tool.succeeded", "t6"],
      [28000, "turn.ended", "turn1"],
    ],
    text: [
      [1000, "Let me look at the parser. <feel curious clearly/>"],
      [4500, "Reading the tests first."],
      [9000, "Found where the stream ends."],
      [13000, "Writing the fix now."],
      [18500, "Running the whole suite."],
      [26000, "Done. Every test passes."],
    ],
  },
  "failure streak": {
    seconds: 30,
    events: [
      [0, "session.start"],
      [500, "turn.started", "turn1"],
      [2000, "tool.started", "t1"],
      [3000, "tool.failed", "t1"],
      [6000, "tool.started", "t2"],
      [7000, "tool.failed", "t2"],
      [10000, "tool.started", "t3"],
      [11000, "tool.failed", "t3"],
      [14000, "tool.started", "t4"],
      [15000, "tool.failed", "t4"],
      [18000, "tool.started", "t5"],
      [19000, "tool.failed", "t5"],
      [22000, "tool.started", "t6"],
      [23000, "tool.failed", "t6"],
      [27000, "turn.ended", "turn1"],
    ],
    text: [
      [1000, "Running the build."],
      [3500, "That failed. Trying again."],
      [7500, "Failed again, same error."],
      [11500, "Still failing. <feel concerned slightly/>"],
      [15500, "Another failure."],
      [19500, "It keeps failing on the same line."],
      [23500, "I need another approach."],
    ],
  },
  recovery: {
    seconds: 30,
    events: [
      [0, "session.start"],
      [500, "turn.started", "turn1"],
      [2000, "tool.started", "t1"],
      [3000, "tool.failed", "t1"],
      [5500, "tool.started", "t2"],
      [6500, "tool.failed", "t2"],
      [9000, "tool.started", "t3"],
      [10000, "tool.failed", "t3"],
      [13000, "tool.started", "t4"],
      [14500, "tool.succeeded", "t4"],
      [18000, "tool.started", "t5"],
      [18600, "tool.succeeded", "t5"],
      [22000, "tool.started", "t6"],
      [22700, "tool.succeeded", "t6"],
      [26000, "turn.ended", "turn1"],
    ],
    text: [
      [1000, "Running the tests."],
      [3500, "A test failed."],
      [7000, "It failed again."],
      [10500, "Trying a different fix."],
      [15000, "That worked. <feel pleased clearly/>"],
      [19000, "The rest pass too."],
      [23500, "All green."],
    ],
  },
}
