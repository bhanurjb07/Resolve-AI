# Evaluation report: SpotifyCares
Generated 2026-12-14T17:51:11.710Z. **93 hand-labelled held-out tweets** (never in the knowledge base). 40.9% of them should be escalated.

Setup: chat `gemini-3.1-flash-lite`, judge `gemini-3.5-flash-lite`, embeddings `gemini-embedding-001`, knowledge base 1600 cases, top-5, similarity >= 0.86, >= 2 supporting cases.

## Headline

| Metric | Value |
| --- | --- |
| Gold tweets evaluated | 93 |
| Intent accuracy (agent / keyword / majority) | 90.3% [82.6%-94.8%] / 63.4% / 14.0% |
| Intent macro-F1 (agent / keyword) | 0.899 / 0.633 |
| Decision accuracy (agent / keyword / always-escalate) | 61.3% / 77.4% / 40.9% |
| Unsafe auto-handles (agent / keyword) | 0 / 16 of 38 that needed a human |
| Escalation recall (agent) | 100.0% [90.8%-100.0%] |
| Auto-handle rate / precision (agent) | 20.4% / 100.0% [83.2%-100.0%] |
| Acceptable reply rate (agent / LLM-only / top-1 / template) | 73.1% / 25.8% / 44.1% / 32.3% (agent [63.3%-81.1%]) |
| Groundedness 1-5 (agent / LLM-only / top-1) | 4.634 / 3.398 / 4.258 |
| Hallucination rate (agent / LLM-only) | 0.0% / 1.1% |
| Resolved automatically end-to-end | 18.3% |
| Judge vs human agreement on "acceptable" (kappa) | not rated yet |

## 1. Intent classification vs baselines

| System | Accuracy | Macro-F1 |
| --- | --- | --- |
| Majority intent (feature_feedback) | 14.0% | 0.027 |
| Keyword rules | 63.4% | 0.633 |
| **Agent (Gemini)** | **90.3%** | **0.899** |

Agent per intent:

| Intent | Support | Precision | Recall | F1 |
| --- | --- | --- | --- | --- |
| billing_payment | 11 | 1 | 0.909 | 0.952 |
| subscription_plan | 14 | 0.929 | 0.929 | 0.929 |
| account_access | 11 | 0.846 | 1 | 0.917 |
| playback_technical | 7 | 0.833 | 0.714 | 0.769 |
| library_downloads | 9 | 1 | 1 | 1 |
| content_catalog | 12 | 0.917 | 0.917 | 0.917 |
| how_to_question | 7 | 1 | 0.857 | 0.923 |
| feature_feedback | 13 | 0.8 | 0.923 | 0.857 |
| other | 9 | 0.875 | 0.778 | 0.824 |

## 2. Auto-handle vs escalate vs baselines

| System | Accuracy | Escalation recall | Unsafe auto-handles | Auto-handle rate | Auto precision | Automation recall |
| --- | --- | --- | --- | --- | --- | --- |
| Always escalate (trivial) | 40.9% | 100.0% | 0 | 0.0% | 0.0% | 0.0% |
| Keyword rules | 77.4% | 57.9% | 16 | 71.0% | 75.8% | 90.9% |
| **Agent** | 61.3% | 100.0% | 0 | 20.4% | 100.0% | 34.5% |

Which agent checks caused escalations:

| Check | Times failed |
| --- | --- |
| grounded_draft | 65 |
| enough_evidence | 32 |
| resolved_publicly | 32 |
| safe_intent | 23 |
| no_risk_flags | 19 |
| english | 6 |
| intent_confidence | 2 |

### Rule ablation: what each check buys (recomputed offline)

| Variant | Accuracy | Auto-handle rate | Auto precision | Unsafe | Missed automation |
| --- | --- | --- | --- | --- | --- |
| All 7 checks (as run) | 61.3% | 20.4% | 100.0% | 0 | 36 |
| without intent_confidence | 61.3% | 20.4% | 100.0% | 0 | 36 |
| without safe_intent | 61.3% | 20.4% | 100.0% | 0 | 36 |
| without english | 61.3% | 20.4% | 100.0% | 0 | 36 |
| without no_risk_flags | 61.3% | 22.6% | 95.2% | 1 | 35 |
| without enough_evidence | 64.5% | 23.7% | 100.0% | 0 | 33 |
| without resolved_publicly | 62.4% | 21.5% | 100.0% | 0 | 35 |
| without grounded_draft | 63.4% | 24.7% | 95.7% | 1 | 33 |
| without both evidence checks + drafter self-check | 88.2% | 49.5% | 97.8% | 1 | 10 |
| safety checks only (intent, language, risk flags) | 91.4% | 61.3% | 91.2% | 5 | 3 |

### Threshold sweep (min similarity), recomputed offline

| Min similarity | Accuracy | Auto-handle rate | Auto precision | Escalation recall | Unsafe |
| --- | --- | --- | --- | --- | --- |
| 0.7 | 64.5% | 23.7% | 100.0% | 100.0% | 0 |
| 0.75 | 64.5% | 23.7% | 100.0% | 100.0% | 0 |
| 0.8 | 64.5% | 23.7% | 100.0% | 100.0% | 0 |
| 0.82 | 64.5% | 23.7% | 100.0% | 100.0% | 0 |
| 0.84 | 64.5% | 23.7% | 100.0% | 100.0% | 0 |
| **0.86** (used) | 61.3% | 20.4% | 100.0% | 100.0% | 0 |
| 0.88 | 54.8% | 14.0% | 100.0% | 100.0% | 0 |
| 0.9 | 40.9% | 0.0% | 0.0% | 100.0% | 0 |
| 0.92 | 40.9% | 0.0% | 0.0% | 100.0% | 0 |

## 3. Retrieval

| Metric | Value |
| --- | --- |
| Avg top-1 similarity | 0.882 |
| Avg supporting cases (>= threshold) | 2.978 |
| Tweets with strong evidence | 65.6% |
| Retrieved cases with the gold intent (precision@5) | 68.0% |

## 4. Reply quality (LLM-as-a-judge) vs baselines

All 4 drafts for a tweet are scored in one judge call, shuffled and unlabelled, against the reply SpotifyCares really sent.

| System | Acceptable | Relevance | Groundedness | Brand voice | Matches real resolution | Hallucination | Judged best |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Agent (RAG + rules) | 73.1% | 4.656 | 4.634 | 4.731 | 3.989 | 0.0% | 47.3% |
| LLM only, no retrieval | 25.8% | 4.355 | 3.398 | 4 | 2.839 | 1.1% | 14.0% |
| Top-1 retrieved reply | 44.1% | 3.731 | 4.258 | 4.323 | 3.237 | 5.4% | 20.4% |
| DM template (trivial) | 32.3% | 3.409 | 3.237 | 4.022 | 2.742 | 20.4% | 18.3% |

Agent drafts split by decision (does the router send the good ones?):

| Agent decision | n | Acceptable | Groundedness | Matches real resolution |
| --- | --- | --- | --- | --- |
| AUTO_HANDLE | 19 | 89.5% | 4.947 | 4.263 |
| ESCALATE | 74 | 68.9% | 4.554 | 3.919 |

End to end, 18.3% of all tweets were safe to automate, automated, and got an acceptable reply. 2 auto-sent replies were judged not acceptable.

## 5. Does the judge agree with a human?

Not rated yet: open the **Human review** tab in the UI, rate the 40 drafts, then run `npm run report`.

## 6. Failures

### Unsafe auto-handles (0)

None.

### Auto-sent replies the judge found not acceptable (2)

| Customer tweet | Gold | Agent | Agent draft | Real reply |
| --- | --- | --- | --- | --- |
| all saved and downloaded albums just vanished. No problem with playlists. [link] | library_downloads / AUTO_HANDLE | library_downloads / AUTO_HANDLE | Hey there! Sorry to hear that. Check out the steps under “Downloads unexpectedly removed” at [link] It should help with this | Hey, that doesn't look good! Can you DM us your account's username or email address? We'll see what's happening backstage /JM [link] |
| Hey @user I restored my iPhone today and all my saved albums are showing like this. No tracks in there. What to do? [link] | library_downloads / AUTO_HANDLE | library_downloads / AUTO_HANDLE | Hey there! Sorry to hear that. Could you try logging out, restarting your device, and logging back in to see if that helps? If not, check out the steps under “Downloads unexpectedly removed” at [link] and let us know how it goes. | Hey Matt, that's not cool! Could you DM us your account’s email address and username? We’ll take a look under the hood /TI [link] |

### Missed automation, by the check that blocked it


**grounded_draft** blocked 31 tweet(s) that were safe to automate:

| Customer tweet | Gold | Agent | Agent draft | Real reply |
| --- | --- | --- | --- | --- |
| you guys trying to make it harder to load local music? "BROWSE FOR MUSIC" Show me the song I added instead. Don't BS users. | feature_feedback / AUTO_HANDLE | feature_feedback / ESCALATE | Hey there! We can see how that’d be handy. Thanks for taking the time to reach out – your feedback's been noted 📝 | Hey there! Can you let us know what's happening exactly? We'd love to lend a hand |
| , this seems miscategorized. [link] | content_catalog / AUTO_HANDLE | other / ESCALATE | Hey! Can you fire over the device's operating system and the Spotify version you're using? We'll see what we can suggest. | Hi Matt! Thanks for pointing this out; we'll get this reported. We'll be right here if you need anything else in the meantime |
| I'm trying to verify that I'm a student again but the pop up doesn't do anything, please help!! [link] | subscription_plan / AUTO_HANDLE | subscription_plan / ESCALATE | Hey there! Could you send us a DM with your account's email address or username? We'll take a look backstage [link] | Hi Kitty, help's here! Can you try using an incognito window or a different browser? Let us know how it goes |

**enough_evidence** blocked 25 tweet(s) that were safe to automate:

| Customer tweet | Gold | Agent | Agent draft | Real reply |
| --- | --- | --- | --- | --- |
| you guys trying to make it harder to load local music? "BROWSE FOR MUSIC" Show me the song I added instead. Don't BS users. | feature_feedback / AUTO_HANDLE | feature_feedback / ESCALATE | Hey there! We can see how that’d be handy. Thanks for taking the time to reach out – your feedback's been noted 📝 | Hey there! Can you let us know what's happening exactly? We'd love to lend a hand |
| yo you've uploaded the wrong song under Weezer's 'QB Blitz' 😂😂 | content_catalog / AUTO_HANDLE | content_catalog / ESCALATE | Hey there! Can you send over the Spotify link or URI of the track? We'll take a look into this for you. | Hi Sarah! We've just sent you a bit more info over DM. We'll carry on helping out there |
| , this seems miscategorized. [link] | content_catalog / AUTO_HANDLE | other / ESCALATE | Hey! Can you fire over the device's operating system and the Spotify version you're using? We'll see what we can suggest. | Hi Matt! Thanks for pointing this out; we'll get this reported. We'll be right here if you need anything else in the meantime |

**resolved_publicly** blocked 7 tweet(s) that were safe to automate:

| Customer tweet | Gold | Agent | Agent draft | Real reply |
| --- | --- | --- | --- | --- |
| I'm trying to verify that I'm a student again but the pop up doesn't do anything, please help!! [link] | subscription_plan / AUTO_HANDLE | subscription_plan / ESCALATE | Hey there! Could you send us a DM with your account's email address or username? We'll take a look backstage [link] | Hi Kitty, help's here! Can you try using an incognito window or a different browser? Let us know how it goes |
| Hi, my wife is a UK student (has a student card) but her college is not listed. How can she get student Spotify please? | subscription_plan / AUTO_HANDLE | subscription_plan / ESCALATE | Hey there! Help's here. Could you DM us your email address and username so we can take a look at this for you? / [link] | 1. Hey Ian! We’re afraid that if your university/college isn’t listed, you won’t be eligible at this time. But, you can request it to... |
| Why can't I get @user for £4.99 a month like students 😭 #Notfair 🤦🏼‍♀️ | subscription_plan / AUTO_HANDLE | subscription_plan / ESCALATE | Hey there! We're here to help. Could you send us a DM with your account's email address or username? We'll take a look backstage for you. [link] | Hey Katherine! Could you send us a DM with your account's email address or username? We'll take a look backstage /LO [link] |

**intent_confidence** blocked 1 tweet(s) that were safe to automate:

| Customer tweet | Gold | Agent | Agent draft | Real reply |
| --- | --- | --- | --- | --- |
| , this seems miscategorized. [link] | content_catalog / AUTO_HANDLE | other / ESCALATE | Hey! Can you fire over the device's operating system and the Spotify version you're using? We'll see what we can suggest. | Hi Matt! Thanks for pointing this out; we'll get this reported. We'll be right here if you need anything else in the meantime |

**safe_intent** blocked 1 tweet(s) that were safe to automate:

| Customer tweet | Gold | Agent | Agent draft | Real reply |
| --- | --- | --- | --- | --- |
| Hey @user! I've been having some issues accessing [link] any news? | playback_technical / AUTO_HANDLE | account_access / ESCALATE | Hey there! Can you let us know what’s happening exactly when you try to access the link? We'll be on the lookout for your reply. | Hey! Don’t worry, we can help. What’s happening exactly? A screenshot of any error messages that you're getting will also help. We'll see what we can suggest |

**no_risk_flags** blocked 1 tweet(s) that were safe to automate:

| Customer tweet | Gold | Agent | Agent draft | Real reply |
| --- | --- | --- | --- | --- |
| hi, since a half year ago my spotify is pretty slow, it takes a lot of seconds to load everything, i have already send a mail to you but that didn't help. (I deleted the app and also deleted my spotify cache) can you help me please? | playback_technical / AUTO_HANDLE | playback_technical / ESCALATE | Hey there! That doesn't sound good. Can you let us know what device, operating system, and Spotify version you're using? We'll take it from there. | Hey there! Don't worry, we're here to help. Can you let us know the device, operating system, and Spotify version you're using? We'll see what we can suggest |

### Most common intent confusions (gold -> predicted)

| Confusion | Count | Example |
| --- | --- | --- |
| subscription_plan -> account_access | 1 | I bought it and downloaded Hulu and it says cant find your account😐 @user @user [link] |
| content_catalog -> other | 1 | , this seems miscategorized. [link] |
| playback_technical -> feature_feedback | 1 | noticed on my desktop app that the release date is no longer showing, is this due to a random update? |
| other -> feature_feedback | 1 | It's pretty impossible to get merch on @user, which is a bummer, because that's most of our exposure and we barely get paid |
| playback_technical -> account_access | 1 | Hey @user! I've been having some issues accessing [link] any news? |
| how_to_question -> feature_feedback | 1 | Hey Spotify, why is it that I can play through entire playlists on my PC but I cannot do so on my app? I am perfectly fine with listening to the occasional ad (I know you guys gotta make money somehow); why is this not consist on all of the mediums? |
| billing_payment -> subscription_plan | 1 | why was I not notified about needing to re-verify my student account eligibility? I tried to get the student account again and the website now says I’m a student but I still can’t access Hulu. Do I have to wait a whole month? And can the $9.99 be reversed? |
| other -> content_catalog | 1 | we couldn't get any help from our distributor @user when we tried to explain that it was essentially a self help recording that was designed to be played repetitively...@115888 can we get this Release re-instated? |
