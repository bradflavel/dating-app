# 0038. Gender details and any combination of genders

- **Status:** Accepted. Amends [0037](0037-preferences-and-search.md)
- **Date:** 2026-11-30

## Context

Since Phase 3 there have been three genders (Woman, Man, Non-binary) and three "Show me" choices: Women, Men or Everyone. Two gaps came up when I reviewed the app:

- **There's no way to say more.** A trans woman, or someone who's genderfluid, can only pick one of three words. Many want people to know before they match, both to be seen as they are and to avoid hostile reactions later.
- **"Show me" can't express common preferences.** A woman open to women and non-binary people, or a non-binary person open to men and non-binary people, has to choose "Everyone" and then pass on the rest. Under the two-way gender rule ([ADR 0037](0037-preferences-and-search.md)), that also shows her to men she isn't open to.

Gender information is sensitive. Being outed as trans can be dangerous, and filters on trans status get used both to exclude people and to single them out.

## Options considered

1. **Leave it as it is.** Simple, but it fails the people above.
2. **A long list of genders, all used for matching.** Each new gender would need its own matching rules. It also splits people into ever-smaller groups, and would let people filter on trans status.
3. **A free-text gender field.** Flexible, but it can't be matched on, it invites abuse, and it would need moderating.
4. **Keep three matching groups, add optional details, and allow any combination in "Show me".** Matching stays simple and predictable. Details are shown on the profile when someone adds them, and never used for matching or filtering.

## Decision

Option 4.

- **Matching uses three groups:** Woman, Man and Non-binary. A trans woman is a woman for matching, and a trans man is a man.
- **Optional details**, up to three, from a fixed list: Trans woman, Trans man, Transgender, Genderqueer, Genderfluid, Agender and Questioning. They're behind "Add more about your gender" on About you. Adding one is the choice to show it: it appears under the name on the profile. Taking it away removes it.
- **Details are never used for matching, filtering or sorting.** No filter exists for them, and none will be added. That stops both exclusion and targeting.
- **"I'm open to" takes any combination** of Women, Men and Non-binary people, in preferences and in searches. All three is shown as "Everyone". The two-way gender rule is unchanged: nobody is shown to people of a gender they aren't open to.
- **A fixed list, not free text,** so nothing needs moderating and labels are consistent. It sticks to widely used terms, like the major dating apps. I left out culture-specific identities such as takatāpui and fa'afafine: few people would use them, and they shouldn't be added without the communities they belong to.

**How it's built:** `gender_details` is a new enum array on profiles, empty by default. "Show me" values became the gender arrays they always stood for (`interested_in` and `search_genders` were already arrays), so no data migration was needed. Saved searches from before this change, which hold `showMe: "women"`, are converted when they're read. Report snapshots include the details as shown, so moderators see the same profile the reporter saw.

## Consequences

- **Nothing changes for existing people.** Their preferences and searches mean exactly what they did.
- **More precise preferences** mean fewer people shown to those who aren't open to them.
- **Being visible is a choice:** someone who doesn't want to share their trans status simply doesn't add a detail, and nothing in matching depends on it.
- **Adding a detail** means adding it to the enum and the list in `src/profile/options.ts`, through a migration. I'd review the list with people it describes before opening sign-ups.
- **Tests:** any combination works both ways, details never change who sees whom, details only appear when chosen, and old saved searches still work.
