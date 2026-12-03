# Citizenship tutor content pack

Snapshot: December 3, 2026. Start with the accompanying research guide for the process, legal cautions, and teaching plan. These JSON files contain study data, not a trained model, production grading service, immigration application, or readiness prediction.

| File | Purpose |
|---|---|
| `civics-2025.json` | All 128 official IDs with published answer bullets, suggested spoken responses, question-level provenance, dynamic lookups and conditional examples. |
| `civics-2008.json` | All 100 IDs in the older track; keep this separate. Identical numbers across tracks do not identify the same question. |
| `english-vocabulary.json` | Full official reading and writing lists in their respective categories, plus original examples for both skills. A multiword phrase or a slash group is one listed entry, not one single word. |
| `interview-scenes.json` | 37 original or form-based listening, repair, command, and personal-answer scenes. These are sample interactions, not an exhaustive N-400 script. Each carries its source for the underlying concept. |

## Import and score

- **Routing:** For an ordinary applicant filing on/after October 20, 2025, load 2025; before that, load 2008. If filing date is unknown, ask rather than assigning a version based on interview date. The 65/20 subset is a different eligibility pathway, not a shortcut for this learner ([USCIS testing policy](https://www.uscis.gov/policy-manual/volume-12-part-e-chapter-2)).
- **Official versus derived:** In a civics record, `question` and `official_answers` represent source wording and bullet choices. `answers` contains study answer choices; `sample_answers` presents one coherent spoken response, possibly in multiple pieces. Parenthetical text, brackets, acceptable alternatives, and instructions to look something up are not all words to recite. `required_count` means distinct required concepts and `answer_mode` distinguishes a complete composite answer from choosing multiple separate choices.
- **Changing answers:** A non-null `dynamic` is a maintenance signal, not lifetime truth. Empty answers on a geographic item are intentional; obtain the answer for the applicant's home on the interview date. Keep the date, jurisdiction, official lookup and verification provenance; do not infer a representative from a city name. Ask the learner to use the [House finder](https://www.house.gov/representatives/find-your-representative) privately, then enter only the answer for practice. Follow [USCIS test updates](https://www.uscis.gov/citizenship/testupdates).
- **Mock vs. diagnostic:** Civics mock picks distinct items and stops at 12 correct or nine incorrect for 2025 (six or five for 2008). A mock cannot be graded complete if an unresolved local question has no verified key. A separate diagnostic may deliberately run all 20 or ten items, labeled as practice. Consult the [USCIS testing policy](https://www.uscis.gov/policy-manual/volume-12-part-e-chapter-2).
- **Learner truth:** `expected_response_type` in the interview scenes is not a correct personal answer. The `learner_initiates` mode gives a possible repair phrase, not wording the officer speaks. Do not speak a suggested yes or no for a personal, oath, criminal-history, or tax question. Do not infer credibility, legal eligibility, or disability from audio or hesitation.
- **Privacy and safety:** Do not import unredacted N-400s, certificates, tax documents, or voiceprints by default. Keep the avatar clearly unofficial and allow “not sure; ask a human.” Use the [USCIS scoring guidelines](https://www.uscis.gov/sites/default/files/document/guides/Test_Scoring_Guidelines.pdf) for rubrics and human review where automated recognition is uncertain.
