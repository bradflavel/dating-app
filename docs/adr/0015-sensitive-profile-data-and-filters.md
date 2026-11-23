# 0015. Deep profile fields and filters, including sensitive data

- **Status:** Accepted
- **Date:** 2026-11-23

## Context

Choosing a partner is a decision people are entitled to take their time over. A frequent frustration with existing apps is not being able to filter further. I want rich, structured profiles and filters: interests, personality, lifestyle, family plans, and values such as religion and politics.

Some of these fields are sensitive. Religion and political opinions (along with sexual orientation, health and ethnicity) are **"special category" personal data** under laws like the EU's GDPR, which require explicit consent and extra care. Some filters are also socially contentious. Ethnicity filters in particular have been criticised for enabling discrimination, and Grindr removed theirs in 2020.

## Options considered

1. **Minimal profiles and filters** (age, distance, gender). Simple, but it doesn't solve the problem.
2. **Free-text profiles** with keyword search. Flexible, but unreliable to filter and easy to game.
3. **Structured fields from fixed option lists**, with careful handling of sensitive ones.

## Decision

I chose structured fields:

- **Interests** from a fixed list (around 120), so filtering is reliable.
- **Personality** on an introvert–ambivert–extrovert scale.
- **Lifestyle:** drinking, smoking, exercise, diet, pets.
- **Family:** has kids, wants kids.
- **Values:** religion and politics.
- **Body type** as self-described categories (slim, athletic, average, curvy, a few extra kg), rather than weight. Height stays numeric.
- **No ethnicity field or filter.**

Rules that apply to all of them:

- **Every field is optional** and includes "Prefer not to say" where relevant.
- **Reciprocity:** you can only filter on a field you've answered yourself.
- **Dealbreakers vs preferences:** each filter can hide non-matches entirely (dealbreaker) or just sort better matches higher (preference).
- **Sensitive fields (religion, politics):**
  - collected only with explicit consent at onboarding, with a plain explanation of how they're used
  - a separate "show on my profile" control, so you can match on them without displaying them
  - deletable at any time

## Consequences

- Onboarding gets longer. I keep it progressive: the basics are required, everything else can be filled in later. Profile completion is encouraged, never forced.
- Sensitive fields need careful handling in code: no logging of their values, careful authorization (they're only visible where the user allowed), clear deletion, and a consent record. This is covered by the Phase 7 threat model.
- Filtering on many structured fields needs a schema that keeps two-way (mutual) queries fast ([ADR 0012](0012-discovery-without-hidden-ranking.md)). That's a Phase 3/4 design concern.
- Excluding ethnicity is a deliberate product-values decision, and I'm comfortable defending it.
