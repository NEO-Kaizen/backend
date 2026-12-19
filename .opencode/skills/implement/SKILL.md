---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

O tracker é o GitHub deste repositório; leia `docs/agents/issue-tracker.md`. Se o usuário passar uma referência de ticket, busque o ticket e sua spec, se houver, com `gh issue view <n> --comments` e informe o título antes de começar. Se a referência for ambígua, pergunte.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Once done, commit your work to the current branch.

Then call the Skill tool with "code-review" to review all commits made in this session. Commit any fixes on top.
