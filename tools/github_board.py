"""Create or reconcile Cubbie3D's native GitHub project using the owner's gh session."""
import argparse
import json
import subprocess
import sys
from pathlib import Path

REPO = "datashi14/cubbie3d"
TITLE = "Cubbie3D development"


def gh(*args, as_json=True):
    result = subprocess.run(["gh", *args], text=True, stdout=subprocess.PIPE, check=True)
    return json.loads(result.stdout) if as_json else result.stdout


def all_rows(subcommand, key, *args):
    limit = 100
    while True:
        data = gh("project", subcommand, *args, "--format", "json", "--limit", str(limit))
        if len(data[key]) >= data["totalCount"] or len(data[key]) < limit:
            return data[key]
        limit = max(limit * 2, data["totalCount"])


def reconcile(repo, title, numbers):
    owner, _ = repo.split("/")
    # Check access and resolve every requested issue before creating anything.
    issues = [gh("issue", "view", str(n), "-R", repo, "--json", "url,state") for n in numbers]
    issue_states = {issue["url"]: issue["state"] for issue in issues}
    matches = [p for p in all_rows("list", "projects", "--owner", owner, "--closed") if p["title"] == title]
    if len(matches) > 1 or any(p["closed"] for p in matches):
        raise ValueError("An ambiguous or closed project uses this title. Choose another title or resolve the existing project.")
    project = matches[0] if matches else gh("project", "create", "--owner", owner, "--title", title, "--format", "json")
    number = str(project["number"])
    query = """query($id:ID!){node(id:$id){... on ProjectV2{
        repositories(first:100){nodes{nameWithOwner}}
        views(first:100){nodes{name layout}}
    }}}"""
    state = gh("api","graphql","-f","query="+query,"-f","id="+project["id"])["data"]["node"]
    if repo.casefold() not in {r["nameWithOwner"].casefold() for r in state["repositories"]["nodes"]}:
        gh("project", "link", number, "--owner", owner, "--repo", repo, as_json=False)
    existing = {item.get("content", {}).get("url"): item for item in all_rows("item-list", "items", number, "--owner", owner)}
    fields = all_rows("field-list", "fields", number, "--owner", owner)
    status = next((f for f in fields if f.get("name") == "Status"), None)
    options = {v["name"].casefold(): v["id"] for v in status.get("options", [])} if status else {}
    for url, issue_state in issue_states.items():
        item = existing.get(url) or gh("project", "item-add", number, "--owner", owner, "--url", url, "--format", "json")
        default_option = options.get("done" if issue_state == "CLOSED" else "todo")
        if default_option and not item.get("status"):
            gh("project", "item-edit", "--id", item["id"], "--project-id", project["id"],
               "--field-id", status["id"], "--single-select-option-id", default_option, as_json=False)
    if not any("BOARD" in v["layout"] for v in state["views"]["nodes"]):
        account = gh("api", "users/" + owner)
        owner_path = "orgs/" + owner if account["type"] == "Organization" else "users/" + str(account["id"])
        gh("api", "--method","POST",f"{owner_path}/projectsV2/{number}/views",
           "-H","X-GitHub-Api-Version: 2026-03-10","-f","name=Development board","-f","layout=board")
    return project["url"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo",default=REPO)
    parser.add_argument("--title",default=TITLE)
    areas = json.loads((Path(__file__).resolve().parents[1] / "docs/tasks.json").read_text())
    parser.add_argument("issues",type=int,nargs="*",default=[1, *(area["issue"] for area in areas)])
    args = parser.parse_args()
    try:
        print(reconcile(args.repo,args.title,args.issues))
    except FileNotFoundError:
        sys.exit("GitHub CLI (gh) is required. Sign in with project access before running this command.")
    except (ValueError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
