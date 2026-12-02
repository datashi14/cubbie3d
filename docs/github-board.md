# Development project on GitHub

The issue index and the areas in `docs/tasks.json` supply the default issue list. The board helper reuses an existing open project called **Cubbie3D development**, links it to **datashi14/cubbie3d**, adds missing issues, and creates a board view when needed. Open and closed issues enter Todo and Done when those status options exist. Reruns preserve manual status changes. The account running it must be able to manage projects on the repository owner's account.

```sh
gh auth status
gh auth refresh -s project
python3 tools/github_board.py
```

The command prints the project URL after reconciliation. Rerun after a partial failure. Use `--repo OWNER/REPO --title NAME` and explicit issue numbers for a fork. GitHub can restrict personal project view creation by token type. A GitHub CLI user login with project scope supports personal project management. [GitHub CLI project commands](https://cli.github.com/manual/gh_project) · [GitHub project views API](https://docs.github.com/en/rest/projects/views)
