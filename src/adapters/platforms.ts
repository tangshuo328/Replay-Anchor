import { createAdapter, type SiteAdapter } from "./base";

export interface PlatformMeta {
  id: string;
  name: string;
  displayName: string;
  provider: string;
  hosts: string[];
  primaryHost: string;
}

export interface PlatformEntry extends PlatformMeta {
  adapter: SiteAdapter;
}

export const PLATFORMS: PlatformEntry[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    displayName: "ChatGPT",
    provider: "OpenAI",
    hosts: ["chatgpt.com", "chat.openai.com"],
    primaryHost: "chatgpt.com",
    adapter: createAdapter({
      name: "ChatGPT",
      hosts: ["chatgpt.com", "chat.openai.com"],
      answer: [
        'article[data-testid^="conversation-turn-"]:not([data-turn="user"]):not(:has([data-message-author-role="user"]))',
        'section[data-testid^="conversation-turn-"]:not([data-turn="user"]):not(:has([data-message-author-role="user"]))',
        '[data-testid^="conversation-turn-"]:not([data-turn="user"]):not(:has([data-message-author-role="user"]))',
        '[data-turn="assistant"]',
        '[data-message-author-role="assistant"]',
      ].join(","),
      user: '[data-message-author-role="user"],[data-turn="user"]:not(:has([data-message-author-role="user"]))',
      turn: 'article[data-testid^="conversation-turn-"],section[data-testid^="conversation-turn-"],[data-testid^="conversation-turn-"]',
      editors: [
        '#prompt-textarea[contenteditable="true"]',
        "form #prompt-textarea",
        'form .ProseMirror[contenteditable="true"]',
        'form [contenteditable="true"][role="textbox"]',
        'form [contenteditable="true"]',
        '[data-testid="composer-text-input"]',
        "textarea#prompt-textarea",
        "form textarea",
      ],
      stop: '[data-testid="stop-button"],button[aria-label*="Stop" i],button[aria-label*="停止"]',
    }),
  },
  {
    id: "claude",
    name: "Claude",
    displayName: "Claude",
    provider: "Anthropic",
    hosts: ["claude.ai"],
    primaryHost: "claude.ai",
    adapter: createAdapter({
      name: "Claude",
      hosts: ["claude.ai"],
      answer:
        '[data-is-streaming]:has(.font-claude-response),.font-claude-response,[data-is-streaming] .standard-markdown',
      user: '[data-testid="user-message"]',
      turn: "[data-is-streaming]",
      editors: [
        'fieldset div.ProseMirror[contenteditable="true"]',
        'div.ProseMirror[contenteditable="true"]',
        '[contenteditable="true"][role="textbox"]',
        'fieldset [contenteditable="true"]',
        "textarea",
      ],
      stop: 'button[aria-label*="Stop" i],button[aria-label*="停止"]',
    }),
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    displayName: "DeepSeek",
    provider: "深度求索",
    hosts: ["chat.deepseek.com"],
    primaryHost: "chat.deepseek.com",
    adapter: createAdapter({
      name: "DeepSeek",
      hosts: ["chat.deepseek.com"],
      answer: '.ds-message:has(.ds-markdown),[data-role="assistant"]',
      user: '[data-role="user"],.ds-message:has(.ds-message__content):not(:has(.ds-markdown)),.ds-message:has(.fbb737a4)',
      turn: '.ds-message,[data-role="assistant"]',
      editors: [
        "textarea#chat-input",
        "textarea[placeholder]",
        '[contenteditable="true"][role="textbox"]',
        "textarea",
      ],
      stop: '[aria-label*="Stop" i],[aria-label*="停止"],[data-testid="stop-button"]',
    }),
  },
  {
    id: "gemini",
    name: "Gemini",
    displayName: "Gemini",
    provider: "Google",
    hosts: ["gemini.google.com"],
    primaryHost: "gemini.google.com",
    adapter: createAdapter({
      name: "Gemini",
      hosts: ["gemini.google.com"],
      answer: "model-response,.model-response-text,message-content",
      user: "user-query,.user-query-container",
      turn: "model-response,.conversation-container",
      editors: [
        'rich-textarea .ql-editor[contenteditable="true"]',
        '.ql-editor[contenteditable="true"]',
        'rich-textarea [contenteditable="true"]',
        '[contenteditable="true"][role="textbox"]',
        "textarea",
      ],
      stop: 'button[aria-label*="Stop" i],button[aria-label*="停止"]',
    }),
  },
  {
    id: "kimi",
    name: "Kimi",
    displayName: "Kimi",
    provider: "月之暗面",
    hosts: ["kimi.moonshot.cn", "kimi.com", "www.kimi.com"],
    primaryHost: "kimi.com",
    adapter: createAdapter({
      name: "Kimi",
      hosts: ["kimi.moonshot.cn", "kimi.com", "www.kimi.com"],
      answer:
        '.segment-assistant,.chat-content-item-assistant,[class*="assistant"] .markdown,[data-role="assistant"]',
      user: '.segment-user,.chat-content-item-user,[data-role="user"]',
      turn: '.segment-assistant,.chat-content-item-assistant,[data-role="assistant"]',
      editors: [
        '.chat-input-editor[contenteditable="true"]',
        '[data-lexical-editor="true"]',
        '[contenteditable="true"][role="textbox"]',
        "textarea",
      ],
      stop: 'button[aria-label*="Stop" i],button[aria-label*="停止"],[class*="stop-btn"]',
    }),
  },
  {
    id: "doubao",
    name: "Doubao",
    displayName: "豆包",
    provider: "字节跳动",
    hosts: ["www.doubao.com", "doubao.com"],
    primaryHost: "www.doubao.com",
    adapter: createAdapter({
      name: "Doubao",
      hosts: ["www.doubao.com", "doubao.com"],
      answer:
        '[data-testid="receive_message"],[data-message-author-role="assistant"],[class*="receive-message"]',
      user: '[data-testid="send_message"],[data-message-author-role="user"]',
      turn: '[data-testid="receive_message"],[class*="message-block"]',
      editors: [
        'textarea[data-testid="chat_input_input"]',
        '[data-testid="chat_input_input"][contenteditable="true"]',
        "textarea",
        '[contenteditable="true"][role="textbox"]',
      ],
      stop: '[data-testid="chat_input_local_break_button"],button[aria-label*="停止"]',
    }),
  },
  {
    id: "qwen",
    name: "Qwen",
    displayName: "通义千问",
    provider: "阿里云",
    hosts: ["chat.qwen.ai", "tongyi.aliyun.com", "qianwen.aliyun.com"],
    primaryHost: "chat.qwen.ai",
    adapter: createAdapter({
      name: "Qwen",
      hosts: ["chat.qwen.ai", "tongyi.aliyun.com", "qianwen.aliyun.com"],
      answer:
        '.response-message-content,[data-role="assistant"],.qwen-markdown,.tongyi-markdown',
      user: '.user-message-content,[data-role="user"]',
      turn: '.response-message-container,[data-role="assistant"]',
      editors: [
        "textarea#chat-input",
        "textarea[placeholder]",
        '[contenteditable="true"][role="textbox"]',
        "textarea",
      ],
      stop: 'button[aria-label*="Stop" i],button[aria-label*="停止"]',
    }),
  },
  {
    id: "grok",
    name: "Grok",
    displayName: "Grok",
    provider: "xAI",
    hosts: ["grok.com"],
    primaryHost: "grok.com",
    adapter: createAdapter({
      name: "Grok",
      hosts: ["grok.com"],
      answer:
        '.response-content-markdown,.message-bubble:not(.user-message),[data-role="assistant"]',
      user: '.user-message,[data-role="user"]',
      turn: '.message-row,[data-role="assistant"]',
      editors: [
        'form textarea',
        'div.ProseMirror[contenteditable="true"]',
        '[contenteditable="true"][role="textbox"]',
        "textarea",
      ],
      stop: 'button[aria-label*="Stop" i]',
    }),
  },
  {
    id: "perplexity",
    name: "Perplexity",
    displayName: "Perplexity",
    provider: "Perplexity",
    hosts: ["www.perplexity.ai", "perplexity.ai"],
    primaryHost: "www.perplexity.ai",
    adapter: createAdapter({
      name: "Perplexity",
      hosts: ["www.perplexity.ai", "perplexity.ai"],
      answer: '.prose,[id^="markdown-content"]',
      user: 'h1,[data-testid="user-query"]',
      turn: 'main section,article,.prose',
      editors: [
        'textarea[placeholder]',
        '#ask-input[contenteditable="true"]',
        '[contenteditable="true"][role="textbox"]',
        "textarea",
      ],
      stop: 'button[aria-label*="Stop" i]',
    }),
  },
  {
    id: "yuanbao",
    name: "Yuanbao",
    displayName: "腾讯元宝",
    provider: "腾讯",
    hosts: ["yuanbao.tencent.com"],
    primaryHost: "yuanbao.tencent.com",
    adapter: createAdapter({
      name: "Yuanbao",
      hosts: ["yuanbao.tencent.com"],
      answer:
        '.agent-chat__bubble--ai,.hyc-content-md,[data-role="assistant"]',
      user: '.agent-chat__bubble--human,[data-role="user"]',
      turn: '.agent-chat__list__item--ai,[data-role="assistant"]',
      editors: [
        '.ql-editor[contenteditable="true"]',
        '[contenteditable="true"][role="textbox"]',
        "textarea",
      ],
      stop: 'button[aria-label*="停止"],[class*="stop"]',
    }),
  },
];

export const ALL_MATCH_PATTERNS = PLATFORMS.flatMap((p) =>
  p.hosts.map((h) => `https://${h}/*`),
);
