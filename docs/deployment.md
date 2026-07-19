# Deployment

## Source of truth

GitHub ([`neotanvir/bitoron`](https://github.com/neotanvir/bitoron)) is the
source of truth for this project. All changes should be committed and pushed
to the `main` branch there.

## Production target

[Hostinger Web Apps](https://www.hostinger.com/web-apps-hosting) is the
production deployment target.

## Current deployment method

GitHub integration (confirmed active, not manual ZIP upload). The Hostinger
Web App is connected directly to the `neotanvir/bitoron` repository and
rebuilds from the `main` branch — pushing to `main` is the deploy step.

On each build, Hostinger clones `main` into a build workspace, runs
`npm install` and `npm run build`, then promotes the output to the Node.js
app root, where it's served via Passenger (Node 22). No manual upload or
packaging step is involved. This was verified directly by diffing the
snapshot Hostinger last built from against the working copy on the hosting
account: the build snapshot only contained what had been pushed to `main`,
confirming GitHub — not the server filesystem — is the actual build source.

## Future deployment method

No change planned. GitHub integration is the intended long-term method; this
section previously described it as a future goal before it was confirmed
active.
