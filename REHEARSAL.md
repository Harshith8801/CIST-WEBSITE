# CIST demo: setup, rehearsal and presentation script

## 1. Setup (once, 5 minutes)
1. Extract this update over your existing `cist-site-v2` folder and choose **Replace**. Your faculty accounts and saved edits live in `server/data/` and are not touched.
2. Create a NEW Gemini key at aistudio.google.com (delete the old one, it was shown in a screenshot).
3. In the `server` folder, copy `.env.example` to `.env` and paste the key after `GEMINI_API_KEY=`.
   Optional second free AI that takes over if Gemini is slow: get a key at console.groq.com and put it after `GROQ_API_KEY=`.
4. Double-click **start.bat** (or run `node server/server.js`). The window must say `AI: Gemini` (or `Gemini > Groq`).
5. Open http://localhost:3000. Keep the black window open during the presentation.

## 2. Rehearsal checklist (do this tonight AND 30 minutes before)
- [ ] Home page opens, intro animation plays, no blank areas.
- [ ] Scroll to **CIST at a glance**: bars and donut fill in; numbers read 12 projects, 9 locations, 15 villages, 18,896 people.
- [ ] Click 2 project cards and 2 village cards: panels open.
- [ ] Chatbot bubble (bottom right): ask "What is CIST?", "Tell me about Tholkatta", "What courses are in 2nd year?".
- [ ] Open the Village data page: charts and village details load.
- [ ] Footer "Faculty login" (or /faculty.html): sign in, pick a project, write 3 lines, press **Polish with AI**, check the "Currently / new" view, press **Publish**, reload the home page, confirm the change.
- [ ] In the portal use **Restore a previous version** to undo your test edit.
- [ ] Change the faculty password once (card at the bottom of the portal).
- [ ] Turn Wi-Fi off for 10 seconds and ask the chatbot a question: it still answers from the site data. Turn Wi-Fi back on.
- [ ] Laptop: plugged in, brightness high, notifications off, browser zoom 100%, full screen (F11).

## 3. Presentation script (about 6 minutes)
1. **Home (30 s):** "CIST connects students and villagers to build technology for real problems." Let the intro animation play.
2. **CIST at a glance (90 s), this answers the chairman's question about visualised data:**
   - 12 deployed projects at 9 locations.
   - What the projects do: most are agriculture and post-harvest.
   - Villages by district: Moinabad 7, Kamareddy 5, Vikarabad 2, Suryapet 1.
   - 18,896 people in the 7 surveyed villages (Census 2011), 52.3% men and 47.7% women.
   - Survey progress: 5 of 7 villages done, 2 pending. Say this openly: it shows the data is honest.
3. **Projects and villages (60 s):** open one project and one village card.
4. **Village data page (60 s):** population comparison, household view, what villagers told us.
5. **Chatbot (45 s):** ask 2 questions. Mention it also answers in the visitor's language when AI is on.
6. **Faculty portal (90 s):** sign in, write 3 rough lines, polish, show the before/after, publish, reload the site. Then show **Restore previous version**: "any mistake can be undone in one click".

## 4. If something goes wrong
- **Chatbot or polish says the AI is busy:** the site never shows an error screen. Press the button once more.
- **Page looks stuck:** press Ctrl+Shift+R.
- **Server window closed:** double-click start.bat again, wait for "running", refresh.
- **Wrong edit published:** faculty portal, Restore a previous version.
- **No internet:** everything except real AI works (chatbot uses local answers, polish does a basic tidy-up).

## 5. Honest numbers (know these before questions)
- The 15-village network list and the 7 surveyed villages are two different lists, only a few names overlap. The dashboard says so.
- 2026 population figures are approximate estimates, not a count.
- Census figures are from 2011.
