# Zoom Chat Analyser

A browser-only tool that reads Zoom **“Save Chat”** `.txt` files and tells you:

- what types of questions (queries) customers sent, and how many of each;
- in Mode 2, how many customer queries each host, co-host or panelist replied to, and how fast.

It handles a single session, or a 2-day or 4-day workshop with one file per day. It gives results per day **and** one merged report, which you can download as Excel (`.xlsx`) or CSV.

Every number can be traced back to a file and line number.

---

## Privacy: your data never leaves the browser

- Files are read on your computer with the browser's File API. There is no server and no upload.
- `index.html` sets a Content-Security-Policy with `connect-src 'none'`, which makes the browser block every network request from the page (fetch, XHR, WebSocket). No chat content can be sent anywhere, even by mistake.
- No analytics, no cookies, no web fonts.
- Only **settings** are saved in your browser's `localStorage`: categories, question words, the staff-name list, reply window, repeat setting and theme. Chat content and customer names are never stored. Ticking or unticking detected staff is kept in memory only.
- The only external files are two pinned libraries, loaded with Subresource Integrity hashes. If either CDN is unreachable, the app still works: CSV export keeps working, and the page tells you that Excel (or zip) export is unavailable.
  - SheetJS 0.20.3, for Excel export: `https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js`
  - JSZip 3.10.1, for “all CSVs” zip: `https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js`

---

## Files

| File | Purpose |
|---|---|
| `index.html` | The page: layout, CSP and library tags |
| `style.css` | “Modern classic” styling, light and dark themes |
| `app.js` | Parser, classification, reply matching, reconciliation checks, exports and UI |
| `tests/test.html` | Parser and logic tests. Open it in a browser to run them |
| `README.md` | This file |

There is no build step and no npm. All paths are relative, so it works at `https://<user>.github.io/<repo>/`.

---

## How to use it

### 1. Upload files
Drag `.txt` files onto the drop zone, or click **Choose files**. You can add them all at once or one at a time.

Each file becomes a card showing:

- the detected format, message count, line count, **unparsed lines** and time range;
- **Session label.** It defaults to `Day N` if the file name contains “Day 2”, “Day3” and so on. Otherwise it follows upload order (Day 1, Day 2…). You can edit it.
- **Session date.** Taken from a date in the file name if there is one. Otherwise it is the file's saved date, marked “please check”. Enter the real date from your Zoom report.
- **Start time** (optional). Used for the `minutes_from_start` column and the start marker on the timeline. You need it if a file uses elapsed timestamps.
- **Timestamps**: *Clock time* (normal Zoom saved chat) or *Elapsed since start* (cloud-recording chat files). This is detected automatically and you can change it.
- ↑ / ↓ to reorder sessions, ✕ to remove one.

If you upload the same file twice (same content, even under a different name), the app warns you and does not add it again.

### 2. Staff names: Mode 1 or Mode 2

**Mode 1, query analysis (leave the box empty).**
Attendees can only message *Hosts and panelists*. So anyone who sent even one message to *Everyone*, or a reply addressed to a named attendee, or a direct message to an attendee, or who has a “(Host)”, “(Co-host)” or “(Panelist)” suffix, must be staff. The **Detected likely staff** panel lists each such sender with the evidence. Ticked senders are excluded from customer counts. Untick anyone who is really a customer and the analysis re-runs. Bots such as the Fireflies.ai notetaker are excluded and listed separately.

**Mode 2, query + reply analysis (enter names, one per line).**
Matching ignores case, extra spaces, emojis and role suffixes. Under the box you see live which names were found and how many messages each sent (per day). Names that never appear are flagged as probable typos, with “Did you mean…” suggestions you can click. Senders who behave like staff but are not in your list stay in the detected panel. They are ticked by default, so they are never counted as customers, and you can add them to your list with one click.

Also in this step:

- **Reply window** (default 30 minutes): how long after a query a direct or mention reply can still count.
- **Collapse repeats** (default on, 5 minutes): if the same customer sends the same query text again within 5 minutes of the copy that was counted, the copy is shown as *Repeat (collapsed)* and not counted as a new query. Untick it to count every copy.

### 3. Categories
Categories are rule-based. Each one has a name and keywords, and its position in the list is its **priority**.

- A query goes to the **first** (highest) category that matches. Any other categories that match are listed in `secondary_categories`. The keyword that matched is recorded in `matched_keyword`.
- Matching runs on *normalised* text: lowercase, apostrophes, punctuation and emojis removed, 3+ repeated letters collapsed (“linkkk” becomes “link”).
- Keywords of **4 letters or fewer** match **whole words only**, so `pay` does not match “display”.
- Longer keywords match **from the start of a word**, so `record` matches “recording” and “recorded”.
- Put a keyword in **"double quotes"** to force a whole-word match for a long word. The defaults use `"break"` so it does not match “breakout”.
- Multi-word phrases work, for example `video milega` or `unable to join`.

You can add, rename, delete and reorder categories (↑ ↓), and edit keywords (comma-separated). Every change re-runs the analysis straight away, with no re-upload. Use **Export JSON** to save your categories, **Import JSON** to load them on another computer, and **Reset to defaults** to start over. The JSON format is:

```json
{ "categories": [ { "name": "Recording / Replay", "keywords": ["recording", "replay", "video milega"] } ],
  "questionWords": ["what", "how", "kab", "kobe"] }
```

**Other / Uncategorised** is the fixed fallback for queries that match no keyword. The **Uncategorised queries** panel in the results lists them with their most frequent words. Click a word to add it to a category of your choice.

#### How a customer message is classified (in this order)
1. A reaction → *Non-query: Reaction*.
2. No letters or digits (emoji or symbols only) → *Non-query: Emoji / symbols only*.
3. Made **only** of greeting, thanks or acknowledgement words (“hi sir”, “thank you so much”, “ok”, “yesss”) → *Greeting*, *Thanks / appreciation* or *Acknowledgement*. An acknowledgement that many people send at the same moment (see 7) becomes *Engagement reply*.
4. Appreciation (“superb explanation”) with no “?”, question word or request word → *Thanks / appreciation*.
5. Matches a category keyword → **Query** in that category.
6. Contains “?”, starts with a question word (what, how, when, where, why, which, who, can, could, will, would, should, is, are, do, does, kya, kab, kaise, kitna, kitne, kahan, kyun, kaun, ki, kobe, kivabe, keno, koto, kothay…), or contains a request word (please, pls, kindly, help, share, send, confirm, provide, chahiye, dijiye, bhejo, batao…) → **Query**, *Other / Uncategorised*.
7. The same short text (5 words or fewer, no “?”) from **5 or more different customers within ±3 minutes**, such as everyone typing “YES” or “10x” when the trainer asks, or words like “me”, “1”, “a” → *Engagement reply*.
8. Anything else → *Non-query: Other statement*.

Question words are editable in step 3. Request words are fixed in this version.

### 4. Results & export
- **Showing**: switch between *All sessions (merged)* and each single session.
- **Reconciliation banner.** Green means every check passed. Red names the failing check (see “Accuracy checks” below).
- **KPI tiles**: customer messages, queries, unique customers asking. In Mode 2 also: % of queries replied, median response time, and queries with no reply found.
- **Excluded from customer counts**: which staff and bots were excluded.
- **Query types** bar chart and **Non-query messages** table.
- **Per-session comparison**: category × session, counts and % (multi-day only).
- **Queries over time**: 5-minute buckets per session. Hover a bar, or use “Show as table”.
- **Staff performance** (Mode 2): queries replied, unique customers helped, median and average response time, replies by method, broadcasts, total messages.
- **Unanswered queries** (Mode 2), **Top askers**, **Uncategorised queries**.
- **Query log**: every customer message, with filters (session, type, category, replied, staff, search), sortable columns and pagination. Click a **line number** to see the original lines from the file and, for replied queries, the matched staff message and how it was matched.
- **Data quality** per file: total, blank and record lines, unparsed lines with their line numbers and reasons, reactions, system lines, warnings, and display names that were merged.

---

## How replies are matched (Mode 2)

For each customer query, these signals are tried in order. The one that matched is recorded in `match_method`.

1. **explicit**: a staff message whose `Replying to "…"` quote matches the start of the query text. Zoom truncates the quote, so a prefix match is used. If the quote matches messages from more than one customer, it is *not* counted and appears under Data quality.
2. **direct**: a staff message addressed to that customer within the reply window. In webinars this is `to <Name>, Hosts and panelists`; in meetings it is `to <Name>(Direct Message)`.
3. **mention**: a staff message to *Everyone*, within the window, that contains the customer's full display name, or their first name if no other customer in that session shares it.
4. **none**: *No reply found*.

Rules:

- A direct or mention reply closes **all** of that customer's open queries since the last staff reply to them, as long as each is within the window.
- Each query is credited **once**, to the first staff member who replied.
- A staff message to *Everyone* that names no customer with an open query is a **broadcast**, not a reply.
- A direct message from staff to another staff member is internal and never a reply.
- Response time = first reply time − query time, in seconds.
- Nothing else is treated as a reply.

---

## Single session vs multi-day

- Upload one file for one session, or 2–4 files (one per day) for a workshop. Upload order sets the session order, and you can change it.
- Every view has a per-session and an *All sessions (merged)* version.
- **The export is one merged report.** One workbook, or one zip of CSVs, covers all sessions. Sheets either carry a `session_label` column (Query_Log, Unanswered_Queries…) or have per-session columns next to an *All sessions* column (Summary, Category_Breakdown, Top_Customers). Staff_Performance has an *All sessions* row per staff member followed by one row per session.
- Customers are matched across days by **display name**, ignoring case, extra spaces, emojis and role suffixes. **Display names are not unique IDs.** Two different people called “Amit Kumar” are counted as one customer, and one person who renames themselves between days is counted as two. Names that were merged because they differ only in case or spacing are listed under Data quality.

---

## Reading the exports

File names: `zoom-chat-analysis_<session-labels>_<YYYY-MM-DD>.xlsx` (or `.zip`). Single-table CSVs add the table name, for example `…_Query_Log.csv`.

| Sheet | What it contains |
|---|---|
| **Summary** | Mode, settings, the session list (label, date, start time, file, format), key metrics per session and combined, every reconciliation check with PASS/FAIL, excluded senders, staff names not found, and notes |
| **Category_Breakdown** | Each category × each session (count and % of queries) plus *All sessions*; non-query types (% of customer messages); totals |
| **Query_Log** | One row per customer message (queries and non-queries) |
| **Staff_Performance** | Mode 2 only. Per staff member: queries replied, customers helped, median/average response (sec), replies by method, broadcasts, total messages |
| **Unanswered_Queries** | Mode 2 only. Queries with no reply found, with file and line |
| **Top_Customers** | Customers who asked at least one query: queries per session, totals, merged name spellings; replied/unanswered in Mode 2 |
| **Queries_Over_Time** | 5-minute buckets per session: queries and all customer messages |
| **Data_Quality** | Per-file line accounting, unparsed lines (line number, reason, text), warnings, merged display names |

**Query_Log columns:**
`session_label, session_date, source_file, line_number, time, customer_name, recipient, message, is_query, category, matched_keyword, secondary_categories`.
Mode 2 adds `replied, replied_by, reply_time, response_time_sec, match_method`.
These are always added at the end: `line_end` (last line of a multi-line message), `repeat_of_line` (for collapsed repeats, the line of the counted copy) and `minutes_from_start` (only if a start time was entered).

**CSV details:** UTF-8 with a BOM, so Excel shows emoji and Hindi or Bengali text correctly. Commas, quotes and newlines are escaped. Any text cell starting with `=`, `+`, `-` or `@` gets a leading apostrophe so Excel cannot run it as a formula. In the `.xlsx` file all text is stored as plain text cells (never formulas), so it needs no apostrophe.

---

## Accuracy checks

After every analysis the app checks the following. Results appear in the green or red banner and on the Summary sheet.

- per file: **non-blank lines = lines inside message records + unparsed lines**. Nothing is silently dropped.
- **records = customer + staff + system records**
- **customer messages = queries + non-queries**
- **sum of category counts = total queries**, and the sum of non-query types = total non-queries
- Mode 2: **replied + not replied = total queries**

Any mismatch shows a red banner naming the failing check.

## What the parser understands

- The current Zoom two-line format: `HH:MM:SS From <Name> to <Recipient>:` followed by tab-indented lines.
- The newer two-line format with a date before the time: `YYYY-MM-DD HH:MM:SS From <Name> to <Recipient>:`. The session date is then filled in automatically from the file, and a session that crosses midnight is placed on the right day from the dates themselves.
- The older single-line format: `HH:MM:SS<TAB> From  <Name>  to  <Recipient>:<TAB><text>`, including the very old form without a recipient.
- Cloud-recording chat files with elapsed time: `HH:MM:SS<TAB><Name>:<TAB><text>`.
- 12-hour times with AM/PM.
- Recipients: `Everyone`, `Hosts and panelists`, `<Name>, Hosts and panelists`, `<Name>(Direct Message)` / `(direct message)` / `(privately)`, `Me`, `All panelists and attendees`. Headers are parsed by anchoring on these phrases, so names may contain colons, “to”, “from”, brackets and emojis. If a header has more than one “ to ” and it is still ambiguous, the app resolves it using names seen elsewhere in the file and lists it under warnings.
- Multi-line messages, including Zoom's mix of CRLF, LF and lone-CR line breaks. Line numbers count all three, the same way Notepad and VS Code do.
- `Replying to "…"`, `Reacted to "…" with 👍`, `Removed a 👍 reaction from "…"`, “(edited)”, deleted-message markers and file-share lines.
- Notetaker bots (Fireflies.ai, Otter, Read.ai, Fathom, tl;dv…).
- A session that crosses midnight: when the time jumps back more than 6 hours, the date moves forward a day.
- UTF-8 (with or without a BOM) and UTF-16 files; files of about 50,000 lines parse in well under a second.

---

## Deploy to GitHub Pages

1. On GitHub, click **New repository**, name it (for example `zoom-chat-analyser`) and create it. It can be public or private (private Pages needs a paid plan).
2. Click **Add file → Upload files**. Upload `index.html`, `style.css`, `app.js`, `README.md` and the `tests` folder containing `test.html`, keeping the folder structure. Commit to the `main` branch. **Do not upload any chat `.txt` files.**
3. Go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to *Deploy from a branch*, **Branch** to `main` and **Folder** to `/ (root)`, then **Save**.
5. Wait a minute, then open the URL GitHub shows: `https://<your-user>.github.io/<repo>/`.
6. Optionally, open `https://<your-user>.github.io/<repo>/tests/test.html` to check that all tests pass.

To run it without hosting, open `index.html` directly in Chrome, Edge or Firefox.

## Running the tests

Open `tests/test.html` in a browser. It loads `../app.js` and runs 54 assertions: every header variant, multi-line messages, names with colons, “to” and emojis, reactions, “Replying to”, midnight crossover, CRLF and BOM, the classification rules, each reply-matching rule, Mode 1 staff detection, and CSV escaping and formula-injection protection. The page title shows PASS or FAIL. The fixtures copy the line structure of real Zoom exports, with every personal name replaced by an invented one.

---

## Known limitations

- **Display names are not unique IDs.** People with the same name are merged, and people who rename are split.
- **Classification is keyword-based, not AI.** It will miss queries phrased with no keyword, no “?”, no question word and no request word. Some keywords also mean different things in different courses. For example, “support” is a trading term, so the defaults only use phrases like “customer support”. Check the Uncategorised panel and the Query log, and tune keywords for your course.
- **A “direct” reply means staff wrote to that customer within the window, not that the answer was useful.** A template welcome message sent right after a question counts as a reply.
- **The “mention” rule needs a name in the message.** In the sample files, staff messages to Everyone were announcements, so almost no replies match by mention. A first name shared by several customers is never matched.
- **Explicit (“Replying to”) and reaction lines** did not appear in the sample files. They are parsed from Zoom's documented format and covered by synthetic tests, but have not been checked against a real export.
- **Staff detection in Mode 1** cannot spot a panelist who only ever wrote to *Hosts and panelists*, because those messages look exactly like attendee messages. Enter staff names (Mode 2) if that happens.
- **Messages to or from “Me”** depend on who saved the chat. If you saved it, add yourself to the staff list.
- **Times have no time zone.** Older Zoom files contain no date, so enter the session date yourself. Newer files with dated headers fill it in automatically.
- **Request words** (please, pls, help, share…) are fixed in this version. Question words and categories are editable.
