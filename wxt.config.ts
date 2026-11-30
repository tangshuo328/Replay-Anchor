import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "句读Dou · ReplyAnchor",
    short_name: "ReplyAnchor",
    version: "2.0.0",
    description:
      "不必全盘接受，逐句定义你想要的答案。An open-source, human-in-the-loop preference layer for LLMs.",
    permissions: ["storage"],
    icons: {
      16: "icon/16.png",
      32: "icon/32.png",
      48: "icon/48.png",
      128: "icon/128.png",
    },
    action: {
      default_title: "句读Dou · ReplyAnchor",
      default_icon: {
        16: "icon/16.png",
        32: "icon/32.png",
        48: "icon/48.png",
        128: "icon/128.png",
      },
    },
  },
});
