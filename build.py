#!/usr/bin/env python3
"""Build the site from its templates and wording.

    python3 build.py

Reads:
    site.json          shared settings (site address, email, phone)
    content.lt.json    all wording
    template*.html     page layouts, with shared pieces in partials/

Writes:
    index.html  testas.html  privatumo-politika.html  thanks.html
    sitemap.xml  robots.txt
"""
import hashlib
import html
import io
import json
import re

LANG = "lt"
CONTENT = "content.lt.json"

PAGES = [
    {"template": "template.html", "out": "index.html",
     "title": "meta.title", "description": "meta.description"},
    {"template": "template-test.html", "out": "testas.html",
     "title": "meta.test_title", "description": "meta.test_description"},
    {"template": "template-privacy.html", "out": "privatumo-politika.html",
     "title": "meta.privacy_title", "description": "meta.privacy_description"},
    {"template": "template-thanks.html", "out": "thanks.html",
     "title": "meta.thanks_title", "description": "meta.thanks_description",
     "noindex": True},
]

BLOCK_OPEN = re.compile(r'^[ \t]*\{\{([#^])\s*([\w.]+)\s*\}\}[ \t]*$')
BLOCK_CLOSE = re.compile(r'^[ \t]*\{\{/\s*([\w.]+)\s*\}\}[ \t]*$')
VAR = re.compile(r'\{\{\s*([\w.]+|\.)\s*\}\}')
INCLUDE = re.compile(r'^([ \t]*)\{\{>\s*([\w./-]+)\s*\}\}[ \t]*$', re.M)

_MISSING = object()


def lookup(stack, key, default=_MISSING):
    if key == '.':
        return stack[-1]
    parts = key.split('.')
    for scope in reversed(stack):
        cur = scope
        for p in parts:
            if isinstance(cur, dict) and p in cur:
                cur = cur[p]
            elif isinstance(cur, list) and p.isdigit() and int(p) < len(cur):
                cur = cur[int(p)]
            else:
                cur = None
                break
        if cur is not None:
            return cur
    if default is _MISSING:
        raise KeyError("no value for {{%s}}" % key)
    return default


def render(lines, stack, out):
    i = 0
    while i < len(lines):
        m = BLOCK_OPEN.match(lines[i])
        if not m:
            out.append(VAR.sub(
                lambda mo: html.escape(str(lookup(stack, mo.group(1))), quote=True),
                lines[i]))
            i += 1
            continue

        kind, key = m.group(1), m.group(2)
        depth, j = 1, i + 1
        while j < len(lines):
            o = BLOCK_OPEN.match(lines[j])
            if o and o.group(2) == key:
                depth += 1
            c = BLOCK_CLOSE.match(lines[j])
            if c and c.group(1) == key:
                depth -= 1
                if depth == 0:
                    break
            j += 1
        else:
            raise SyntaxError("{{%s%s}} is never closed" % (kind, key))

        body = lines[i + 1:j]
        value = lookup(stack, key, default=None)
        if kind == '^':
            if not value:
                render(body, stack, out)
        else:
            for item in (value if isinstance(value, list) else [value] if value else []):
                render(body, stack + [item], out)
        i = j + 1


def expand_includes(text, depth=0):
    """Replace {{> partials/x.html }} with that file, keeping the indentation."""
    if depth > 10:
        raise SyntaxError("includes nested too deeply - is a partial including itself?")

    def one(m):
        indent, name = m.group(1), m.group(2)
        try:
            body = io.open(name, encoding='utf-8').read()
        except IOError:
            raise SyntaxError("{{> %s }} - no such file" % name)
        body = expand_includes(body.rstrip("\n"), depth + 1)
        return "\n".join(indent + line if line.strip() else line
                         for line in body.split("\n"))

    return INCLUDE.sub(one, text)


def load(path):
    return json.load(io.open(path, encoding='utf-8'))


def asset_version(path):
    """Short content hash, appended to asset links so a browser can never
    serve a stale stylesheet or script after a deploy."""
    h = hashlib.sha256(io.open(path, 'rb').read()).hexdigest()
    return h[:10]


def paths_for(page, site_url):
    """Links out of this page, plus absolute URLs for SEO tags."""
    def abs_url(out):
        return site_url + ("" if out == "index.html" else out)

    return {
        "home": "./",
        # bare "#kontaktai" on the homepage; "./#kontaktai" from other pages
        "home_anchor": "" if page["out"] == "index.html" else "./",
        "styles": "styles.css?v=" + asset_version("styles.css"),
        "site_js": "site.js?v=" + asset_version("site.js"),
        "privacy": "privatumo-politika.html",
        "test": "testas.html",
        "is_test": page["out"] == "testas.html",
        "og_image": site_url + "og.png",
        "lang": LANG,
        "url_self": abs_url(page["out"]),
        "url_thanks": abs_url("thanks.html"),
    }


def business_data(site, content, site_url):
    """Facts about the company in the format search engines read."""
    data = {
        "@context": "https://schema.org",
        "@type": "ProfessionalService",
        "name": site.get("company_name") or "Oleriz",
        "url": site_url,
        "image": site_url + "og.png",
        "description": content["meta"]["description"],
        "email": site["email"],
        "telephone": site["phone_link"],
        "areaServed": "LT",
        "knowsLanguage": LANG,
        "makesOffer": [
            {"@type": "Offer", "itemOffered": {"@type": "Service", "name": content[k]["heading"]}}
            for k in ("ads", "websites", "automation")],
    }
    if site.get("office"):
        data["address"] = site["office"]
    text = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    return '<script type="application/ld+json">%s</script>' % text


def main():
    site = load("site.json")
    site_url = site["url"].rstrip("/") + "/"
    content = load(CONTENT)

    for page in PAGES:
        template = expand_includes(io.open(page["template"], encoding='utf-8').read())
        ctx = dict(content)
        ctx["site"] = site
        ctx["paths"] = paths_for(page, site_url)
        ctx["paths"]["tracking"] = bool(site.get("ga_id") or site.get("meta_pixel_id"))
        ctx["page"] = {
            "title": lookup([ctx], page["title"]),
            "description": lookup([ctx], page["description"]),
            "noindex": page.get("noindex", False),
        }
        out_lines = []
        try:
            render(template.split('\n'), [ctx], out_lines)
        except (KeyError, SyntaxError) as e:
            raise SystemExit("BUILD FAILED in %s: %s" % (page["template"], e))
        html_text = '\n'.join(out_lines)
        if page["out"] == "index.html":
            html_text = html_text.replace(
                "</head>", business_data(site, content, site_url) + "\n</head>", 1)
        io.open(page["out"], 'w', encoding='utf-8', newline='\n').write(html_text)
        print("built", page["out"])

    urls = [paths_for(p, site_url)["url_self"] for p in PAGES if not p.get("noindex")]
    io.open("sitemap.xml", 'w', encoding='utf-8').write(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + ''.join('  <url><loc>%s</loc></url>\n' % html.escape(u) for u in urls)
        + '</urlset>\n')
    io.open("robots.txt", 'w', encoding='utf-8').write(
        "User-agent: *\nAllow: /\n\nSitemap: %ssitemap.xml\n" % site_url)

    if not site.get("company_name"):
        print("NOTE: company_name is empty in site.json, so the privacy policy "
              "does not yet name the legal entity.")


if __name__ == '__main__':
    main()
