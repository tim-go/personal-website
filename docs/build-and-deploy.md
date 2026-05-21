# Build And Deploy

Static personal website for `timgo.co.uk`.

## Prerequisites

- Node.js
- Firebase CLI
- Access to the Firebase/GCP project that owns the hosting site

Authenticate first:

```bash
firebase login
```

## Local Build

From the repository root:

```bash
npm run build
```

The generated static site is written to:

```text
dist/
```

Preview locally:

```bash
npm run dev
```

Open:

```text
http://127.0.0.1:5173/
```

## Firebase Hosting Setup

This site should be a separate Firebase Hosting site and custom domain, not a path on an existing Kinetiq Core site.

Recommended Firebase Hosting site id:

```text
timgo-co-uk
```

Create the Hosting site in the Kinetiq Core websites production project:

```bash
firebase hosting:sites:create timgo-co-uk \
  --project kinetiqcore-websites-prod
```

Bind the local hosting target used by `firebase.json`:

```bash
firebase target:apply hosting timgo timgo-co-uk \
  --project kinetiqcore-websites-prod
```

This writes the target mapping to `.firebaserc`. If committed later, check it contains no private data.

## Deploy

Build first:

```bash
npm run build
```

Deploy only this Hosting target:

```bash
firebase deploy --only hosting:timgo \
  --project kinetiqcore-websites-prod
```

## Custom Domain

In Firebase Console:

1. Open project `kinetiqcore-websites-prod`.
2. Go to Hosting.
3. Select site `timgo-co-uk`.
4. Add custom domain `timgo.co.uk`.
5. Add the DNS records Firebase provides at the domain registrar.
6. Wait for DNS verification and SSL provisioning.

## Privacy Check

Before deploying, run:

```bash
rg -n "tim\\.gost|07867|gmail|\\+44|cv@" dist src content
```

The command should return no matches.
