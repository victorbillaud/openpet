# Research chat

Ask Claude a question and watch the silent fox work while Firecrawl searches the web. Use a browser with WebGPU to see the fox. If WebGPU is unavailable, the demo shows the canvas face.

1. From the repository root, run `pnpm install --frozen-lockfile`.
2. Create `demos/agent/.env` and fill in both keys. Git ignores this file.

   ```dotenv
   ANTHROPIC_API_KEY=
   FIRECRAWL_API_KEY=
   ```

3. Run `pnpm demo:agent` and open the address it prints.
4. Ask "What changed in Firefox 140?" Expand a tool call to see its query or URL. Expand **Sources** to open the pages Firecrawl returned.

Press **Stop** to interrupt the answer. Follow-ups send earlier completed questions and replies to Claude again. Reload the page to clear the conversation.

The demo uses your Anthropic and Firecrawl accounts. Keep the server local. Claude can use the tools on your Firecrawl server without asking for approval.
