import { describe, expect, it } from "vitest";
import { openAIChatMessagesToPrompt, promptToOpenAIChatMessages } from "./lib";

describe("OpenAI chat message conversion", () => {
  it("keeps the assistant function call paired with its result", () => {
    const call = { name: "lookup", arguments: '{"id":42}' };
    const prompt = openAIChatMessagesToPrompt([
      { role: "assistant", function_call: call },
      { role: "function", name: "lookup", content: "found" },
    ]);
    expect(promptToOpenAIChatMessages(prompt)).toEqual([
      { role: "assistant", content: "", function_call: call },
      { role: "function", name: "lookup", content: "found" },
    ]);
  });

  it("keeps parallel tool calls paired with their results", () => {
    const calls = ["first", "second"].map((id, index) => ({
      id,
      index,
      tool: {
        type: "function" as const,
        function: { name: "lookup", arguments: JSON.stringify({ id }) },
      },
    }));
    const messages = promptToOpenAIChatMessages({
      type: "chat",
      messages: [
        { role: "assistant", content: "", toolCalls: calls },
        { role: "tool", to: "second", name: "lookup", content: "B" },
        { role: "tool", to: "first", name: "lookup", content: "A" },
      ],
    });
    const prompt = openAIChatMessagesToPrompt(messages);
    expect(promptToOpenAIChatMessages(prompt)).toEqual(messages);
  });

  it("uses the original position for missing tool indexes and skips incomplete calls", () => {
    const fn = { name: "lookup", arguments: "{}" };
    const prompt = openAIChatMessagesToPrompt([{
      role: "assistant",
      tool_calls: [
        { type: "function", id: "first", index: 5, function: fn },
        { type: "function", function: fn },
        { type: "function", id: "third", function: fn },
      ],
    }]);
    expect(promptToOpenAIChatMessages(prompt)[0].tool_calls).toEqual([
      { type: "function", id: "first", index: 5, function: fn },
      { type: "function", id: "third", index: 2, function: fn },
    ]);
  });

  it("keeps participant names for string and multipart content", () => {
    const prompt = openAIChatMessagesToPrompt([
      { role: "system", name: "guide", content: "Help" },
      { role: "user", name: "alice", content: [{ type: "text", text: "Hi" }] },
    ]);
    expect(promptToOpenAIChatMessages(prompt)).toEqual([
      { role: "system", name: "guide", content: "Help" },
      { role: "user", name: "alice", content: "Hi" },
    ]);
  });

  it("keeps image content and does not invent incomplete function calls", () => {
    const image = {
      type: "image_url" as const,
      image_url: { url: "https://example.org/a.png", dimensions: { width: 8, height: 8 } },
    };
    const prompt = openAIChatMessagesToPrompt([
      { role: "user", name: "alice", content: [image, { type: "text", text: "Hi" }] },
      { role: "assistant", content: "OK", function_call: { name: "lookup" } },
    ]);
    expect(promptToOpenAIChatMessages(prompt)).toEqual([
      { role: "user", name: "alice", content: [image, { type: "text", text: "Hi" }] },
      { role: "assistant", content: "OK" },
    ]);
  });
});
