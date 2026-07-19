# Deployment

## Source of truth

GitHub ([`neotanvir/bitoron`](https://github.com/neotanvir/bitoron)) is the
source of truth for this project. All changes should be committed and pushed
to the `main` branch there.

## Production target

[Hostinger Web Apps](https://www.hostinger.com/web-apps-hosting) is the
production deployment target.

## Current deployment method

Manual ZIP upload. Changes must be manually packaged and uploaded through
hPanel until GitHub integration is configured.

## Future deployment method

GitHub integration: Hostinger Web Apps will connect directly to the
`neotanvir/bitoron` repository and automatically redeploy on every push to
`main`, removing the need for manual ZIP uploads.
