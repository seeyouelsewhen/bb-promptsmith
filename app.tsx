import { definePluginApp } from "@get-bb/plugin-sdk/app";
import { POPUP_ID, PromptsmithPopup } from "./src/ui/promptsmith-popup.js";

export default definePluginApp((app) => {
  app.composer.customize({
    id: "promptsmith",
    scopes: ["thread"],
    plusMenu: [
      {
        id: "promptsmith",
        label: "Promptsmith…",
        icon: "WandSparkles",
        description: "Rewrite the draft as a sharper prompt",
        disabled: (composer) => composer.isEmpty,
        run: ({ composer }) => void composer.experimental_openPopup(POPUP_ID),
      },
    ],
    experimental_popups: [{ id: POPUP_ID, label: "Promptsmith", component: PromptsmithPopup }],
  });
  app.composer.experimental_registerCommand({
    id: "promptsmith",
    title: "Rewrite draft with Promptsmith",
    defaultShortcut: { key: "p", control: true, shift: true },
    scopes: ["thread"],
    isAvailable: ({ composer }) => !composer.isEmpty,
    run: ({ composer }) => void composer.experimental_openPopup(POPUP_ID),
  });
});
