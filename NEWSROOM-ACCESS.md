# Newsroom access

## First administrator

Set the Netlify environment variable `STUDIO_ADMIN_ID` to the intended editor's **Netlify Identity user ID**. Use the actual user ID, not their email or Netlify team ID. The variable must be available to Functions in the deployment context. Redeploy after changing it. The first admin can sign in and confirm their account under Settings → Account.

The account ID is visible under Settings → Account or on the waiting screen if the shared library is empty. The server compares this ID with the verified Identity session. Never choose an admin based on the first account to sign in.

The migration creates the membership table. Each signed-in user appears in Settings → Newsroom access after their first studio visit. Other accounts start as Student. An editor can promote another account to Admin or return it to Student. The configured administrator cannot be demoted through the app. Role changes use the database and take effect on the next sync. Use invite-only registration for a private newsroom.

## Story permissions

- Admins manage the library, rundown structure, assignments, locks, workflow and production. Choose a student from the writer menu in a row. Use Lock or Unlock on that row.
- Students can read all scripts. They can edit writing fields and prompter scripts on their own unlocked assignments. Actual timing, approval, production actions and story ordering are reserved for admins.
- Locks protect story content even from administrators. Unlock and wait for the save before editing. Production can still record actual durations.
- If a save is rejected after access changes, the app restores the shared version and offers a JSON download of the blocked edits.

## Deployment check

Verify the migration, sign in with the configured admin and a separate student, then assign one story. Check that the student can save the script and another user can see it on the prompter. Lock the row and verify that the student can still read it but cannot write. Confirm unassigned rows remain read-only and that admin controls are unavailable to students.
