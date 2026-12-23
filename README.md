# ajayclaugermany.github.io

The portfolio of the [AJayClauGermany](https://github.com/AJayClauGermany) organization, at
**<https://ajayclaugermany.github.io>**. Built with [microfolio](https://github.com/aker-dev/microfolio).

## It updates itself

The [deploy workflow](.github/workflows/deploy.yml) runs on every push to `main`, once a day, and from
the **Run workflow** button in the Actions tab. Each run reads the organization's **public** repositories
from GitHub, writes a page for each one, and publishes the result. Nothing it generates is committed.

| On the site               | Comes from                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| Title, text               | The README: its title, its intro, and sections such as Features and Status                 |
| Description               | The repository's description, or the first paragraph of the README                         |
| Picture                   | A screenshot of the live site, or the first picture in the README, or a card with the name |
| Live link                 | The repository's website field, or its GitHub Pages address, if it answers                 |
| Category                  | A GitHub topic, or the words in the name and description                                   |
| Tags                      | The main languages, and the GitHub topics                                                  |
| Featured on the home page | The GitHub topic `featured`, then the latest projects with a live site                     |

So a project is best improved in its own repository. Two topics have a special meaning there: `featured`
puts it on the home page and `portfolio-hide` keeps it off the site.

Everything else (categories, exclusions, corrections for one project) is in
[`portfolio.config.js`](portfolio.config.js). The home and about pages are in [`content/`](content).

If a run fails, the site stays as it was. GitHub pauses the daily run after 60 days without a commit in
this repository; one click in the Actions tab turns it back on.

## Working on it

Needs Node 22.13 or later and pnpm 11.22 or later.

```bash
pnpm install
pnpm exec playwright install chromium
GITHUB_TOKEN=$(gh auth token) pnpm sync
pnpm dev
```

`pnpm test` checks the sync, and `pnpm test:smoke` the site that `pnpm build` made.

## Updating microfolio

`pnpm update-microfolio` moves to the latest release and keeps the changes made here, which are: no map
page (nothing here has a location), and the "location" and "surface area" fields relabelled "Language" and
"License" in `src/lib/locales/en.json`, and a few styles for README text in `src/lib/theme.css`.

## License

This repository is under [CC0](LICENSE). The parts that come from microfolio are © AKER, under the
[MIT license](LICENSE-microfolio).
