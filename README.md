# timgo.co.uk

Static personal site for Tim Gudgeon-Osterritter.

## Local Build

```bash
npm install
npm run build
npm run dev
```

The generated site is written to `dist/`.

## Firebase Hosting

This repo is intended to deploy to a separate Firebase Hosting site and custom domain for `timgo.co.uk`.

Once the hosting site exists, deploy with the chosen Firebase project and site/target, for example:

```bash
npm run build
firebase deploy --only hosting --project kinetiqcore-websites-prod
```

If the Firebase project contains multiple hosting sites, bind a local target with `firebase target:apply hosting <target-name> <site-id>` and update the deploy command accordingly.
