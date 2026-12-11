# User guide

Scentrix helps you find a fragrance without an account. Everything below works anonymously in the browser.

## The journey

![Adaptive quiz: rate how a fragrance profile resonates on a 1–10 scale](assets/quiz-step.webp)

*The quiz: rate each profile Dislike (1–4), Neutral (5), or Love (6–10).*

![Personalized recommendation cards with fragrance names and notes](assets/recommendations.webp)

*After the quiz, recommendations arrive as cards with a note explaining each match.*

1. **Browse the catalog** — the home page shows fragrances you can search and filter. Open `/families` to browse by olfactory family (18 families, from Amber to Woody).
2. **Take the quiz** (`/quiz`) — rate a short set of seed fragrances on a 1–10 scale. The quiz is adaptive: it starts with 8 seeds spanning families, then may ask up to 3–5 more questions if your confidence band is medium/low, up to 16 total. You can rate quickly: **Dislike (1–4)**, **Neutral (5)**, or **Love (6–10)** — the buttons send 3, 5, and 9 respectively.
3. **See your recommendations** (`/recommendations`) — a state badge tells you which strategy produced the list (see below), and each card explains why it matched.
4. **Rate as you browse** — liking/disliking a recommendation card re-centres your profile and re-ranks the next list. Open any fragrance (`/fragrances/[id]`) for its full note pyramid (top / middle / base).

## What the state badge means

| Badge | Your situation | What you get |
|---|---|---|
| Anonymous (0) | You haven't rated anything yet | Most-rated fragrances overall (popularity) |
| Cold (1) | You took the quiz, or rated 1–2 fragrances | Closest matches in embedding space to your taste vector |
| Warm (2) | You rated 3+ fragrances *without* the quiz | Fragrances sharing notes/accords with what you liked |

Taking the quiz pins you to the Cold path regardless of later ratings — the quiz is treated as the strongest signal. If anything fails behind the scenes, you still get popular fragrances rather than an empty page.

## Good to know

- **No sign-up.** There is no login in the product flow; your ratings live in your browser session (Zustand store) and are sent with each guest-recommendation request.
- **Neutral ratings carry no signal.** Rating everything 5/10 gives the engine nothing to work with, so it falls back to popularity. Use Dislike/Love to teach it your taste.
- **First load may be slow on the live site.** The free-tier API sleeps when idle; the app retries automatically and shows a "Waking up the server" message. Locally this does not happen.
- **Quiz sessions expire after 30 minutes.** If you leave the quiz open longer, start a new one.

## Known limitations (honest list)

Recommendation quality has been evaluated **offline against a content oracle**, not with real users — there is no user-interaction history in this repository. See [ML & evaluation](ml-and-evaluation.md) for exactly what was measured and what it does (and does not) prove. The marketing copy in parts of the landing page still shows older, unverified figures; [Troubleshooting → Known limitations](troubleshooting.md#known-limitations) lists them so you are not misled.
