# br-sample-lexilearn-grading

Sample source for a Bloody-Roar bug bounty. It holds the `src/` tree of LexiLearn at commit `8c3defad`, without database config, plus a Vitest manifest so the bounty runner can test it.

Tag `v1.0.0-bug` is the version with the bug: `gradingEngine.calculateBand` in `src/utils/grading.js` returns a band half a step too high for low Reading and Listening scores.
