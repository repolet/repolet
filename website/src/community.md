---
layout: layouts/page.njk
permalink: /community/index.html
title: Community
heading: Build in the open.
eyebrow: COMMUNITY
description: Contribute plugins, improve the documentation and share the automations you build with OctoForge.
---

## Share an app or plugin

The showcase currently lists first-party OctoForge plugins. Community submissions are welcome. A submission should include:

- A public source repository and a clear maintainer contact.
- A concise description, supported events and exact GitHub permissions.
- Installation instructions, configuration examples and a license.
- Tests or a reproducible demonstration of the advertised behaviour.
- A security note describing what data the app reads and changes.

The showcase team should review each submission before publishing it. Listing an app is not a security audit or endorsement. Do not submit credentials, private keys or customer data.

## Contribute to OctoForge

Good first contributions include improving guides, adding tests, building example plugins and fixing documentation gaps. Read the [contribution guide]({{ '/contributing/' | url }}) before opening a pull request.

{% if site.repoUrl %}<p><a class="button button-primary" href="{{ site.repoUrl }}" target="_blank" rel="noreferrer">Open the source repository ↗</a></p>{% else %}<p class="note-block">Set <code>OCTOFORGE_REPO_URL</code> when building the site to add a link to your canonical GitHub repository.</p>{% endif %}

## Community standards

Be constructive, assume good intent and help keep discussions welcoming. Report security issues privately using the process in [SECURITY.md]({{ '/docs/security/' | url }}).
