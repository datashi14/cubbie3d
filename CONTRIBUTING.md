# Contributing

1. Pick an unchecked item from [the feature tracker](docs/ROADMAP.md) or open an issue with the workflow, sample input and expected output.
2. Make the change in its owning module. All geometry uses millimetres. The designer uses cabinet-local coordinates. The optimizer uses sheet coordinates and rotates edge assignments with parts.
3. Add a targeted verification case. For a new AI tool, update the command registry, regenerate its schema with `node tools/edit-project.mjs schema > server/tool-schema.json`, and verify both a valid request and a rejected request.
4. Update `docs/tasks.json` and the affected workflow guide. Run `python3 tools/roadmap.py` followed by `python3 check.py`. For interface changes also run the optional browser checks.
5. Link the implementation issue in your pull request and describe what you verified, including physical shop checks when relevant.

Source code is licensed under [MIT](LICENSE). Use independently licensed assets and record their origin when adding them.
