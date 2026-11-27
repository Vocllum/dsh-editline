<p align="center"><img src="icon.svg" width="96" alt=""></p>

<h1 align="center">dsh-editline</h1>

<p align="center">English | <a href="README.zh.md">中文</a></p>

Edit a message you already sent, in place, the way ChatGPT does. The bubble turns into a text box; send it, and the same session regenerates from that message.

- Click the pencil under one of your own messages. The bubble becomes an input that matches the bubble style and grows with the text.
- **Cancel** or `Esc` leaves without touching the history. **Send** or `Ctrl/⌘ + Enter` submits. Sending the text unchanged answers that message again. The shortcut is ignored while an IME is composing.
- After you send, that message and everything after it leave the active context. The edited message and the new reply continue in the same session. The composer draft at the bottom is not touched.
- The turn list on the right, DSH's own or the one a theme draws, drops the removed turns too.
- Attachments on the original message are kept. The editor only changes text.
- If the request fails, your edited text stays in the box. If the history changed but saving was interrupted, you get a clear error and can retry with the same request.

That is all it does. There is no fork, no archive session, no version list, no retry button and no recall button.

## Install

Requires DSH `>=0.2.2-rc.3 <0.3.0` and Node 22.19 or newer. The package ships the built `client.js`, so nothing needs to be built at install time.

In DSH, open **Plugins**, choose **Add plugin**, and enter:

```
github:Vocllum/dsh-editline
```

Or from a terminal:

```sh
dsh plugin --profile web add "github:Vocllum/dsh-editline"
```

For DSH Desktop use `--profile desktop`: launch it once, quit it fully, run the command, then start it again. If your terminal has no `dsh`, install it from the app menu: **Manage dsh Command…**. Refresh the page after installing; if the pencil does not appear, restart DSH. Do not run it together with another plugin that replaces the user message bubble.

It also works in a WebUI opened over plain `http://`, such as a remote DSH shown through [dsh-portal](https://github.com/Vocllum/dsh-portal). Browsers only offer `crypto.randomUUID` and the clipboard API on secure pages (HTTPS or localhost), so the plugin falls back to `crypto.getRandomValues` for request ids and to a hidden text box for copying.

## How it works

The plugin exposes two calls through DSH's own remote layer: `editline/state` reads which messages can be edited, and `editline/mutate` performs the edit. It does not run a `/redo` command and does not write anything into the model prompt.

On Send, the host:

1. checks that the target is still your own message with the same text, and that the session can be saved;
2. cancels a reply that is still running and waits for it to stop;
3. appends one empty checkpoint message that replaces the target and everything after it in the active context, and carries the edited message;
4. queues the edited message as a follow-up, so it is delivered to the model in the normal way.

At the next request the checkpoint is folded into an empty developer message, so the model never sees it. The same request id is safe to repeat: it is delivered once.

## Limits

- DSH's append-only log keeps the original events. A removed message leaves the active context; it is not erased from disk.
- A message that was already compacted has no original context to replace, so its pencil is disabled.
- Subagent sessions are not editable.
- The package depends on DSH's session and agent interfaces. If those interfaces do not match, it refuses to edit and leaves the history unchanged. It was verified end to end on DSH 0.2.2-rc.3; the range is not a promise for later releases.
- Dropping removed turns from the turn list reads DSH's turn outline and chat view. If a later DSH changes those, the list goes back to showing the removed turns, and the conversation itself stays correct.
- It does not sync edits to external memory or note-taking plugins. Whatever such a plugin stored from the old message stays where it is.
- Button labels and error messages are Chinese only for now.

## Compatibility with earlier private builds

Checkpoints written by the earlier private builds (`plugin:dsh-message-actions`), older `/redo` cuts, and recall markers whose source name contains `retrace`, `message-recall` or `message-ops` are still recognised and hidden. The old `/redo` command lines are hidden in the page only; the log is not rewritten.

## Related work

Several DSH plugins edit messages; some fork a new session or bundle other features. The approach here (replace the target message and everything after it with one empty checkpoint, then queue the edited message as a follow-up) was informed by existing in-place editors, notably [dsh-annotation-rewind-scroll](https://github.com/liuming-dev/dsh-plugins/tree/main/annotation-rewind-scroll), which uses the same idea inside a larger plugin. dsh-editline is a separate implementation that does this one thing.

## Development

```sh
cd dsh-editline
npm install --ignore-scripts
npm run build   # rebuilds client.js from client-source.jsx
npm test
```

The tests use pinned DSH SDK packages, real React and an isolated DOM, with no live model. One group runs against DSH's native slot registry and renderer.

## License

MIT
