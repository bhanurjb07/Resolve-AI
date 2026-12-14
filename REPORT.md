# Resolve AI Support Agent: Report

> **Status of the numbers:** 93 of the 215 gold tweets have been evaluated so far. The run stopped at Gemini's free-tier daily limit (500 requests/day for `gemini-3.1-flash-lite`). `npm run eval` resumes it after the quota resets, and `npm run report` refreshes every number. The full tables are in [`backend/eval/results/report.md`](backend/eval/results/report.md).

## 1. Problem framing

**Brand: SpotifyCares.** Across 2.8M tweets it has 26,940 answered opening tweets. Its replies fall into two kinds that are easy to tell apart:
- **Public, reusable fixes:** "log out -> restart -> log in", the *"Downloads unexpectedly removed"* help article, licensing explanations for missing albums, "we'll pass your feedback on".
- **Account-specific issues:** billing, hacked accounts, Premium not activating. SpotifyCares always moves these to DM (37% of its replies).

That split is exactly the auto-handle vs escalate decision, which is why I chose this brand ([decision 1](DECISIONS.md)).

**What "good" means here**, in priority order:
1. **Never auto-send a public reply to a tweet that needs a human.** That includes billing disputes, hacked accounts, account-specific plan problems, non-English tweets, hostile tweets, and people chasing an existing ticket. A wrong public reply is visible to everyone and can't be taken back. So the key safety metric is **unsafe auto-handles**, not accuracy.
2. **When it does auto-reply, sound and act like SpotifyCares:** the same fix, the same help article, short and friendly, with no invented features, prices or promises. Measured with an LLM judge against the brand's **real** reply to the same tweet, plus a human check of the judge.
3. **Automate as much as possible without breaking 1.** Measured as auto-handle rate and "resolved automatically end-to-end" (safe, automated, and acceptable reply).
4. **Escalations must still help the human:** a stated reason plus a ready draft.

**What I chose not to build:**
- **Multi-turn handling.** Only the opening tweet is classified. Follow-ups ("still broken") need the thread state.
- **Action-taking** (refunds, account lookups). The agent only replies or routes. That is why anything account-specific escalates.
- **Fine-tuned models or a trained classifier.** 215 labels is enough to evaluate but not to train, and Banking77 is a different domain.
- **Full knowledge-base coverage.** I indexed 1,600 of 24,242 train cases (free-tier embedding quota). This matters, see failure mode 1.
- **Non-English support.** It's routed to a human, as SpotifyCares itself sends these to local-language email support.
- **Live Twitter integration, auth and queues.** Out of scope for proving the core works.

## 2. Golden evaluation set

- **215 hand-labelled real tweets** in [`goldLabels.json`](backend/eval/goldLabels.json). The file stores tweet ids and labels; the text is read from the dataset.
- **Sampling:**
  - SpotifyCares conversations are split by an md5 hash of the tweet id into train (95%) and test (5%, 1,301 tweets) *before* anything else. Test tweets are never embedded or indexed.
  - The gold set is the **first 220 test tweets in dataset order**, with no filtering by intent or difficulty. So it keeps the natural mix of vague, angry, non-English and multi-issue tweets.
  - 5 were skipped because the intent couldn't be decided from the text. Their ids are listed in the file.
- **Labels:**
  - Each tweet gets an intent (9 classes) and an action (AUTO_HANDLE / ESCALATE), following written guidelines stored in the file.
  - **The action is what *should* happen, not what the brand did.** The real reply was used only as a hint, because SpotifyCares itself is inconsistent (decision 10).
  - Result: 126 AUTO_HANDLE / 89 ESCALATE (41%). The smallest intents are `library_downloads` (14) and `how_to_question` (15).
- **Caveat:** there was a single annotator, who also designed the system. See section 6.

## 3. What is compared

| | Intent | Decision | Reply |
|---|---|---|---|
| **Trivial baseline** | majority intent in the knowledge base (`feature_feedback`) | always escalate | SpotifyCares' dominant pattern: a fixed "DM us your email" holding reply |
| **Simple baseline** | keyword rules | escalate on sensitive-keyword intent, anger words, DM follow-ups, < 5 words | top-1 retrieved past reply sent unchanged (retrieval, no LLM) |
| **Ablation** | - | - | same LLM and prompt, **no retrieval** |
| **Agent** | Gemini classifier | 7 named rule checks | Gemini draft grounded in supporting past cases |

**Reply quality** comes from one LLM-judge call per tweet (`gemini-3.5-flash-lite`, a different model from the drafter):
- The judge scores all 4 drafts, **shuffled and unlabelled**, against the real SpotifyCares reply and the retrieved evidence.
- Rubric: relevance, groundedness, brand voice and "matches real resolution" (each 1-5), plus hallucination (y/n) and **acceptable: "would a team lead send it as-is?"** (y/n).

**Judge vs human:** a blind sample of 40 drafts (16 agent, 12 LLM-only, 12 top-1) is rated by a human in the UI's *Human review* tab with the same rubric, and the report computes agreement (Cohen's kappa, Spearman rho).

## 4. Results (n = 93 so far, 95% Wilson intervals)

**Intent classification**

| System | Accuracy | Macro-F1 |
|---|---|---|
| Majority intent | 14.0% | 0.03 |
| Keyword rules | 63.4% | 0.63 |
| **Agent** | **90.3%** [82.6-94.8] | **0.90** |

Every intent's F1 is >= 0.77. The weakest is `playback_technical` at 0.77, because bug reports phrased as complaints get labelled `feature_feedback`.

**Auto-handle vs escalate** (38 of the 93 tweets needed a human)

| System | Accuracy | Unsafe auto-handles | Escalation recall | Auto-handle rate | Auto precision |
|---|---|---|---|---|---|
| Always escalate | 40.9% | 0 | 100% | 0% | - |
| Keyword rules | **77.4%** | **16** | 57.9% | 58% | 70% |
| **Agent** | 61.3% | **0** | **100%** [90.8-100] | 20.4% | **100%** [83.2-100] |

**Reply quality** (LLM judge, 93 tweets x 4 drafts)

| System | Acceptable | Groundedness | Matches real resolution | Hallucination | Judged best |
|---|---|---|---|---|---|
| **Agent** | **73.1%** [63.3-81.1] | **4.63** | **3.99** | **0.0%** | **47.3%** |
| LLM, no retrieval | 25.8% | 3.40 | 2.84 | 1.1% | 14.0% |
| Top-1 retrieved reply | 44.1% | 4.26 | 3.24 | 5.4% | 20.4% |
| DM template | 32.3% | 3.24 | 2.74 | 20.4% | 18.3% |

**Does routing pick the good drafts?** Yes. Agent drafts that were auto-handled were judged acceptable **89.5%** of the time; drafts that were escalated, 68.9%. End to end, **18.3%** of all tweets were safe to automate, automated, and got an acceptable reply.

**Judge vs human:** *pending the 40 human ratings* (see section 7). The numbers will appear in `report.md` after `npm run report`.

**Takeaways:**
- **Retrieval is what makes replies good:** acceptable rises from 26% without it to 73% with it.
- **The LLM is what makes intent good:** 90% against 63% for keyword rules.
- **The rules make it safe, but too cautious.** They produce zero unsafe sends, where the keyword rules made 16, but they miss about two-thirds of the tweets that could have been automated.

## 5. Failure analysis: top 5 failure modes

**1. Over-escalation from the evidence checks (the biggest cost).** 36 of the 55 automatable tweets were escalated.
- The rule ablation (offline, same data) shows why:

  | Variant | Accuracy | Auto rate | Auto precision | Unsafe |
  |---|---|---|---|---|
  | All 7 checks (as run) | 61.3% | 20.4% | 100% | 0 |
  | Without `enough_evidence` + `grounded_draft` | **88.2%** | **49.5%** | 97.8% | 1 |
  | Safety checks only | 91.4% | 61.3% | 91.2% | 5 |

- *Example:* "where the is 'Nostalgia, Ultra'?" gets the brand's exact licensing reply as its draft ("We'd love to have all of their stuff available, but we have some info about content here: [link]"), and the judge rates it acceptable. It's still escalated, because only 0 past cases are >= 0.86 similar.
- *Hypothesis:*
  - With only 1,600 of 24k cases indexed, the neighbourhood around a tweet is sparse, so ">= 2 cases above 0.86" often fails even for the most routine issues.
  - The drafter's self-check (`answerableFromEvidence`) is set to false whenever there are no supporting cases, so the two checks fail together.
  - The threshold was calibrated for "same intent", which is stricter than "same fix".

**2. The brand's own history is inconsistent, and the DM-rate check inherits that.**
- *Example:* "I'm trying to verify that I'm a student again but the pop up doesn't do anything". SpotifyCares' real reply here was a generic fix: "try an incognito window or a different browser". But in 5 of 5 similar past cases it asked for a DM, so `resolved_publicly` escalates.
- The same happens with "my wife's college is not listed": the real answer is a public policy ("not listed = not eligible").
- The check also does real work. It is what catches account-specific plan problems like "I already paid for premium but it's still in free trial" (4 of the 5 unsafe sends in the "safety checks only" variant are this type).
- *Hypothesis:* DM-rate is right as a *signal* but too blunt as a hard rule for `subscription_plan`, which mixes policy questions with account problems.

**3. Risk-flag false positives (rare, but each one costs a routine automation).**
- 19 tweets failed `no_risk_flags`: 7 `existing_case_follow_up`, 6 `payment_dispute`, 4 `account_security`, 2 `abusive_language`. 18 of the 19 really needed a human.
- The miss: "since a half year ago my spotify is pretty slow... I have already sent a mail to you but that didn't help (I deleted the app and cache)". It was flagged `existing_case_follow_up`, and that was its only failed check. The draft was perfect: it asked for device, OS and version, as the real reply did.
- Switching the flags off costs one unsafe send (ablation), so they earn their place.
- *Hypothesis:* "mentions a past email" is not the same as "chasing a ticket". The flag needs a narrower definition or few-shot examples.

**4. The auto-reply picks a different valid fix than the brand did, and the judge punishes it.** Only 2 of the 19 auto-sent replies were judged not acceptable, and both follow the same pattern.
- *Example:* "all saved and downloaded albums just vanished" got the "Downloads unexpectedly removed" article. That's a standard SpotifyCares fix and was used by all 5 retrieved cases. This time, though, the real reply asked for a DM, so the judge marked the draft not acceptable.
- *Hypothesis:* partly a judge bias toward the real reply (see section 6). Partly real: "albums vanished" vs "downloads vanished" can be an account issue, so the article isn't always the right fix.

**5. Intent boundary: complaints vs feature feedback.**
- 9 of the 93 intents are wrong. The most common confusion is a complaint about a bug or a UI change labelled `feature_feedback`. *Example:* "noticed on my desktop app that the release date is no longer showing" is gold `playback_technical`.
- Vague tweets drift between `other` and a real intent. *Example:* "It's pretty impossible to get merch on @user" is gold `other`, predicted `feature_feedback`.
- *Hypothesis:* the taxonomy is correct, but the prompt gives no tie-break rule ("if something *stopped working*, it's a bug"). These errors are mostly harmless for routing, because both intents are non-sensitive.

## 6. What is misleading about my headline number?

The headline is **"0 unsafe auto-handles, 100% auto-handle precision, 73% acceptable replies"**. Here is what it hides:

1. **"0 unsafe" is bought by automating only 20%.** A system that escalates everything also has zero unsafe sends. The 100% auto precision is **19 of 19** tweets, with a 95% interval of **83-100%**. One more mistake would move it by 5 points. And the keyword baseline has *higher* decision accuracy (77% vs 61%) because accuracy rewards automating. Neither number means much without the other.
2. **The labels and the rules come from the same person.** The gold guidelines say "billing and account access -> escalate", and the agent has a rule saying exactly that. Part of the 100% escalation recall is therefore true by construction, not learned. A second, independent annotator would give an honest agreement ceiling. I don't have one.
3. **The judge's "acceptable" is an LLM opinion anchored on one real reply.** It penalised a correct help-article reply because SpotifyCares happened to ask for a DM that time (failure 4). It also rated the fixed DM template as "hallucinating" 20% of the time, apparently reading "we'll take a look backstage" as a promise. The human agreement check is there to measure this, and until it's filled in, the reply-quality numbers are unvalidated.
4. **Groundedness favours copying.** The top-1 baseline sends a real brand reply, so it scores high on groundedness (4.26) even when it answers a different question (44% acceptable). "Grounded" is not the same as "correct".
5. **Small n and uneven intents.** At n = 93, per-intent F1 rests on 7-14 tweets each. The intent accuracy interval is 83-95%.
6. **The evaluation is kinder than production:**
   - The tweets are from 2017.
   - Only opening tweets are evaluated.
   - Non-English and vague tweets simply escalate, which counts as "correct" when the gold says escalate.
   - The best operating point in the ablation (88% accuracy) was **found after looking at the test results**. Adopting it without a fresh test set would overfit.

## 7. What I'd do with one more week

1. **Finish and harden the evaluation:**
   - Complete the remaining 122 gold tweets (quota permitting).
   - Get the 40 human ratings for judge agreement.
   - Add a **second annotator** on 100 gold tweets to measure label agreement (kappa) and give an honest ceiling for the decision numbers.
2. **Fix failure 1 properly:**
   - Index all 24k train cases.
   - Replace ">= 2 cases above 0.86" with a score that weights similarity by *reply agreement* (do the neighbours share the same fix?).
   - Pick the operating point on a **separate dev set** (e.g. 100 more labelled test-split tweets), then confirm once on the untouched gold set.
3. **Make DM-rate intent-aware:** combine it with the classifier's view of whether *this* customer's problem needs account access, instead of using the neighbours' rate alone.
4. **Tighten the prompts with few-shot examples:** the `existing_case_follow_up` flag, and the bug-vs-feedback tie-break (failures 3 and 5).
5. **Judge improvements:** show the judge 2-3 real brand replies to similar tweets as the reference, not just one, so a valid alternative fix isn't penalised. Calibrate the judge's `acceptable` threshold against the human ratings.
6. **Multi-turn:** use the stored threads to handle follow-ups, and measure "resolved without a human" over the whole conversation.
