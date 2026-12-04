// The instructions and directives that ship with the plugin: used when no file of the user's has the same name.
import instructions from "../builtin/promptsmith.md" with { type: "text" };
import adversarial from "../builtin/directives/adversarial.md" with { type: "text" };
import ascii from "../builtin/directives/ascii.md" with { type: "text" };
import greenfield from "../builtin/directives/greenfield.md" with { type: "text" };
import metaResearch from "../builtin/directives/meta-research.md" with { type: "text" };
import sharpen from "../builtin/directives/sharpen.md" with { type: "text" };
import sota from "../builtin/directives/sota.md" with { type: "text" };
import unattended from "../builtin/directives/unattended.md" with { type: "text" };

export const BUILTIN_INSTRUCTIONS = instructions.trim();
export const BUILTIN_DIRECTIVES: Record<string, string> = {
  adversarial,
  ascii,
  greenfield,
  "meta-research": metaResearch,
  sharpen,
  sota,
  unattended,
};
