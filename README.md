# Oleriz

Website for Oleriz, a Lithuanian agency that runs Facebook ads and builds the
websites they lead to.

Live at **https://oleriz.lt/**, hosted on Cloudflare Pages (project `oleriz-webas`),
which rebuilds the site on every push to `main`. The old GitHub Pages workflow is
disabled in the Actions tab.

## Managing the site (no code)

1. Go to **[app.pagescms.org](https://app.pagescms.org)** and sign in with GitHub.
2. Open this repository.
3. Pick a screen, change the text, press save. The site updates itself within a
   few minutes.

| Screen | What you change there |
|---|---|
| **Website text** | Every word on the site, the test questions, the privacy policy, and the titles and descriptions Google shows |
| **Site settings** | Email, phone, company details, Google and Meta tracking IDs, site address |

If the site does not change after saving, open the project's **Deployments** in the
Cloudflare dashboard (Workers & Pages → oleriz-webas). A failed build means a field was
left empty or broken. The old version stays online until it
is fixed.

Layout, colours and animation are in code and are not edited here.

## Pages

| Page | Address |
|---|---|
| Homepage | `/` |
| Website test, the lead magnet. Can be used as a landing page for ads | `/testas.html` |
| Privacy policy, including cookies | `/privatumo-politika.html` |
| After the contact form | `/thanks.html` |

## Forms

Both forms are delivered by [FormSubmit](https://formsubmit.co) to the email in Site
settings. The first message triggers a confirmation email that must be accepted once.
Test results arrive with the subject “Svetainės testas”.

With a CRM form address in Site settings, both forms also send a copy to the CRM and the
privacy policy gains a section about it. The email does not depend on the CRM.

## Tracking and cookies

With no tracking IDs the site sets no analytics or advertising cookies and shows no
banner. Adding a Google Analytics or Meta Pixel ID in Site settings turns the banner
on and adds the matching text to the privacy policy. Nothing loads before a visitor
agrees. Both forms count as a lead.

## Files

| File | What it is |
|---|---|
| `content.lt.json`, `site.json` | Text and settings, edited through the CMS |
| `template*.html`, `partials/` | Page layouts and shared pieces |
| `styles.css`, `site.js` | Styling and animation |
| `foto/` | Hero photo (CC0, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Smiling_woman_with_a_phone_(Unsplash).jpg)) and the doughnuts, which were drawn for this site. Its sky was extended upward so the menu has room. The four massage pictures are from StockSnap (CC0). Photos can be swapped in Pages CMS |
| `vendor/` | GSAP, ScrollTrigger and SplitText (free GreenSock licence) |
| `fonts/` | Mona Sans (Open Font License) |
| `og.png` | Picture shown when the site is shared |
| `build.py` | Builds the pages, `sitemap.xml` and `robots.txt` on every deploy |
| `.pages.yml` | Defines the CMS screens. Keys must match the two JSON files |

## Working locally

```
python3 build.py
python3 -m http.server 8000   # then open http://localhost:8000
```
