import { expect, it } from "vitest";
import { AssistantMessage, createElement, countMsgTokens, render, renderBackwardsLinearSearch, TooManyTokensForBasePriority } from "./index";
import { getTokenizerByName_ONLY_FOR_OPENAI_TOKENIZERS } from "./tokenizer";

const tokenizer = getTokenizerByName_ONLY_FOR_OPENAI_TOKENIZERS("cl100k_base");
const toolCalls = ["lookup", "summarize"].map((name, index) => ({
  id: "call_" + index,
  index,
  tool: {
    type: "function" as const,
    function: { name, arguments: JSON.stringify({ text: "hello ".repeat(100) }) },
  },
}));

it("counts assistant text and each parallel tool call", async () => {
  const message = { role: "assistant" as const, content: "Checking" };
  let expected = await countMsgTokens(message, tokenizer);
  for (const call of toolCalls) {
    expected += await countMsgTokens({ role: "assistant", functionCall: call.tool.function }, tokenizer);
  }
  expect(await countMsgTokens({ ...message, toolCalls }, tokenizer)).toBe(expected);
  expect(await countMsgTokens({ ...message, toolCalls: [] }, tokenizer)).toBe(await countMsgTokens(message, tokenizer));
});

it("rejects an assistant tool call that exceeds the base prompt budget", async () => {
  const options = { tokenizer, tokenLimit: 32 };
  await expect(render(AssistantMessage({ toolCalls }), options)).rejects.toBeInstanceOf(TooManyTokensForBasePriority);
});

it("includes tool calls in the backwards render budget", async () => {
  const options = { tokenizer, tokenLimit: 32 };
  await expect(renderBackwardsLinearSearch(AssistantMessage({ toolCalls }), options)).rejects.toBeInstanceOf(TooManyTokensForBasePriority);
});

it("drops low-priority tool calls during fast budget selection", async () => {
  const base = AssistantMessage({ children: "Keep this" });
  const optional = createElement("scope", { p: 1 }, AssistantMessage({ toolCalls }));
  const options = { tokenizer, tokenLimit: 32, countTokensFast_UNSAFE: true };
  const result = await render([base, optional].flat(), options);
  expect(result.prompt).toEqual((await render(base, options)).prompt);
});
