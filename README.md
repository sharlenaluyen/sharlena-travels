# Sharlena Travels

Landing page for [sharlenatravels.com](https://sharlenatravels.com), served via GitHub Pages.

## How it deploys

GitHub Pages is configured to build from the `main` branch. Every push to
`main` triggers a new Pages deployment automatically, no extra workflow
needed.

## Custom domain

The `CNAME` file in this repo tells GitHub Pages to serve this site at
`sharlenatravels.com`. At your domain registrar, set:

- Four `A` records on `@` (the apex/root domain) pointing to:
  `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
- A `CNAME` record on `www` pointing to `sharlenaluyen.github.io`
  (this is GitHub's Pages subdomain for this account, not a separate repo)

If DNS is managed through Cloudflare or another proxying provider, make sure
these records are set to "DNS only" (not proxied), or GitHub's domain health
check will fail even though the site may still load.

## Editing the site

The whole site is `index.html`, a single self-contained file. Edit it and
push to `main` to publish.
