# Newsroom access

## Netlify Identity roles

In Netlify, open the Rundown Studio project and select Identity → Users. Edit the editor's account, enter `admin` under Roles, press Enter, review and save. Remove that role to return the user to Student. All signed-in accounts without the exact lowercase `admin` role are Students. No project environment variable is needed.

Role changes take effect on the next sign-in or session refresh. Sign out and back in to verify the role under Settings → Account. Use invite-only registration for a private newsroom.

Rundown Studio checks the authenticated Identity role on each request. The membership table tracks users who have signed in so editors can select writers. Its last observed role is used for the assignment menu only. Role management is available only through Netlify.

## Story permissions

- Admins manage the library, rundown structure, assignments, locks, workflow and production. Choose one or more signed-in members, including admins, from the writer picker in a row. Save assignments to grant each selected writer access. Removing a writer revokes their student editing access. Existing single-writer assignments remain valid. Use Lock or Unlock on that row.
- Students can read all scripts. They can edit writing fields and prompter scripts on their own unlocked assignments. Actual timing, approval, production actions and story ordering are reserved for admins.
- Locks protect story content even from administrators. Unlock and wait for the save before editing. Production can still record actual durations.
- If a save is rejected after access changes, the app restores the shared version and offers a JSON download of the blocked edits.

## Deployment check

Verify the migration, sign in with the configured admin and a separate student, then assign one story. Check that the student can save the script and another user can see it on the prompter. Lock the row and verify that the student can still read it but cannot write. Confirm unassigned rows remain read-only and that admin controls are unavailable to students.
