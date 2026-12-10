import type { Playbook, PlaybookInput } from "../types.js";
import { playbookInputSchema, playbookSchema } from "../types.js";
import { getPlaybook } from "../data/playbooks.js";

export function getPlatformPlaybook(input: PlaybookInput): Playbook {
  const parsed = playbookInputSchema.parse(input);
  return playbookSchema.parse(getPlaybook(parsed.platform, parsed.postType));
}
