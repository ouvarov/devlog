import type { ToolSet } from 'ai'

type AgentToolkit = { tools: ToolSet; terminalToolNames: readonly string[] }

// The names are checked against the concrete tool set here, before it is widened to ToolSet.
const toolkitOf = <TOOLS extends ToolSet>(
  tools: TOOLS,
  terminalToolNames: readonly (keyof TOOLS & string)[],
): AgentToolkit => ({ tools, terminalToolNames })

export { toolkitOf }
export type { AgentToolkit }
