"use strict";

const { defaultClient } = require("../llm");
const tools             = require("../tools");
const { SYSTEM_PROMPT } = require("./prompt");

/**
 * agentLoop — orchestrates the tool-calling cycle.
 *
 * @param {Array}    userMessages  Conversation history (user + assistant messages)
 * @param {Function} onToolCall    Hook called when a tool is invoked: (name, label) => void
 * @param {Function} onToolDone   Hook called when a tool completes:  (name, label) => void
 * @returns {Promise<string>}     Final text response from the LLM
 */
async function agentLoop(userMessages, onToolCall = null, onToolDone = null) {
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...userMessages,
  ];

  for (let iter = 0; iter < 10; iter++) {
    const response = await defaultClient.chat(messages, tools.DEFINITIONS);
    const choice   = response.choices?.[0];

    if (!choice) throw new Error("Empty or malformed LLM response (no choices array)");

    const msg = choice.message;
    messages.push(msg);

    // No tool calls — this is the final text response
    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      return msg.content ?? "";
    }

    // Execute each tool call and feed results back
    for (const tc of msg.tool_calls) {
      const name = tc.function?.name ?? "";
      let   args = {};
      try { args = JSON.parse(tc.function?.arguments || "{}"); } catch {}

      const label = tools.LABELS[name] ?? name;

      if (onToolCall) onToolCall(name, label);
      console.log(`  [tool:${iter}] ${name}  ${JSON.stringify(args).slice(0, 100)}`);

      let result;
      try   { result = await tools.execute(name, args); }
      catch (e) { result = { error: e.message }; }

      if (onToolDone) onToolDone(name, label);

      messages.push({
        role        : "tool",
        tool_call_id: tc.id,
        content     : JSON.stringify(result),
      });
    }
  }

  return "Maximum iteration count reached. Please rephrase or simplify your question.";
}

module.exports = { agentLoop };
