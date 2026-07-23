# Web Information Architecture (Historical Design Record)

This document records the planning intent that preceded the current React Web
application. Its old route proposals, temporary component names, and migration
states are not an operating contract.

The implemented information architecture now follows these stable boundaries:

- `/app/workspace` — professional projects, tasks, activities, matrix,
  timeboxing, and reports
- `/app/ardspace` — personal projects, tasks, activities, matrix, timeboxing,
  and reports
- `/app/finance` — accounts, transactions, reimbursements, categories, import,
  and reports
- `/app/ardnotes` — internal note authoring and native GitHub Contents API publishing
- `/app/areas-routines` — areas, routines, and playbooks
- `/app/search`, `/app/worknowledge`, `/app/tools`, `/app/settings`, and
  `/app/backup` — supporting management modules

Workspace and Ardspace share backend entity types while preserving module
meaning in queries, categories, and routes. Web remains the dense management
client; Android remains the daily execution client.

Use these maintained sources for exact behavior:

- [Current web state](CURRENT_STATE.md)
- [Web architecture](WEB_ARCHITECTURE.md)
- [Repository structure](../repository/REPOSITORY_STRUCTURE.md)
- [Android current state](../android/CURRENT_STATE.md)
