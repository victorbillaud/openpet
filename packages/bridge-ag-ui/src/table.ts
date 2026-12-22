/** @experimental */
export type Phase = "idle" | "running" | "waiting"

const duringRun = <Action extends string>(running: Action) =>
  ({ idle: "ignore", running, waiting: "ignore" }) as const

/** @experimental */
export const transitions = {
  RUN_STARTED: { idle: "start", running: "ignore", waiting: "resume" },
  RUN_FINISHED: duringRun("end"),
  interrupt: duringRun("pause"),
  RUN_ERROR: { idle: "ignore", running: "fail", waiting: "fail" },
  SUBAGENT_STARTED: duringRun("turn.started"),
  SUBAGENT_FINISHED: duringRun("turn.ended"),
  SUBAGENT_ERROR: duringRun("turn.failed"),
  TOOL_CALL_START: duringRun("tool"),
  TOOL_CALL_RESULT: duringRun("result"),
  MESSAGES_SNAPSHOT: duringRun("messages"),
  TEXT_MESSAGE_START: duringRun("startText"),
  TEXT_MESSAGE_CONTENT: duringRun("pushText"),
  TEXT_MESSAGE_END: duringRun("endText"),
  other: { idle: "ignore", running: "ignore", waiting: "ignore" },
} as const
