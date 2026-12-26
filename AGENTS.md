# Rundown Studio release conventions

For every user-facing release, update the version displayed in **Settings → About** in `index.html` in the same pull request as the change. Check the current version on the target branch before choosing the next one.

- Use `Vmajor.minor.patch` with an uppercase V, for example `V1.10.0`.
- Increase the patch number for fixes and small refinements, for example `V1.10.1`.
- Increase the minor number and reset the patch number to zero for new features, for example `V1.11.0`.
- Increase the major number and reset both lower numbers for a breaking release, for example `V2.0.0`.
- Follow an explicitly requested version when supplied. For a group of changes, use the highest applicable increment once.
- Name the pull request `Vmajor.minor.patch — Short description of the change` and use the same version in the release notes. Keep the version out of the main studio header.
- Before submitting, verify that the About page and pull request title agree. Historical comments may retain the version when a feature landed.
