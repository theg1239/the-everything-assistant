# Chat and tools

## One turn

`app/api/chat/route.ts`, with the steps in `app/api/chat/lib`.

1. Check the session, the message and the limit.
2. Save the question and an empty reply (`turn.ts`), so a reply that breaks can be asked for again.
3. Collect what the model needs: the latest 100 messages, saved notes, the student's saved records (`lib/campus/brief.ts`) and readable attachments.
4. Stream the answer. The model may take up to ten tool steps, and the last step must be words.
5. Save the text, the tool calls and the token count.

Guests go through `app/api/guest-chat/route.ts`. Their history stays in the browser, they get the public tools only (`lib/guest-tools.ts`), and nothing they say is saved until they sign in.

## Messages

The chat uses the AI SDK's own message shape everywhere. `lib/chat-message.ts` is the only file that translates to and from saved rows. Do it there and nowhere else.

## Models

`lib/model-registry.ts` has the defaults. The control room can change each one after a test call.

| Job                                 | Default                     |
| ----------------------------------- | --------------------------- |
| Chat, and guest chat                | `gpt-6.1-terra`             |
| Think harder                        | `gpt-6.2-sol`, medium       |
| Study hub pages                     | `claude-sonnet-5-6`, medium |
| Titles and autocomplete             | `gpt-6-luna`                |
| Suggestions, and picking a VTOP row | `gpt-6.1-terra`             |
| Embeddings                          | `text-embedding-3-large`    |

## Prompts

- `lib/prompts.ts` has the instructions for chat. The shared part comes first and is the same for everyone, so the provider can reuse it.
- `lib/tool-descriptions.ts` has every word the model reads about a tool. Change wording there, not in the tool.
- `lib/prompts/dream.ts` is for the study hub.

After changing a prompt, run a few evals. See [Scripts](scripts.md#evals).

## Tools

Defined in `lib/tools.ts` and the files it uses.

| Tool                                                       | Reads                                            | Guests |
| ---------------------------------------------------------- | ------------------------------------------------ | ------ |
| `knowledgeBase`                                            | The campus knowledge base                        | yes    |
| `studentExperience`                                        | What students say on their forum, as short notes | yes    |
| `getCampusInfo`                                            | Academic buildings, written in the tool          | yes    |
| `searchCourseCatalog`, `lookupCourseCode`, `getCourseInfo` | Course names and the sections on offer           | yes    |
| `planTimetable`                                            | The same sections, through the planner           | yes    |
| `getFacultyInfo`                                           | `public/faculty.json`                            | yes    |
| `getSyllabus`                                              | `public/syllabi.json`                            | yes    |
| `findPastPapers`                                           | Our archive and two other sites                  | yes    |
| `readDocuments`                                            | What is inside papers, syllabi and VTOP files    | yes    |
| `thinkFirst`                                               | Nothing. The rest of the reply thinks at medium  | yes    |
| `getMessMenu`                                              | The current menus                                | yes    |
| `getPlacementInfo`                                         | `public/placements`                              |        |
| `queryVTOP`, `getVTOPFiles`, `requestVTOP`, `continueVTOP` | VTOP, see [VTOP](vtop.md)                        |        |
| `saveMemory`, `forgetMemories`                             | Notes about the student                          |        |
| `calculate`, `countDays`                                   | Nothing. Exact sums and dates                    | yes    |
| `musicPlayer`                                              | Finds and plays songs                            |        |
| `webSearch`, `webExtract`                                  | The web, through Parallel                        |        |
| `submitFeedback`, `contributeKnowledge`                    | Opens a GitHub issue without the student's name  |        |

Guests can also use OpenAI's web search a few times a day, and `askToSignIn` shows a button when the answer needs their own records.

Students can add their own MCP servers in settings. Those run beside the built-in tools and can never replace one.

### Add a tool

1. Write its description in `lib/tool-descriptions.ts`.
2. Add it to `createVITTools`. Validate the input with Zod and return plain data. If a lookup can hang, wrap it in `limitedLookup`.
3. If guests may use it, add its name to `GUEST_TOOLS`.
4. If the result deserves a card, add one in `components/artifacts`.
5. Test it with a question a student would really ask, not with the tool's name.

## Tools for browser agents

A signed-in page also offers nine read-only tools to an agent in the student's own browser, through WebMCP. `lib/agent-tools.ts` lists them with the words that agent reads. Most of them are chat tools under a plainer name. `app/api/agent-tools/route.ts` lists and runs them, and `lib/browser-agent.ts` hands them to the browser. The reasons are in [ADR 0019](adr/0019-browser-agents.md).

To try one, start Chrome 149 or newer with `--enable-features=WebMCP`, sign in and run this in the console:

```js
const tools = await document.modelContext.getTools()
const records = tools.find(tool => tool.name === 'read_my_records')
await document.modelContext.executeTool(records, {})
```

Chrome’s developer tools also list them, in the WebMCP section of the Application panel.

## Files people attach

`app/api/files/upload/route.ts` accepts pictures, PDFs and `.docx`, up to 25 MB, and checks the contents rather than the name. Files are private. The model gets an address that works for a few minutes. Word files are read on the server and arrive as text and pictures (`lib/word-file.ts`).
