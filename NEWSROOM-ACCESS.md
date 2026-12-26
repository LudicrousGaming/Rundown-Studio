# Newsroom access

## Netlify Identity roles

In Netlify, open the Rundown Studio project and select Identity → Users. Edit the person's account, enter a lowercase role under Roles, press Enter, review and save. The app uses the highest recognized role, so each person needs only one. Guests without a recognized role default to Student after signing in. Remove any higher roles when lowering access.

Role changes take effect at the next sign-in or session refresh. Sign out and back in to verify the effective role under Settings → Account. The app checks authenticated Identity claims on every request. The membership table is a roster, not the source of permissions.

## Stacked permissions

| Netlify role | Access |
| --- | --- |
| `student` | Read scripts, review production and use a personal prompter. Edit assigned unlocked rows and scripts. Send a draft for review. |
| `editor` | All Student access. Edit any unlocked story, assign writers, manage workflow and approvals, and lock or unlock stories. |
| `producer` | All Editor access. Create, rename and duplicate rundowns, use shared templates, manage stories and timing, and operate live production. |
| `admin` | All Producer access. Manage folders, delete rundowns, manage templates, and import or export data. |

Select one or more signed-in members in the row's writer picker. A student can edit only an assigned story. A lock protects story content for all roles. Unlock and wait for the save before editing. Producers can still record actual times for locked stories.

## Deployment check

Apply the database migration that extends the membership role constraint. Verify each role with a separate account. Confirm a student can submit a draft, an editor can approve and lock it, a producer can run the show, and an admin can manage templates. Check that a user with multiple roles receives the highest one.
