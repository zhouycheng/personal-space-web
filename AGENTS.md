# Personal Website Agent Instructions

## Project State

- The site is an Astro static build with a Node service for macOS foreground-app presence. The site entry points are the home, projects, and journal pages.
- README.md owns the repository overview and setup instructions. CHANGELOG.md owns dated release history.
- See docs/develop/deployment.md for the CI, container, and SSE proxy configuration.

## Working Rules

- Inspect the branch and working tree before editing, and preserve existing Git history and local user data.
- Keep credentials in the runtime environment. .env.example contains variable names and placeholders only.
- Do not commit, push, or deploy without an explicit request.
- Choose validation based on the changed behavior. For documentation-only changes, check content and links without running application builds or tests.
