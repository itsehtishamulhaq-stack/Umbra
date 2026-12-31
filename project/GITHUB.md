# Optional GitHub setup

The submission includes the local repository history and work board. For the exam, the specification asks for a private repository. A public repository exposes the full source, name, roll number, report, supplied files and earlier commits. Choose the visibility carefully.

Use Git, Node.js 24 and GitHub CLI. Sign in with gh auth login and set up Git with gh auth setup-git. The CLI needs repository, workflow and project permissions. Check the active username with gh api user --jq .login. Replace USERNAME with that login. Run from the extracted ZIP.

To use an existing empty public repository named Umbra-241833, run this command.

    node project/publish.cjs --publish USERNAME public --existing

To create a new private repository and publish there, use this command instead.

    node project/publish.cjs --publish USERNAME private

For a new public repository replace private with public. The script checks the login and visibility before pushing the bundled branches. It creates five issues, a private project board and a pull request. It saves links in github-receipt.json. Keep that file locally. Review the feature branch before merging. If a repository already has a README or any commit, the empty-repository option stops to preserve existing work. Never force push over an existing branch.

The script uses the release bundle from the ZIP. Later local edits are excluded. Independent review and approvals must come from the reviewer and release manager. The included PR.md is a draft.
