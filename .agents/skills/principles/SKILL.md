---
name: principles
description: Review Avazal code for extensibility, coupling, and separation of responsibilities.
---

# Principles

- Put new behavior behind existing narrow interfaces when there are concrete variants. Wiring may change at the composition root; the orchestration should not need to know which implementation it gets.
- Keep the interface small enough that tests can substitute a concrete implementation without editing production services. Prefer a small refactor over a speculative framework.
