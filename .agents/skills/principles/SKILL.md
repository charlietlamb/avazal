---
name: principles
description: Review Avazal code for extensibility, coupling, and separation of responsibilities.
---

# Principles

- Add concrete variants as focused modules behind narrow, domain-specific interfaces. Only wiring at the composition root should change outside the new module, not the orchestration.
- Keep the interface small enough that tests can substitute a concrete implementation without editing production services. Prefer a small refactor until a second or third real use case justifies a framework. Do not hide unsupported behavior behind a speculative extension point.
