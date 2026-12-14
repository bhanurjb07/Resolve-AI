# Decision log

The non-obvious decisions behind the Resolve AI Support Agent, and why each was made.

1. **Brand = SpotifyCares, not the biggest brand.** AmazonHelp and AppleSupport have more data. But a scan of all 2.8M tweets (`npm run analyze-brands`) showed SpotifyCares has the most useful *mix*: public, reusable fixes (troubleshooting steps, a help article for vanished downloads, licensing explanations) alongside account issues it always moves to DM (31% of replies). Without that mix the auto-vs-escalate decision is trivial. TMobileHelp and comcastcares move 72-82% of tweets to DM, and AmazonHelp mostly links a generic contact page.

2. **A "case" is the opening customer tweet plus the brand's first reply.** Follow-up tweets ("still not working") make no sense without context, and the task is to handle *incoming* messages. The rest of the thread (up to 8 turns) is kept only as context for the evidence panel.

3. **Train/test split by an md5 hash of the tweet id (5% test), done before anything else.** It's deterministic and needs no stored list. Test tweets are never embedded or indexed. `runAgent` also takes `excludeTweetId`, a second guard so a tweet can never retrieve itself.

4. **9 intents, defined by reading real tweets, with two marked "always escalate".** Billing and account access can't be resolved publicly on Twitter, so they skip automation regardless of evidence. The other 7 are left to the evidence. Downloads get their own intent because the brand has a dedicated fix for it (the "Downloads unexpectedly removed" article).

5. **The final decision is plain rules, not an LLM.** The LLM provides *signals* (intent, confidence, language, risk flags, "answerable from evidence"), and 7 named checks in `decision.js` make the call. Every decision can be explained, unit-tested, and replayed offline with different thresholds. The threshold sweep in the report would be impossible with an LLM deciding.

6. **The DM-rate check reuses the brand's own history as the policy.** If SpotifyCares moved most similar past tweets to DM, it needed to see the account, so a public auto-reply can't fix the issue either. This catches account-specific problems that the intent label alone misses (e.g. "Premium not active after paying").

7. **Similarity threshold 0.86, calibrated on training data only.** `gemini-embedding-001` scores almost everything 0.75-0.95. On 400 knowledge-base cases, a neighbour below ~0.84 shares the intent less than 50% of the time. At 0.86-0.88 it's 65%, and 74% above that. The threshold was fixed before the evaluation ran, so the test set didn't tune it. The report still shows a sweep, as a sensitivity check.

8. **Escalated tweets still get a draft.** The drafter always writes a reply. When the agent escalates, that draft becomes a suggestion for the human. It is usually the brand's own holding reply ("DM us your email"), so escalation saves agent time instead of being a dead end.

9. **Personal data is double-checked with a regex.** The model sometimes misses an email or phone number in a tweet. Posting a public reply to a tweet containing personal data is exactly what the brand avoided (it asked customers to delete those tweets), so a regex backs up the classifier.

10. **Gold labels judge the *right* action, not what the brand did.** SpotifyCares sometimes answered publicly where a DM was needed, and sometimes asked for a DM when a generic answer would do. Copying its behaviour would reward those inconsistencies, so the labels follow written guidelines. The real reply was used as a hint, not as the label.

11. **Gold set = the first 220 test-split tweets, no filtering.** The class balance stays natural (41% escalate), including messy non-English, vague and angry tweets. The 5 tweets skipped (listed in the file) were ones whose intent couldn't be decided from the text.

12. **Baselines picked to answer "is the LLM worth it?"** Trivial: majority intent, always escalate, and the DM holding template, which is how the brand handles 37% of tweets. Simple: keyword rules, and sending the top-1 retrieved reply unchanged. Plus an ablation: the same LLM and prompt without retrieval. Together they separate what retrieval adds from what the LLM adds.

13. **One judge call scores all 4 drafts, shuffled and unlabelled.** The judge can't learn which system is "ours", position bias averages out, and a tweet costs one judge call instead of four. The judge uses a different model (`gemini-3.5-flash-lite`) from the drafter (`gemini-3.1-flash-lite`) to reduce self-preference.

14. **The judge is checked against a blind human sample.** 40 drafts from 3 systems are shown in the UI with the system hidden, and the human uses the same rubric. The binary `acceptable` field is the main agreement metric (Cohen's kappa), because "would you send this?" is the question that matters and is easier to agree on than a 1-5 score.

15. **Free-tier constraints shaped the build.** Google closed `gemini-2.5-*` to new users, `gemini-3.6-flash` allows 20 requests a day, and embeddings allow 1,000 texts a day. So the knowledge base is 1,600 cases (not all 24k), chat uses the lite models, scripts resume after quota errors, and the embedded knowledge base plus all eval outputs are committed. Reproducing the headline numbers needs no API calls.
