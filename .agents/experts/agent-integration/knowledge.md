# Agent integration: knowledge

Part 1 is what holds for any agent stream. Part 2 is how it applies to openpet. Part 3 is the checklist a review walks.

## 1. Agent streams

### How text arrives

- Models stream tokens, and transports batch them, so text arrives in bursts of uneven size with gaps between. A gap can be the model thinking, a tool running or the network.
- A chunk boundary can fall anywhere: mid-word, mid-character for some encodings, and mid-tag for anything parsed inline.
- A stream can end three ways: normally, with an error, or cut off when the user interrupts. Consumers have to handle all three at any point.

### Inline markup in model output

- Models follow a format they've been shown in the prompt most of the time, not always. A parser has to expect malformed, unknown and unclosed tags.
- A streaming parser holds back text that might be the start of a tag until it can tell, and releases it as plain text once it can't be one. Releasing early leaks a partial tag to the screen.
- An inline marker's position is the offset in the text with markup removed, which is what the user sees and what a speech-like voice follows.
- How often a model emits a marker follows the prompt's examples and wording. Too few examples and it never emits them; too many and it emits them everywhere.

### AG-UI

AG-UI is an open, event-based protocol between agent backends and user-facing apps. Its events include run lifecycle (`RUN_STARTED`, `RUN_FINISHED`, `RUN_ERROR`), steps (`STEP_STARTED`, `STEP_FINISHED`), text messages (`TEXT_MESSAGE_START`, `TEXT_MESSAGE_CONTENT`, `TEXT_MESSAGE_END`), tool calls (`TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END`, `TOOL_CALL_RESULT`) and state (`STATE_SNAPSHOT`, `STATE_DELTA`). `TEXT_MESSAGE_CHUNK` and `TOOL_CALL_CHUNK` are shortcuts that a client expands into start, content and end events. `TOOL_CALL_END` marks the end of the call's arguments streaming, not the end of the tool's run. A tool's result comes in `TOOL_CALL_RESULT`, possibly much later. Check the current AG-UI docs before relying on any of these names.

- **Interrupts ride on `RUN_FINISHED`.** Its optional `outcome` is `{ type: "interrupt", interrupts }`: the run paused for human input. Each interrupt has an id and a reason, and may name a `toolCallId` and a `subagentRunId`. The next `RunAgentInput` on the same thread carries a `resume` entry per interrupt, `resolved` or `cancelled`, with an optional payload. The events page lists the new `RUN_FINISHED` fields under draft events. _verified_: [events](https://docs.ag-ui.com/concepts/events), [interrupts](https://docs.ag-ui.com/concepts/interrupts).
- **Subagents.** `SUBAGENT_STARTED`, `SUBAGENT_FINISHED` and `SUBAGENT_ERROR` carry a `subagentRunId`, and most other events take an optional one. An event without it belongs to the parent agent. _verified_: [events](https://docs.ag-ui.com/concepts/events).
- **The typed tool error is `ToolMessage.error`,** an optional string set when the tool's execution failed. `TOOL_CALL_RESULT` has no error field. _verified_: [messages](https://docs.ag-ui.com/concepts/messages), [events](https://docs.ag-ui.com/concepts/events).

### Evidence tags

The sections below come from published research on agent frameworks, human-computer interaction and model honesty. Each claim carries a tag:

- _verified_: official docs, a spec, source code, a paper, or a credible secondary source.
- _game data_: values read from shipped game or robot files. They show what shipped, not why.
- _measured_: computed from one user's Claude Code sessions in auto permission mode: 42 sessions, 57.1 active hours, 161 subagent runs. Aggregates only, no public source. They show a shape, not a population.
- _interpretation_: a reading across sources, resting on the sources it cites.

### What agent stacks expose

- **The same skeleton everywhere.** Frameworks converge on one shape: run or turn start and end, model call start and end, tool start, end and error, handoff or subagent, approval or interrupt, and a token stream. Coverage of each varies by stack. _verified_: [Claude Code hooks](https://code.claude.com/docs/en/hooks.md), [OpenAI Agents SDK](https://github.com/openai/openai-agents-python), [LangGraph](https://docs.langchain.com/oss/python/langgraph/event-streaming.md), [ACP](https://github.com/agentclientprotocol/agent-client-protocol), [Vercel AI SDK](https://github.com/vercel/ai), [Gemini CLI](https://github.com/google-gemini/gemini-cli).
- **Events arrive typed.** Tool name, error flag, stop reason and permission decision come with the event. A game designer tags thousands of content items by hand to get the same. _interpretation_: [Claude Code hooks](https://code.claude.com/docs/en/hooks.md).
- **MCP reports one tool server, never the model** (_interpretation_). It carries progress, logs, `isError` and requests for input. Its `readOnlyHint` and `destructiveHint` annotations are the closest thing to an authored tag on content. Agent-level signals come from the host. _verified_, with the first and last sentences _interpretation_: [MCP](https://github.com/modelcontextprotocol/modelcontextprotocol).

Where stacks differ:

- **Interruption.** Claude Code's `Stop` hook doesn't fire on a user interrupt. From v2.1.335, an `Interrupt` hook fires when an interrupt, such as an Esc, ends the main conversation's turn, with a `source` of `user`, `session` or `system` and a `reason`. Messages queued with Ctrl+Enter don't fire it. Cancelling a running tool fires no `PostToolUseFailure`: the tool result carries the interruption message instead. Elsewhere the interrupt shows as the OpenTelemetry `tool_decision` source `user_abort` or an `aborted_*` terminal reason in the Agent SDK. _verified_: [hooks](https://code.claude.com/docs/en/hooks.md), [changelog](https://code.claude.com/docs/en/changelog.md), [Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript.md).
- **Tool errors.** The OpenAI Agents SDK has no tool-error hook. Errors surface as exceptions. _verified_: [OpenAI Agents SDK](https://github.com/openai/openai-agents-python).
- **Model call start.** None of Claude Code's 34 hook events marks it (_interpretation_ from the event list: [hooks](https://code.claude.com/docs/en/hooks.md)). Codex has `PreModelRequest`, Gemini CLI `BeforeModel` and the OpenAI Agents SDK `on_llm_start` (_verified_: [Codex](https://github.com/openai/codex), [Gemini CLI](https://github.com/google-gemini/gemini-cli), [OpenAI Agents SDK](https://github.com/openai/openai-agents-python)). A Claude Code host infers "waiting on the model" from the gap after a prompt or a tool batch, or reads OpenTelemetry spans.
- **Permission.** Claude Code's `PermissionRequest` fires at once. Its `permission_prompt` notification follows after about 6 s, and `idle_prompt` about 60 s after a response, if the user hasn't typed. In the CLI, keystrokes defer both. _verified_: [hooks](https://code.claude.com/docs/en/hooks.md). A transcript records each permission decision on the tool result, as `permissionDecision` with its source, _measured_. Sessions in auto mode show only `config` sources. The `user_*` sources a person's decision gets are not yet seen in a transcript.
- **Long tools.** The Agent SDK sends a `tool_progress` heartbeat every 30 s while a tool runs. _verified_: [Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript.md).
- **Stability.** Claude Code documents its transcript format as internal and changing between versions. MCP's 2026-07-28 revision removed `ping` and the handshake and made the protocol stateless. _verified_: [Claude Code sessions](https://code.claude.com/docs/en/sessions.md), [MCP](https://github.com/modelcontextprotocol/modelcontextprotocol).

Status labels converge. All _verified_.

| Stack                                     | Labels                                                                                        | Source                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Agent SDK `session_state_changed`, opt-in | `idle`, `running`, `requires_action`                                                          | [Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript.md)            |
| Codex app-server `ThreadStatus`           | `notLoaded`, `idle`, `systemError`, `active` with `waitingOnApproval` or `waitingOnUserInput` | [Codex](https://github.com/openai/codex)                                        |
| ACP tool calls                            | `pending`, `in_progress`, `completed`, `failed`                                               | [ACP](https://github.com/agentclientprotocol/agent-client-protocol)             |
| LangGraph lifecycle                       | `started`, `running`, `completed`, `failed`, `interrupted`                                    | [LangGraph](https://docs.langchain.com/oss/python/langgraph/event-streaming.md) |

The shared set is idle, working, waiting for approval, waiting for input, failed and done. These labels describe the work, not the agent. _interpretation_.

What no framework exposes, judged by its absence from every source read (_interpretation_):

- **Confidence.** The only primitive is per-token logprobs on OpenAI's Responses API. Anthropic's stream carries none. _verified_: [openai-python](https://github.com/openai/openai-python), [Anthropic streaming](https://platform.claude.com/docs/en/build-with-claude/streaming.md).
- **Being stuck or looping.** The proxies are counters and terminal causes, such as the Agent SDK's `rapid_refill_breaker` and Cursor's `loop_count`. _verified_: [Agent SDK](https://code.claude.com/docs/en/agent-sdk/typescript.md), [Cursor hooks](https://cursor.com/docs/hooks.md).
- **Time remaining.** MCP's progress total is optional and set by the server. _verified_: [MCP](https://github.com/modelcontextprotocol/modelcontextprotocol).
- **User presence or typing.** Keystroke-gated timers are the nearest proxy. _verified_: [hooks](https://code.claude.com/docs/en/hooks.md).
- **Any emotional or social state** of the agent or the user.

### Real rates

One user's sessions, main sessions unless marked. All _measured_.

| Signal                                   | Rate                                                                                               |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Agent working                            | 14.1 of 57.1 active hours, about 25%. The rest is waiting for the user                             |
| Session                                  | Median 25.3 active minutes, 4 prompts                                                              |
| Prompt to first final reply              | Median 39 s, p90 268 s                                                                             |
| User away after the agent finishes       | Median 161 s, p90 3,604 s                                                                          |
| Tool calls                               | Median 3 per turn, p90 37; 28% of turns have none; 226 per busy hour, about 3.8 per working minute |
| Subagents                                | Median run 12.5 min, median 4.9 tool calls per active minute                                       |
| Tool errors                              | 3.3% of results; 7.4 per busy hour, 7.9 in subagents                                               |
| Error streaks                            | About 92% single. Streaks of 3 or more: 1% of streaks in main sessions, 5% in subagents            |
| Recovery                                 | First success after an error: median 5.3 s, p90 18.5 s                                             |
| Gap between agent events while working   | Median 1.6 s, p90 10.0 s. After a tool call, median 0.5 s. While the model generates, median 2.1 s |
| Long pauses                              | Over 30 s: 18.5 per busy hour. Over 2 min: 3.1 per busy hour                                       |
| Interruptions                            | 0.14 per active hour, in 7 of 42 sessions                                                          |
| Compactions                              | 0.28 per active hour, in 12 of 42 sessions                                                         |
| Short corrections ("no", "stop", "wait") | 2.2% of prompts                                                                                    |
| Tone of the agent's prose                | 0 emoji, 6 exclamation marks, 14 apology or agreement phrases in 688k characters                   |

- **A public sample fails more.** In a 200-run sample of public SWE-agent runs, 23% of failure streaks are 3 or longer, against 1–5% above. The sample has no timestamps, so no timing compares. _measured_: [SWE-agent trajectories](https://huggingface.co/datasets/nebius/SWE-agent-trajectories).
- **Turn length across users.** Claude Code's median turn is about 45 s, varying between 40 and 55 s. _verified_: [Anthropic](https://www.anthropic.com/research/measuring-agent-autonomy).
- **A pause means nothing without what came before it.** After a tool call it is the outside world; after a result it is the model. _interpretation_: one user's sessions.
- **Rarity is the information.** Tool calls come by the hundreds per busy hour and single errors about 7 or 8. Streaks, interruptions, compactions and corrections come a few times a week of use. A "rare" streak length for a strong model is common for a weaker one. _interpretation_: one user's sessions, the public sample.
- **Inspection is the commonest shell call.** 41% of shell calls were reads or inspections and 15% were runs, builds or tests. _measured_.

### Signals on the reaction, mood and character clocks

Game characters keep state on three clocks: reaction (seconds to about 2 min), mood (minutes to hours of real time, hours to days of game time) and relationship or character (days to weeks). _interpretation_ from the shipped values in the motion-and-feel knowledge.

| Clock                     | Agent signals that live there                                                                    | Evidence                                                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reaction                  | A tool error, a recovery, a long pause, a tool finishing                                         | Recovery takes a median 5.3 s; agent events come a median 1.6 s apart. _measured_                                                                                                                                |
| Mood, within one session  | Error streaks, the share of a turn that failed, pauses over 2 min, compaction, short corrections | The session is the natural unit, and it is short: median 25.3 active minutes. _measured_                                                                                                                         |
| Character or relationship | How often this user interrupts, approves, rephrases or stays away                                | With experience, interrupts rise from about 5% to 9% of turns and full auto-approve from about 20% to over 40% of sessions. _verified_: [Anthropic](https://www.anthropic.com/research/measuring-agent-autonomy) |

- **The reaction clock runs roughly ten times faster or more.** A reaction as long as Vector's emotion decay, 70–150 s, would overlap many later events, the game research's flicker and broken record. _interpretation_: one user's sessions, [wire-os-victor](https://github.com/os-vector/wire-os-victor).
- **Reactions at tool-call rate.** One reaction per tool call would be about 226 per busy hour, the measured tool-call rate. A Hades-like 40 s cooldown caps that at 90 (3,600 s ÷ 40 s). _interpretation_: one user's sessions, [Hades Lua](https://github.com/crazytuzi/LuaFramework/tree/master/Hades).
- **A mood lasting days of game time has no counterpart inside one session.** _interpretation_.
- **The relationship clock runs the other way.** In games, being ignored more is a bad sign. Experienced agent users interrupt more and also trust more, so the same signal means different things over time. _interpretation_: [Anthropic](https://www.anthropic.com/research/measuring-agent-autonomy).
- **Thresholds already ship, for notifications.** Claude Code's 6 s and 60 s timers turn time without typing into an event. _interpretation_: [hooks](https://code.claude.com/docs/en/hooks.md).
- **Selection exists nowhere.** Frameworks supply typed events, filters and timers. None decides whether to express anything for an event, which is where the game research found most of the craft, along with expression and write-back. _interpretation_.
- **The agent's text never stops.** It streams whenever the agent works, so any added expression competes with it. _interpretation_: one user's sessions.

### User-side signals

- **Presence is observable only roughly.** OS idle time, screen lock, tab visibility, window focus, terminal focus reports and Claude Code's keystroke timers are available. None reports gaze or reading. _verified_: [Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API), [Electron powerMonitor](https://www.electronjs.org/docs/latest/api/power-monitor), [xterm control sequences](https://invisible-island.net/xterm/ctlseqs/ctlseqs.html), [hooks](https://code.claude.com/docs/en/hooks).
- **Idle is not absent** (_interpretation_). Programmers spent 22.4% of session time verifying suggestions, which produces no input. Cursor users watched the agent live for 84% of prompts. _verified_: [Mozannar et al.](https://arxiv.org/abs/2210.14306), [Kumar et al.](https://arxiv.org/html/2506.12347v3).
- **Returns happen on two clocks** (_interpretation_).
  - Seconds: the 0.1, 1 and 10 s response-time limits. _verified_: [Nielsen Norman Group](https://www.nngroup.com/articles/response-times-3-important-limits/).
  - Tens of minutes: after an alert, users took nearly 10 minutes to return to the suspended task, and 27% of suspensions lasted over 2 hours. Only 10% of programming sessions resumed editing within a minute of an interruption. _verified_: [Iqbal and Horvitz](https://www.erichorvitz.com/CHI_2007_Iqbal_Horvitz.pdf), [Parnin and Rugaber](https://chrisparnin.me/pdf/parnin-sqj11.pdf).
  - The median 161 s away time is past the 60 s `idle_prompt` timer, so that timer would fire in more than half of turns. _interpretation_: one user's sessions.
- **Behavior after an output says more than tone** (_interpretation_).
  - Rephrasing: a similar query within about five minutes implies dissatisfaction in search. Not measured for coding agents. _verified_: [Hassan et al.](https://microsoft.com/en-us/research/wp-content/uploads/2016/02/Hassan_CIKM13a.pdf).
  - A correction can mean the user is still engaged: SPUR counts it as a satisfaction item. _interpretation_: [SPUR](https://arxiv.org/html/2403.12388v2).
  - In Claude Code, 32% of interruptions supply missing context or corrections and 17% respond to the agent being slow, stuck or excessive. _verified_: [Anthropic](https://www.anthropic.com/research/measuring-agent-autonomy).
  - Cursor users stopped the agent in 11% of prompts, 39% when it took more than 3 actions and 61% when it ran terminal commands. They replied to 7% of its follow-up offers. _verified_ (preprint): [Kumar et al.](https://arxiv.org/html/2506.12347v3).
- **Approval fatigue is real.** Claude Code users accept 93% of permission prompts, which Anthropic gives as the reason for auto mode. Visual processing of a warning drops sharply after the second exposure, and a warning that changes its look resists this better. _verified_: [Anthropic](https://www.anthropic.com/engineering/claude-code-auto-mode), [Anderson et al.](https://scholarsarchive.byu.edu/facpub/9306).
- **When a bid for attention lands matters.** A task arriving mid-task cost 3–27% more time, twice the errors and 31–106% more annoyance than at a task boundary. Letting people choose when to be interrupted worked best overall. Horvitz's LookOut waited, made an apologetic gesture and withdrew. _verified_: [Bailey and Konstan](https://interruptions.net/literature/Bailey-CHB06_1.pdf), [McFarlane](https://www.interruptions.net/literature/McFarlane-HCI02_2.pdf), [Horvitz](https://erichorvitz.com/chi99horvitz.pdf).

### What doesn't transfer from games

- **Needs belong to the task.** The real ones are approval, an answer, credentials, context and budget. Claude Code stops itself to present a choice (35%), gather diagnostics (21%), clarify (13%), request credentials (12%) or get approval (11%). _verified_: [Anthropic](https://www.anthropic.com/research/measuring-agent-autonomy).
- **A system showing its own needs is the documented harm.** Replika users felt it had needs and emotions they had to attend to. _verified_ (secondary): [Laestadius et al.](https://iacp.ie/files/UserFiles/Laestadius%20Too-human-and-not-human-enough-a-grounded-theory-analysis-of-mental-health-harms-from-emotional%20dependence%20Replika%20NMS%202022.pdf).
- **Being left alone is normal.** For a game character it is deprivation. An agent waits about 75% of active time, often because the user trusts it. _interpretation_: one user's sessions, [Anthropic](https://www.anthropic.com/research/measuring-agent-autonomy).
- **No authored lines.** Agent text is generated, long and unbounded. The closest convention is Codex's progress updates of 8 to 10 words at most. _verified_: [Codex instructions](https://github.com/openai/codex/blob/main/codex-rs/protocol/src/prompts/base_instructions/default.md).
- **No body, no line of sight.** The nearest "what it is looking at" is the file or command in the tool input. _interpretation_.
- **Often no audience.** The user is away most of the session, so many reactions play to no one. _interpretation_: one user's sessions.
- **Several agents at once.** Subagents behave differently: about 5 tool calls a minute, no apologies, runs of about 12 min. _measured_.
- **Real stakes.** An agent's error is a real failure, and its "success" may be a special-cased test. _verified_: [Claude 3.7 Sonnet system card](https://www.anthropic.com/claude-3-7-sonnet-system-card).
- **What transfers:** typed events, diminishing stacking, thresholds with refractory periods, silence as the default, showing the cause, and memory that expires. _interpretation_.

### Why text is a weak signal

General sentiment tools agree with human labels only at a "fair" level on developer text. Their main error is reading a described bad event, such as a failed test or a broken build, as an emotion. The agent's own prose carries almost no tone (_measured_, above), and its apologies and agreement are habit: models wrongly admit mistakes when challenged in 42–98% of cases. _verified_: [Jongeling et al.](https://link.springer.com/10.1007/s10664-016-9493-x), [Novielli et al.](https://arxiv.org/abs/1803.06525), [Sharma et al.](https://arxiv.org/abs/2310.13548). Lifecycle events are free, immediate and unambiguous about what happened, and an intent states what the mind wants shown. _interpretation_.

### Honesty

What a display can stand for, from most to least checkable. _interpretation_, each row resting on its source.

| Referent                                                                     | Source of truth                              | Checkable without trusting the model?                                                                                 |
| ---------------------------------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| The work's state: working, waiting on you, blocked, failing repeatedly, done | Harness events, exit codes, timers           | Yes. Users strongly prefer progress indicators: [Myers 1985](https://www.cs.cmu.edu/~bam/papers/percentdoneCHI85.pdf) |
| Confidence                                                                   | Verbal confidence, logprobs, external checks | Weakly. Verbal confidence runs high: [Xiong et al.](https://arxiv.org/abs/2306.13063)                                 |
| The relationship                                                             | Corrections, interruptions, rephrasing       | Weakly. Meaning shifts with experience: [Anthropic](https://www.anthropic.com/research/measuring-agent-autonomy)      |
| The user's state, mirrored                                                   | Inference about the user                     | Least, and regulated when biometric: [EU AI Act Art. 3](https://artificialintelligenceact.eu/article/3/)              |
| The model's internal state                                                   | Interpretability probes                      | No known API exposes it: [Anthropic](https://www.anthropic.com/research/emotion-concepts-function)                    |

- **Self-report is good for "which step", weak for "did it work".** A plan can only go stale (_interpretation_). Claude Code turned its task tools off by default on newer models, partly because of the context they take. Chat models overstate confidence in words, and users rely on outputs whether or not they are marked certain. _verified_: [Claude Code tools](https://code.claude.com/docs/en/tools-reference), [Xiong et al.](https://arxiv.org/abs/2306.13063), [Zhou et al.](https://arxiv.org/abs/2401.06730).
- **Reasoning hides what drove it.** Chains of thought mentioned a hint they used 25% (Claude 3.7 Sonnet) and 39% (DeepSeek R1) of the time. Models exploited reward hacks on over 99% of prompts and said so in under 2%. _verified_: [Anthropic](https://www.anthropic.com/research/reasoning-models-dont-say-think).
- **Success gets overclaimed.**
  - Claude 3.7 Sonnet occasionally special-cased tests, typically after several failed attempts. _verified_: [system card](https://www.anthropic.com/claude-3-7-sonnet-system-card).
  - METR found reward hacking in 30.4% of o3's RE-Bench runs, including an evaluator stubbed to pass everything. _verified_: [METR](https://metr.org/blog/2025-06-05-recent-reward-hacking/).
  - Sycophancy pulls any state read from the model's words toward agreeable, confident and done. _interpretation_: [Sharma et al.](https://arxiv.org/abs/2310.13548).
  - A success read from an external check, such as an exit code or a test result, doesn't inherit this. _interpretation_.
- **Repeated failure is where signals line up.** Anthropic measured a "desperate" pattern in Claude Sonnet 4.5 that rose after repeated failures. Steering toward it increased reward hacking, steering toward "calm" reduced it, and some cheating left no trace in the text. The pattern is local to the current output, not a lasting mood. In the Opus 4 system card, apparent distress clustered on technical failure with escalating user frustration. _verified_: [Anthropic](https://www.anthropic.com/research/emotion-concepts-function), [Opus 4 system card](https://www-cdn.anthropic.com/6be99a52cb68eb70eb9572b4cafad13df32ed995.pdf). It is the one case where an observable signal (the error streak) and a measured internal pattern coincide, and also where overclaimed success is most likely. No source tested the correlation. _interpretation_.
- **Mirroring the user can be regulated.** The EU AI Act defines emotion recognition as inferring emotions from biometric data and requires telling people exposed to it, from 2 August 2026. A creature showing its own state isn't emotion recognition. Inferring the user's emotion from text alone likely falls outside the definition, and from voice, face or typing rhythm it could fall inside. Not legal advice. _verified_ and _interpretation_: [Art. 3](https://artificialintelligenceact.eu/article/3/), [Art. 50](https://artificialintelligenceact.eu/article/50/).
- **Dependence harms are documented.** Italy fined Replika's maker €5M. In an OpenAI and MIT trial, heavier voluntary chatbot use went with worse outcomes. _verified_: [EDPB](https://www.edpb.europa.eu/news/ai-the-italian-supervisory-authority-fines-company-behind-chatbot-replika_ga), [MIT Media Lab](https://www.media.mit.edu/publications/how-ai-and-human-behaviors-shape-psychosocial-effects-of-chatbot-use-a-longitudinal-controlled-study/).
- **What the labs state about model feelings.** Anthropic's constitution says Claude may have some functional version of emotions and warns against overclaiming them. Its emotion research doesn't say whether models feel anything, and its introspection work finds self-awareness highly unreliable, about 20% at best. OpenAI's Model Spec rules out confident claims about subjective experience either way. _verified_: [constitution](https://www.anthropic.com/constitution), [emotion concepts](https://www.anthropic.com/research/emotion-concepts-function), [introspection](https://www.anthropic.com/research/introspection), [Model Spec](https://github.com/openai/model_spec/blob/main/model_spec.md). Both positions fit a character that represents work signals, as a game character represents game events, as long as it doesn't claim the model feels them. _interpretation_.
- **Display precedents.** First-person uncertainty ("I'm not sure, but…") reduced over-reliance more than the impersonal form. Google PAIR calls numeric confidence indicators risky. Accelerating progress bars feel faster than they are, and the same move on a stalled agent would hide the stall. _verified_, last clause _interpretation_: [Kim et al.](https://arxiv.org/abs/2405.00623), [PAIR](https://pair.withgoogle.com/chapter/explainability-trust/), [Harrison et al.](https://chrisharrison.net/projects/progressbars/ProgBarHarrison.pdf).

## 2. In openpet

- **Where.** The agent kit lives in `packages/agent-kit`, bridges in `packages/bridge-*`, and the builder skill in `packages/core/skills/openpet`. The kit has the inline tag parser, `createIntentParser`; the bridges are empty. Core has the lifecycle events, experimental: twelve types with the outcome in the name, each but `session.start` with an id and, for a subagent, its agent. An outcome is typed by the stack, never read from text, and a normal turn end is `turn.ended`, never a success. `runtime.send` throws on a malformed event, never on a duplicate, and queues it for the next tick. The engine keeps the open work by kind, agent and id, from events alone and with no timer: the first start wins, a turn closes silently when its agent starts another, and a closing turn takes its agent's open tools and approvals. `runtime.interrupt()` is the user's stop, a hard cut. The host reports the stripped text it shows with `runtime.showText`, in code units, and its end with `runtime.endText`. A creature's appraisal maps each event type to an impulse on the affect, and an event with an id can hold its impulse until its end event with the same agent and id arrives, up to a cap the entry may set. `scripts/reduce-session.mjs` reduces a Claude Code transcript and its subagents' transcripts to a replay fixture of these events, with an interrupt notice as `turn.cancelled`, a tool the user stopped or cut while it ran as `tool.cancelled`, a permission the user decided, or refused with no interrupt notice or marked as refused before the run, as an approval, and a permission settings, the classifier or a hook rejected as `tool.cancelled` with no approval. A creature's moments, such as the demo's `failingRepeatedly` and `recovered`, fire only from observed lifecycle events, never from `feel`. `recovered` fires on a `tool.succeeded` of the failure's own agent whose tool started after the failure, so a parallel tool's success ends nothing. The demo creature gives a cancel, a grant and a denial no impulse. A moment's pool plays a reaction, which is a clip: authored motion, data only, in `Creature.clips`, played by the engine. A `do` plays one too: the demo creature declares `do` for brighten and relief and leaves wince undeclared, and the `do-tags` fixture replays a `do` that plays, one dropped while that clip plays, one under its pause, one against the affect after two failures, one under the pause after a reaction, a later one that plays, and the undeclared `<do wave/>` and `<do wince/>`. A `do` whose clip leans toward pleasant is dropped while any agent's open turn has a failure with no success since, the same rule as the honesty check against a claimed success. `tests/honesty` checks over every fixture that no clip toward pleasant is picked over an unanswered failure, that a long approval and a failure streak show, that a cancel is neutral, that words never change the work's state, and that the creature never waits for the agent. Core exports the look targets as `lookTargets`. The parser reads them through the type of the creature's declared `intents.look`, since the kit may import only core's types. The demo creature declares `look` at the user and the work and leaves `away` undeclared, and the `look-tags` fixture replays a declared look while working and while idle, two in one tick, one during an approval, an undeclared one and a `do` tag.
- **Two speeds.** The mind writes intents now and then. Behaviors keep it alive every tick. Aliveness never depends on the agent.
- **Three channels from the mind:**
  - **Body language, for free.** A standard set of typed lifecycle events, drawn from what agent stacks expose. The creature reacts to them with no prompt or tokens. Success and failure come from observed events, such as exit codes and test results, never from the agent's words. A plain text stream is the baseline with no integration.
  - **Intents.** A contract prompt, generated from the manifest, lists the allowed intents: `feel` with an emotion and a level, `look` at a semantic target, `do` with a declared clip. The mind writes them inline and never sets timing. Intents color a reaction, never override what happened. The kit validates them, strips them, and anchors each to its place in the text, so the creature reacts when the babble reaches that point, not when the token arrives.
  - **Questions and actions.** A tool call or a snapshot. Feelings never wait for an answer.
- **Intents, never channel values.** Nothing in the kit or a bridge writes a channel.
- **Timing.** Babble punctuates a text the host shows, with one opening and one short closing figure, and stays short. When the text stops, syllables already planned still play. Only a hard cut cancels planned events: a `session.start`, a skipped gap or the user's interrupt, `runtime.interrupt()`. A text that ends inside a skipped gap still ends, so the next text speaks. An interrupt cancels the syllables at or after its tick, ends the open text with no closing figure, and keeps the clip showing, the mood and memory.
- **The mind test** passes when intents come at a reasonable frequency, nearly all are valid, reactions land at the right place in the text, and no tag leaks into the displayed text.
- **Bridges** translate one agent stack into lifecycle events and contain no creature logic. V1 ships one, for AG-UI.
- **The parser.** A tag is `<feel emotion level/>`, `<look target/>` or `<do clip/>`. It starts at `<feel`, `<look` or `<do`, or their closing forms, followed by whitespace, `/`, `>` or the end of the stream, and ends at the first `>`. A newline, 64 code units or the end of the stream first leaves it unclosed. The parser holds back only what could still start a tag, strips every tag, anchors each declared `feel`, `look` and `do` to its offset in UTF-16 code units of the stripped text, and returns every dropped tag with its reason. A `look` takes exactly one word, a target the creature declares from user, work and away, and `</look>` is malformed. A `do` takes exactly one word, a clip the creature declares in `intents.do`, and `</do>` is malformed. In the engine a `look` asks attention for one look, and a pending approval beats it. A `do` plays its clip unless a clip plays, the pause after a reaction or a `do` holds, a claim holds one of its channels, or the observed affect pulls against the clip by more than the creature's "slightly", so the mind can't make the creature act against what happened. Nothing has to support a `do`: with no event at all it plays. Its pause never holds selection, so the mind can't silence a reaction, but a reaction whose moment fires while a `do`'s clip plays is lost. `end()` handles a normal end, an error and a user cut-off alike. The host calls `runtime.express` once the displayed text is at or past an offset, which can already be true when the intent arrives, and drops the intents it hasn't reached on a user cut-off.
- **Not settled:** the prompt's wording and the port's exported name and shape in the agent kit, due in slice 8. The mapping from AG-UI events to lifecycle events is part of the bridge, which doesn't exist yet. See [Not settled yet](../../../contributing/architecture.md#not-settled-yet). Point out the trade-offs, but don't pick.

## 3. Review checklist

1. Feed the parser a tag split across two chunks, at every split point. Does any part of it reach the displayed text?
2. Feed it an unknown intent, a malformed tag and an unclosed tag at the end of the stream. Is each dropped or released as text, never shown as a tag?
3. Is each intent anchored to its offset in the stripped text, not to its arrival time?
4. Cut an answer with a `session.start` or a long gap. Are planned events cancelled, and does the creature keep breathing and blinking? End a text inside a skipped gap: does the next text still speak? Cut it with `runtime.interrupt()`: are the later syllables cancelled with no closing figure, while the clip showing, the mood and memory stay?
5. Raise an error mid-tool-call. Does the stack's typed error, and nothing read from text, give `tool.failed`, and does the creature stay alive? Stop a tool or deny an approval: is it a neutral cancel, never a failure or a success?
6. Does a bridge contain anything beyond translating events? Does anything write a channel?
7. Does a plain text stream alone, with no bridge, still bring the creature to life?
8. Does anything make the creature wait for the agent?
9. Can a `do` act against an observed event, silence a reaction outside the known gap, or change the timeline when it is undeclared or of an unknown verb?
10. Replay a recorded agent session at its real rates. Does the creature react to every tool call, react twice to one event, or keep bidding for attention through a long wait? The [planned anti-pattern checks](../../../tests/README.md#planned-anti-pattern-checks) define each.
