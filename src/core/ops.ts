import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'
import { assertArgs, TOOL_CATALOG, type RunArgs, type ToolId } from './catalog.js'
import { runTool as runKernel } from './kernel.js'

export { TOOL_CATALOG, type RunArgs, type ToolId }

function runHostAction(args: RunArgs): string {
  const raw = String(args.input)
  if (args.action === 'to_yaml') return stringifyYaml(JSON.parse(raw))
  if (args.action === 'from_yaml') return JSON.stringify(parseYaml(raw), null, 2)
  throw new Error(`unhandled host action ${args.tool}/${args.action}`)
}

/**
 * 执行开发者工具动作。浏览器内核能做的交给 kernel，YAML 留在宿主。
 */
export async function runTool(args: RunArgs): Promise<string> {
  const found = assertArgs(args)
  if (found.action.hostOnly) return runHostAction(args)
  return runKernel(args)
}
