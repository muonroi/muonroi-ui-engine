# Publishing guide

How the Muonroi UI Engine packages are published to npm and NuGet, and the
one-time account setup only the package owner can do. Both registries are
moving to **trusted publishing** (OIDC): GitHub Actions proves its identity
with a short-lived token, so no long-lived publish secret has to live in the
repository.

## What gets published

npm, via [`.github/workflows/publish-npm.yml`](../.github/workflows/publish-npm.yml)
(matrix, one job per package, versions already on npm are skipped):

| Package | Directory |
| --- | --- |
| `@muonroi/ui-engine-contract` | `packages/m-ui-engine-contract` |
| `@muonroi/ui-engine-client` | `packages/m-ui-engine-client` |
| `@muonroi/ui-engine-components` | `packages/m-ui-engine-components` |
| `@muonroi/ui-engine-core` | `packages/m-ui-engine-core` |
| `@muonroi/ui-engine-react` | `packages/m-ui-engine-react` |
| `@muonroi/ui-engine-angular` | `packages/m-ui-engine-angular` |
| `@muonroi/ui-engine-rule-components` | `packages/m-ui-engine-rule-components` |
| `@muonroi/ui-engine-signalr` | `packages/m-ui-engine-signalr` |
| `@muonroi/ui-engine-sync` | `packages/m-ui-engine-sync` |

NuGet, via [`.github/workflows/publish-nuget.yml`](../.github/workflows/publish-nuget.yml):

| Package | Project |
| --- | --- |
| `Muonroi.Ui.Engine.Mvc` | `src/Muonroi.Ui.Engine.Mvc/Muonroi.Ui.Engine.Mvc.csproj` |

The sample host (`samples/`) and the test project are never packed. The
version in each `package.json` / the csproj `<Version>` is the source of
truth; bump it in the release commit before publishing.

## npm: trusted publishing (OIDC)

### Where we are

The workflow supports both auth modes and **defaults to the existing
`NPM_TOKEN` secret**, so nothing breaks before the npmjs.com side is
configured:

- Manual run (`Actions -> Publish npm Packages -> Run workflow`): pick
  `auth=token` (default) or `auth=oidc`, optionally a single `package`, and
  `dry_run=true` to pack/verify without uploading.
- Tag push (`v*.*.*`): publishes all packages whose version is not on npm
  yet, using `token` unless the repository variable `NPM_PUBLISH_AUTH` is
  set to `oidc`.

In OIDC mode the workflow unsets `NODE_AUTH_TOKEN` and strips the
`_authToken` line that `actions/setup-node` writes to `.npmrc` before
publishing — any token value makes the npm CLI skip the OIDC exchange. The
tarball is packed with pnpm (so `workspace:` dependency ranges are rewritten
to real versions) and published with the npm CLI (Node 22 + npm 11; trusted
publishing needs Node >= 22.14 and npm >= 11.5.1). Provenance attestations
are requested explicitly and are also generated automatically under OIDC.

### One-time setup on npmjs.com (per package)

A trusted publisher is configured **per package**, and — important — **a new
configuration must complete its first successful publish within 2 days** or
it expires and has to be deleted and recreated. A publish only counts if a
new version actually uploads; the workflow skips versions that already exist
on npm. So configure a package only when you are ready to release a new
version of it within 2 days (or bump all nine packages in one release and
configure all nine the same day).

For each package you are about to release:

1. Sign in to [npmjs.com](https://www.npmjs.com) as the package owner and
   open the package page, e.g. `@muonroi/ui-engine-contract`.
2. Open **Settings** and find the **Trusted Publisher** section.
3. Under **Select your publisher**, click **GitHub Actions**.
4. Fill in exactly (case-sensitive, filename only — no path):
   - **Organization or user:** `muonroi`
   - **Repository:** `muonroi-ui-engine`
   - **Workflow filename:** `publish-npm.yml`
   - **Environment name:** leave empty (the workflow uses no GitHub
     environment)
   - **Allowed actions:** enable direct publishing with **`npm publish`**.
     New configurations default to stage-only (`npm stage publish`); this
     workflow publishes directly, so without this the OIDC publish is
     rejected. `npm dist-tag` is not required by the workflow.
5. Save. Repeat for the other packages in the same release.

Suggested order: validate with one actively released package first
(`@muonroi/ui-engine-contract`, then `@muonroi/ui-engine-client`, then
`@muonroi/ui-engine-components`), then the maintenance packages
(`core`, `react`, `angular`, `rule-components`, `signalr`, `sync`) at their
next release.

### First OIDC publish and verification

1. Bump the package version in the release commit and push to `main`
   (CI must be green).
2. Configure the trusted publisher on npmjs.com (above).
3. Run **Actions -> Publish npm Packages -> Run workflow** with
   `auth=oidc`, `package=<that package's directory>`, `dry_run=false`.
   (Or `package=all` when several packages have new versions and all of
   them are configured.)
4. Verify on npmjs.com: the new version exists and shows a provenance
   attestation linking back to `muonroi/muonroi-ui-engine` and the workflow
   run. That first successful publish validates the trusted publisher
   configuration permanently.

If the OIDC run fails, publishing is not broken: rerun with `auth=token`
(the `NPM_TOKEN` secret is untouched) and fix the trusted publisher fields
— usually a workflow filename typo, a non-empty environment, or the missing
`npm publish` allowed action.

### Finishing the migration (after all packages validate on OIDC)

1. GitHub repo **Settings -> Secrets and variables -> Actions ->
   Variables**: add `NPM_PUBLISH_AUTH` = `oidc`. Tag pushes now use OIDC;
   manual runs can still explicitly choose `token` as an emergency fallback.
2. On npmjs.com, per package: **Settings -> Publishing access -> Require
   two-factor authentication and disallow tokens**, then **Update Package
   Settings**. Trusted publishing keeps working; token publishing stops.
3. Delete the `NPM_TOKEN` repository secret and revoke the granular access
   token on npmjs.com. Do this only after step 1 has published successfully
   at least once — until then the token is the fallback, and bypass-2FA
   direct token publishing is being retired by npm (expected around
   January 2027), so do not leave the migration half-done past that.

## NuGet: trusted publishing (OIDC)

`publish-nuget.yml` tests the solution, packs `Muonroi.Ui.Engine.Mvc`
(including a `.snupkg` symbol package), uploads the artifact, exchanges the
GitHub OIDC token for a temporary nuget.org API key with `NuGet/login@v1`
(valid about one hour, requested immediately before pushing), and pushes
with `--skip-duplicate`. If the csproj version already exists on nuget.org,
the login/push steps are skipped. No long-lived `NUGET_API_KEY` secret is
needed or used.

### One-time setup (package owner)

1. Sign in to [nuget.org](https://www.nuget.org), open the username menu
   (top right) and choose **Trusted Publishing**.
2. Add a new trusted publishing policy:
   - **Policy owner:** the user (or organization) that owns
     `Muonroi.Ui.Engine.Mvc` on nuget.org.
   - **Repository Owner:** `muonroi`
   - **Repository:** `muonroi-ui-engine`
   - **Workflow File:** `publish-nuget.yml` (filename only, no path)
   - **Environment:** leave empty (the workflow uses no GitHub environment)
   - **Scopes / package pattern:** allow publishing new versions of
     `Muonroi.Ui.Engine.Mvc` (a glob such as `Muonroi.Ui.Engine.*` also
     covers future sibling packages; keep it as narrow as you are
     comfortable with).
3. In the GitHub repo, **Settings -> Secrets and variables -> Actions ->
   Variables**: add `NUGET_USER` = your nuget.org **profile name** (not
   your email address). It is public information, so a variable is fine; a
   secret with the same name also works. The workflow fails fast with
   instructions if it is missing.

Note: for private repositories a new policy starts as temporarily active
for 7 days and becomes permanent after the first successful publish. This
repository is public, but still do the first publish promptly after
creating the policy.

### Publishing a release

1. Bump `<Version>` in
   `src/Muonroi.Ui.Engine.Mvc/Muonroi.Ui.Engine.Mvc.csproj` and push to
   `main` (CI green). Optionally verify the pack first: run
   **Actions -> Publish NuGet Package** with `dry_run=true` — it tests,
   packs and uploads the `.nupkg` as a workflow artifact without pushing.
2. Publish either way:
   - Manual: **Actions -> Publish NuGet Package -> Run workflow** with
     `dry_run=false`, or
   - Tag: push `nuget-v<version>` (e.g. `nuget-v0.2.0`). The workflow
     refuses to publish if the tag version does not match the csproj.
3. Verify on nuget.org that the new `Muonroi.Ui.Engine.Mvc` version is
   listed (indexing can take a few minutes) and that
   `dotnet add package Muonroi.Ui.Engine.Mvc` restores in a scratch project.
   Its `Muonroi.*.Abstractions` dependencies are already on nuget.org.

### If trusted publishing is unavailable

Only if the Trusted Publishing page is not available on the account, fall
back to a short-lived API key: create a nuget.org API key scoped to **Push**
for `Muonroi.Ui.Engine.Mvc` with the shortest expiry offered, store it as
the `NUGET_API_KEY` repository secret, and temporarily replace the
`NuGet/login` step output with that secret in the push step. Prefer
returning to OIDC: long-lived keys are being phased out by nuget.org.

## References

- npm trusted publishers: <https://docs.npmjs.com/trusted-publishers/>
- NuGet trusted publishing:
  <https://learn.microsoft.com/nuget/nuget-org/trusted-publishing>
